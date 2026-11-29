let introPlayedThisLoad = false;
let splashClosed = false;
let unlockArmed = false;
let activeUnlockCleanup: (() => void) | null = null;
let pendingSpeechText: string | null = null;
let pendingMode: 'intro' | 'notification' = 'intro';
let lastSpeakAttemptMs = 0;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeSourceNode: AudioBufferSourceNode | null = null;
let sharedAudioCtx: AudioContext | null = null;
let introSpeakingNow = false;

const blockedListeners = new Set<(blocked: boolean) => void>();
const introEndCallbacks = new Set<() => void>();

function notifyBlockedState(blocked: boolean): void {
  blockedListeners.forEach((cb) => {
    try {
      cb(blocked);
    } catch {
      // Ignore listener errors
    }
  });
}

function notifyIntroFinished(): void {
  introSpeakingNow = false;
  introEndCallbacks.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore listener errors
    }
  });
}

export function subscribeIntroAudioBlocked(cb: (blocked: boolean) => void): () => void {
  blockedListeners.add(cb);
  return () => {
    blockedListeners.delete(cb);
  };
}

export function subscribeIntroVoiceFinished(cb: () => void): () => void {
  introEndCallbacks.add(cb);
  return () => {
    introEndCallbacks.delete(cb);
  };
}

export function isIntroVoiceSpeaking(): boolean {
  return introSpeakingNow;
}

const rawWavCache = new Map<string, Promise<ArrayBuffer | null>>();
const resolvedWavCache = new Map<string, ArrayBuffer | null>();

const DEEP_VOICE_HINTS = [
  'christopher',
  'davis',
  'steffan',
  'eric',
  'guy',
  'andrew',
  'brian',
  'tony',
  'george',
  'daniel',
  'ryan',
  'alex',
  'david',
  'mark',
  'james',
  'rishi',
  'uk english male',
  'english male',
  'male',
  'deep',
  'bass',
  'natural',
  'neural',
];

const LIGHT_VOICE_PENALTIES = [
  'female',
  'aria',
  'jenny',
  'zira',
  'samantha',
  'victoria',
  'karen',
  'hazel',
  'susan',
  'libby',
  'sonia',
  'moira',
  'fiona',
  'tessa',
  'google us english',
];

function selectDeepMaleVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  let bestVoice: SpeechSynthesisVoice | null = null;
  let bestScore = -999;

  for (const voice of voices) {
    const name = voice.name.toLowerCase();
    const lang = voice.lang.toLowerCase();
    let score = 0;

    if (lang.startsWith('en-gb') || lang.startsWith('en-us') || lang.startsWith('en-in')) {
      score += 20;
    } else if (lang.startsWith('en')) {
      score += 12;
    } else {
      score -= 15;
    }

    for (const hint of DEEP_VOICE_HINTS) {
      if (name.includes(hint)) score += 16;
    }

    for (const penalty of LIGHT_VOICE_PENALTIES) {
      if (name.includes(penalty)) score -= 24;
    }

    if (voice.localService) score += 2;

    if (score > bestScore) {
      bestScore = score;
      bestVoice = voice;
    }
  }

  return bestVoice;
}

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Clean, subtle cinema sub-whoosh matching the opening atmosphere without buzz or distortion.
 */
function playCleanCinemaSubWhoosh(ctx: AudioContext): void {
  if (ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;

    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(70, now);
    subOsc.frequency.exponentialRampToValueAtTime(32, now + 0.45);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.18, now + 0.04);
    subGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.5);

    subOsc.connect(subGain);
    subGain.connect(ctx.destination);

    subOsc.start(now);
    subOsc.stop(now + 0.52);
  } catch {
    // Ignore audio errors
  }
}

/**
 * Fetches and caches the server-synthesized Gemini TTS WAV audio when available.
 */
function fetchServerVoiceWav(text: string): Promise<ArrayBuffer | null> {
  const key = text.toLowerCase();
  const existing = rawWavCache.get(key);
  if (existing) return existing;

  const promise = (async (): Promise<ArrayBuffer | null> => {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`/api/voice?v=3&text=${encodeURIComponent(text)}`, {
        signal: controller.signal,
      });
      window.clearTimeout(timeout);
      if (!res.ok) {
        resolvedWavCache.set(key, null);
        return null;
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('audio')) {
        resolvedWavCache.set(key, null);
        return null;
      }
      const buf = await res.arrayBuffer();
      resolvedWavCache.set(key, buf);
      return buf;
    } catch {
      resolvedWavCache.set(key, null);
      return null;
    }
  })();

  rawWavCache.set(key, promise);
  return promise;
}

/**
 * Plays the decoded vocal AudioBuffer cleanly with warm natural low-end and subtle room ambience.
 */
async function playCleanVoiceBuffer(
  wavBytes: ArrayBuffer,
  isIntro: boolean,
  onFinished?: () => void,
): Promise<boolean> {
  const ctx = getSharedAudioContext();
  if (!ctx) return false;

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  if (ctx.state !== 'running') return false;
  if (isIntro && splashClosed) return false;

  try {
    const decoded = await ctx.decodeAudioData(wavBytes.slice(0));
    if (isIntro && splashClosed) return false;
    const now = ctx.currentTime;

    playCleanCinemaSubWhoosh(ctx);

    const source = ctx.createBufferSource();
    source.buffer = decoded;
    source.playbackRate.value = 1.0;
    activeSourceNode = source;
    if (isIntro) {
      introSpeakingNow = true;
      notifyBlockedState(false);
    }

    const warmBass = ctx.createBiquadFilter();
    warmBass.type = 'lowshelf';
    warmBass.frequency.setValueAtTime(150, now);
    warmBass.gain.setValueAtTime(3.5, now);

    const echoDelay = ctx.createDelay(0.4);
    echoDelay.delayTime.setValueAtTime(0.095, now);

    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.setValueAtTime(900, now);

    const echoFeedback = ctx.createGain();
    echoFeedback.gain.setValueAtTime(0.08, now);

    const echoWet = ctx.createGain();
    echoWet.gain.setValueAtTime(0.10, now);

    const masterOut = ctx.createGain();
    masterOut.gain.setValueAtTime(1.05, now);

    source.connect(warmBass);
    warmBass.connect(masterOut);
    warmBass.connect(echoDelay);
    echoDelay.connect(echoFilter);
    echoFilter.connect(echoWet);
    echoWet.connect(masterOut);
    echoFilter.connect(echoFeedback);
    echoFeedback.connect(echoDelay);

    masterOut.connect(ctx.destination);

    source.onended = () => {
      if (activeSourceNode === source) activeSourceNode = null;
      if (isIntro) notifyIntroFinished();
      if (onFinished) onFinished();
    };

    source.start(now + 0.08);

    if (isIntro) introPlayedThisLoad = true;
    clearUnlockListeners();
    pendingSpeechText = null;
    return true;
  } catch {
    if (isIntro) notifyIntroFinished();
    return false;
  }
}

function clearUnlockListeners(): void {
  if (activeUnlockCleanup) {
    activeUnlockCleanup();
    activeUnlockCleanup = null;
  }
  unlockArmed = false;
}

function normalizeSpokenBrand(raw: string): string {
  return raw
    .replace(/deenex/gi, 'Dee Nex')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function speakFallbackSpeechSynthesis(
  text: string,
  options: { isIntro?: boolean; onFinished?: () => void },
): void {
  const { isIntro = false, onFinished } = options;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (onFinished) onFinished();
    return;
  }
  if (isIntro && splashClosed) return;

  const synth = window.speechSynthesis;
  const cleanText = normalizeSpokenBrand(text);
  if ((synth.speaking || synth.pending) && activeUtterance?.text === cleanText) {
    return;
  }

  const utterance = new SpeechSynthesisUtterance(cleanText);
  activeUtterance = utterance;

  const voices = synth.getVoices();
  const deepVoice = selectDeepMaleVoice(voices);

  if (deepVoice) {
    utterance.voice = deepVoice;
    utterance.lang = deepVoice.lang;
  } else {
    utterance.lang = 'en-US';
  }

  utterance.pitch = 0.40;
  utterance.rate = 0.85;
  utterance.volume = 1;

  let started = false;

  utterance.onstart = () => {
    if (isIntro && splashClosed) {
      try {
        synth.cancel();
      } catch {
        // Ignore
      }
      return;
    }
    started = true;
    pendingSpeechText = null;
    if (isIntro) {
      introPlayedThisLoad = true;
      introSpeakingNow = true;
      notifyBlockedState(false);
    }
    clearUnlockListeners();
    const ctx = getSharedAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx.resume().then(() => playCleanCinemaSubWhoosh(ctx)).catch(() => {});
      } else {
        playCleanCinemaSubWhoosh(ctx);
      }
    }
  };

  utterance.onend = () => {
    if (activeUtterance === utterance) activeUtterance = null;
    if (isIntro) notifyIntroFinished();
    if (onFinished) onFinished();
  };

  utterance.onerror = () => {
    if (activeUtterance === utterance) activeUtterance = null;
    if (isIntro && started) notifyIntroFinished();
    if (!started) {
      if (isIntro && splashClosed) return;
      pendingSpeechText = cleanText;
      if (isIntro) notifyBlockedState(true);
      armFirstGestureFallback(isIntro, isIntro ? 'intro' : 'notification');
    }
    if (onFinished) onFinished();
  };

  try {
    if (synth.speaking || synth.pending) {
      synth.cancel();
      window.setTimeout(() => {
        if (isIntro && splashClosed) return;
        try {
          synth.speak(utterance);
        } catch {
          if (!isIntro || !splashClosed) {
            pendingSpeechText = cleanText;
            if (isIntro) notifyBlockedState(true);
            armFirstGestureFallback(isIntro, isIntro ? 'intro' : 'notification');
          }
        }
      }, 45);
    } else {
      synth.speak(utterance);
    }
  } catch {
    if (!isIntro || !splashClosed) {
      pendingSpeechText = cleanText;
      if (isIntro) notifyBlockedState(true);
      armFirstGestureFallback(isIntro, isIntro ? 'intro' : 'notification');
    }
    return;
  }

  window.setTimeout(() => {
    if (!started && (!isIntro || (!introPlayedThisLoad && !splashClosed))) {
      if (!synth.speaking) {
        pendingSpeechText = cleanText;
        if (isIntro) notifyBlockedState(true);
        armFirstGestureFallback(isIntro, isIntro ? 'intro' : 'notification');
      } else {
        if (isIntro) {
          introPlayedThisLoad = true;
          introSpeakingNow = true;
          notifyBlockedState(false);
        }
        clearUnlockListeners();
      }
    }
  }, 350);
}

async function speakCleanVoice(
  text: string,
  options: {
    isIntro?: boolean;
    force?: boolean;
    bedMode?: 'intro' | 'notification';
    onFinished?: () => void;
  } = {},
): Promise<void> {
  const { isIntro = false, force = false, bedMode = 'intro', onFinished } = options;
  if (typeof window === 'undefined') return;
  if (isIntro && (splashClosed || (!force && introPlayedThisLoad))) return;

  const cleanText = normalizeSpokenBrand(text);
  const key = cleanText.toLowerCase();
  const now = Date.now();
  if (!force && !onFinished && now - lastSpeakAttemptMs < 550) return;
  lastSpeakAttemptMs = now;

  if (resolvedWavCache.has(key)) {
    const cachedWav = resolvedWavCache.get(key) ?? null;
    if (cachedWav) {
      const played = await playCleanVoiceBuffer(cachedWav, isIntro, onFinished);
      if (played) return;
      if (isIntro && splashClosed) return;
      pendingSpeechText = cleanText;
      pendingMode = bedMode;
      if (isIntro) notifyBlockedState(true);
      armFirstGestureFallback(isIntro, bedMode);
      return;
    }
    speakFallbackSpeechSynthesis(cleanText, { isIntro, onFinished });
    return;
  }

  const wavBytes = await fetchServerVoiceWav(cleanText);
  if (wavBytes) {
    const played = await playCleanVoiceBuffer(wavBytes, isIntro, onFinished);
    if (played) return;
    if (isIntro && splashClosed) return;

    pendingSpeechText = cleanText;
    pendingMode = bedMode;
    if (isIntro) notifyBlockedState(true);
    armFirstGestureFallback(isIntro, bedMode);
    return;
  }

  speakFallbackSpeechSynthesis(cleanText, { isIntro, onFinished });
}

function armFirstGestureFallback(isIntro: boolean, bedMode: 'intro' | 'notification'): void {
  if (typeof window === 'undefined' || unlockArmed) return;
  if (isIntro && (splashClosed || (introPlayedThisLoad && !pendingSpeechText))) return;
  unlockArmed = true;
  pendingMode = bedMode;

  const handleFirstInteraction = () => {
    const mode = pendingMode;
    const queued = pendingSpeechText || 'Dee Nex Esports.';
    clearUnlockListeners();
    pendingSpeechText = null;
    if (mode === 'intro' && splashClosed) return;

    const ctx = getSharedAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    void speakCleanVoice(queued, {
      isIntro: mode === 'intro',
      force: true,
      bedMode: mode,
    });
  };

  const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown'];
  events.forEach((evt) => {
    window.addEventListener(evt, handleFirstInteraction, { once: true, capture: true });
  });

  activeUnlockCleanup = () => {
    events.forEach((evt) => {
      window.removeEventListener(evt, handleFirstInteraction, { capture: true });
    });
  };
}

/**
 * Speaks "DeeNex Esports" cleanly during the loading screen.
 */
export function triggerIntroVoiceOnLoad(): void {
  if (typeof window === 'undefined' || introPlayedThisLoad || splashClosed) return;
  void fetchServerVoiceWav('Dee Nex Esports.');
  if ('speechSynthesis' in window && window.speechSynthesis.getVoices().length === 0) {
    let kicked = false;
    const kick = () => {
      if (kicked || introPlayedThisLoad || splashClosed) return;
      kicked = true;
      window.speechSynthesis.removeEventListener('voiceschanged', kick);
      void speakCleanVoice('Dee Nex Esports.', { isIntro: true, bedMode: 'intro' });
    };
    window.speechSynthesis.addEventListener('voiceschanged', kick);
    window.setTimeout(kick, 200);
    return;
  }
  void speakCleanVoice('Dee Nex Esports.', { isIntro: true, bedMode: 'intro' });
}

/**
 * Plays "DeeNex Esports" immediately when the user taps the loading screen.
 */
export function playIntroVoiceFromGesture(): boolean {
  if (introPlayedThisLoad || splashClosed) return false;
  pendingSpeechText = null;
  clearUnlockListeners();
  notifyBlockedState(false);
  const ctx = getSharedAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  void speakCleanVoice('Dee Nex Esports.', {
    isIntro: true,
    force: true,
    bedMode: 'intro',
  });
  return true;
}

/**
 * Prevents any new intro audio/listeners from firing after the loading screen closes.
 */
export function stopIntroSoundOnSplashComplete(): void {
  splashClosed = true;
  introPlayedThisLoad = true;
  introSpeakingNow = false;
  notifyBlockedState(false);
  if (pendingMode === 'intro') {
    pendingSpeechText = null;
    clearUnlockListeners();
  }
}

/**
 * Plays a random upbeat gaming celebration / congratulations fanfare when a player joins a tournament.
 */
export function playJoinCelebrationSound(): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;

  const runFanfare = () => {
    if (ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.24, now);
      master.connect(ctx.destination);

      const variants: Array<Array<{ freq: number; delay: number; dur: number; type: OscillatorType }>> = [
        [
          { freq: 523.25, delay: 0.0, dur: 0.14, type: 'triangle' },
          { freq: 659.25, delay: 0.11, dur: 0.14, type: 'triangle' },
          { freq: 783.99, delay: 0.22, dur: 0.16, type: 'triangle' },
          { freq: 1046.5, delay: 0.34, dur: 0.55, type: 'sine' },
          { freq: 523.25, delay: 0.34, dur: 0.55, type: 'triangle' },
        ],
        [
          { freq: 587.33, delay: 0.0, dur: 0.12, type: 'triangle' },
          { freq: 739.99, delay: 0.09, dur: 0.12, type: 'triangle' },
          { freq: 880.0, delay: 0.18, dur: 0.14, type: 'triangle' },
          { freq: 1174.66, delay: 0.28, dur: 0.55, type: 'sine' },
          { freq: 880.0, delay: 0.28, dur: 0.5, type: 'triangle' },
        ],
        [
          { freq: 392.0, delay: 0.0, dur: 0.11, type: 'triangle' },
          { freq: 493.88, delay: 0.09, dur: 0.11, type: 'triangle' },
          { freq: 587.33, delay: 0.18, dur: 0.11, type: 'triangle' },
          { freq: 783.99, delay: 0.27, dur: 0.15, type: 'triangle' },
          { freq: 987.77, delay: 0.39, dur: 0.55, type: 'sine' },
          { freq: 783.99, delay: 0.39, dur: 0.55, type: 'triangle' },
        ],
      ];

      const picked = variants[Math.floor(Math.random() * variants.length)];

      for (const note of picked) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + note.delay;
        osc.type = note.type;
        osc.frequency.setValueAtTime(note.freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.45, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + note.dur);

        osc.connect(gain);
        gain.connect(master);
        osc.start(start);
        osc.stop(start + note.dur + 0.02);
      }
    } catch {
      // Ignore celebration audio errors
    }
  };

  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(() => runFanfare())
      .catch(() => {});
  } else {
    runFanfare();
  }
}

/**
 * Plays the loading screen "Dee Nex Esports" sound first, then announces the notification.
 */
export function playNotificationVoice(title: string, message: string): void {
  if (typeof window === 'undefined') return;
  const safeTitle = normalizeSpokenBrand(title).slice(0, 70);
  const safeMsg = normalizeSpokenBrand(message).slice(0, 160);
  const notificationSpeech = safeMsg ? `${safeTitle}. ${safeMsg}.` : `${safeTitle}.`;

  const ctx = getSharedAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  const cachedBrandWav = resolvedWavCache.get('dee nex esports.') ?? null;
  if (cachedBrandWav) {
    void playCleanVoiceBuffer(cachedBrandWav, false, () => {
      void speakCleanVoice(notificationSpeech, {
        isIntro: false,
        force: true,
        bedMode: 'notification',
      });
    });
    return;
  }

  void speakCleanVoice(`Dee Nex Esports. ${notificationSpeech}`, {
    isIntro: false,
    force: true,
    bedMode: 'notification',
  });
}
