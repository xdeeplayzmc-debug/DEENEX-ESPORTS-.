const INTRO_VOICE_URL = '/assets/deenex-intro.mp3';

let introPlayedThisLoad = false;
let splashClosed = false;
let unlockArmed = false;
let activeUnlockCleanup: (() => void) | null = null;
let pendingSpeechText: string | null = null;
let pendingMode: 'intro' | 'notification' = 'intro';
let lastSpeakAttemptMs = 0;
let activeIntroAudio: HTMLAudioElement | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeSourceNode: AudioBufferSourceNode | null = null;
let sharedAudioCtx: AudioContext | null = null;
let introSpeakingNow = false;

const introStartCallbacks = new Set<() => void>();
const introEndCallbacks = new Set<() => void>();

function notifyIntroStarted(): void {
  introSpeakingNow = true;
  introStartCallbacks.forEach((cb) => {
    try {
      cb();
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

export function subscribeIntroVoiceStarted(cb: () => void): () => void {
  introStartCallbacks.add(cb);
  return () => {
    introStartCallbacks.delete(cb);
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

function clearUnlockListeners(): void {
  if (activeUnlockCleanup) {
    activeUnlockCleanup();
    activeUnlockCleanup = null;
  }
  unlockArmed = false;
}

/**
 * Plays the bundled male robotic hard "DeeNex Esports" intro MP3 automatically.
 * Stops cleanly as soon as it ends or when the splash completes.
 */
async function playRoboticBrandAudio(
  isIntro: boolean,
  onFinished?: () => void,
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (isIntro && splashClosed) return false;

  try {
    if (activeIntroAudio) {
      activeIntroAudio.pause();
      activeIntroAudio.currentTime = 0;
      activeIntroAudio = null;
    }

    const audio = new Audio(INTRO_VOICE_URL);
    audio.preload = 'auto';
    audio.volume = 1.0;
    activeIntroAudio = audio;

    if (isIntro) {
      notifyIntroStarted();
    }

    audio.onended = () => {
      if (activeIntroAudio === audio) {
        activeIntroAudio = null;
      }
      if (isIntro) {
        introPlayedThisLoad = true;
        notifyIntroFinished();
      }
      if (onFinished) onFinished();
    };

    audio.onerror = () => {
      if (activeIntroAudio === audio) {
        activeIntroAudio = null;
      }
      if (isIntro) {
        notifyIntroFinished();
      }
      if (onFinished) onFinished();
    };

    await audio.play();

    // If splash closed or audio was aborted while play() promise was pending, stop immediately
    if (isIntro && (splashClosed || activeIntroAudio !== audio)) {
      audio.pause();
      audio.currentTime = 0;
      return false;
    }

    if (isIntro) {
      introPlayedThisLoad = true;
    }
    clearUnlockListeners();
    pendingSpeechText = null;
    return true;
  } catch {
    if (isIntro) {
      notifyIntroFinished();
    }
    activeIntroAudio = null;
    return false;
  }
}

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

async function playServerWavBuffer(wavBytes: ArrayBuffer): Promise<boolean> {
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

  try {
    const decoded = await ctx.decodeAudioData(wavBytes.slice(0));
    const source = ctx.createBufferSource();
    source.buffer = decoded;
    source.playbackRate.value = 0.92;
    activeSourceNode = source;
    source.connect(ctx.destination);
    source.onended = () => {
      if (activeSourceNode === source) activeSourceNode = null;
    };
    source.start();
    return true;
  } catch {
    return false;
  }
}

function normalizeSpokenBrand(raw: string): string {
  return raw
    .replace(/deenex/gi, 'Dee Nex')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function speakNotificationSpeechSynthesis(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const synth = window.speechSynthesis;
  const cleanText = normalizeSpokenBrand(text);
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
  utterance.pitch = 0.38;
  utterance.rate = 0.86;
  utterance.volume = 1;

  utterance.onend = () => {
    if (activeUtterance === utterance) activeUtterance = null;
  };
  utterance.onerror = () => {
    if (activeUtterance === utterance) activeUtterance = null;
  };

  try {
    if (synth.speaking || synth.pending) {
      synth.cancel();
      window.setTimeout(() => {
        try {
          synth.speak(utterance);
        } catch {
          // Ignore
        }
      }, 45);
    } else {
      synth.speak(utterance);
    }
  } catch {
    // Ignore
  }
}

function armFirstGestureFallback(mode: 'intro' | 'notification', text?: string): void {
  if (typeof window === 'undefined' || unlockArmed) return;
  if (mode === 'intro' && (splashClosed || introPlayedThisLoad)) return;
  unlockArmed = true;
  pendingMode = mode;
  if (text) pendingSpeechText = text;

  const handleFirstInteraction = () => {
    const activeMode = pendingMode;
    const queued = pendingSpeechText;
    clearUnlockListeners();
    pendingSpeechText = null;

    if (activeMode === 'intro') {
      if (splashClosed || introPlayedThisLoad) return;
      void playRoboticBrandAudio(true);
      return;
    }

    if (queued) {
      void playRoboticBrandAudio(false, () => {
        void announceNotificationBody(queued);
      });
    }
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

async function announceNotificationBody(notificationSpeech: string): Promise<void> {
  const key = notificationSpeech.toLowerCase();
  const cached = resolvedWavCache.has(key)
    ? resolvedWavCache.get(key) ?? null
    : await fetchServerVoiceWav(notificationSpeech);

  if (cached) {
    const ok = await playServerWavBuffer(cached);
    if (ok) return;
  }
  speakNotificationSpeechSynthesis(notificationSpeech);
}

/**
 * Automatically plays the male robotic hard "DeeNex Esports" sound on the loading screen.
 * Stops completely when finished or when splash closes.
 */
export function triggerIntroVoiceOnLoad(): void {
  if (typeof window === 'undefined' || introPlayedThisLoad || splashClosed) return;
  const now = Date.now();
  if (now - lastSpeakAttemptMs < 350) return;
  lastSpeakAttemptMs = now;

  void (async () => {
    const played = await playRoboticBrandAudio(true);
    if (!played && !splashClosed && !introPlayedThisLoad) {
      armFirstGestureFallback('intro');
    }
  })();
}

/**
 * Plays the robotic "DeeNex Esports" intro sound if tapped while splash is still visible.
 */
export function playIntroVoiceFromGesture(): boolean {
  if (introPlayedThisLoad || splashClosed || introSpeakingNow) return false;
  clearUnlockListeners();
  pendingSpeechText = null;
  void playRoboticBrandAudio(true);
  return true;
}

/**
 * Temporarily aborts in-flight intro playback during React StrictMode unmount without permanently
 * marking the splash session closed.
 */
export function pauseIntroForRemount(): void {
  introSpeakingNow = false;
  lastSpeakAttemptMs = 0;
  if (pendingMode === 'intro') {
    pendingSpeechText = null;
    clearUnlockListeners();
  }
  if (activeIntroAudio) {
    try {
      activeIntroAudio.pause();
      activeIntroAudio.currentTime = 0;
    } catch {
      // Ignore
    }
    activeIntroAudio = null;
  }
}

/**
 * Stops all loading-screen intro audio and clears pending intro listeners once splash finishes.
 */
export function stopIntroSoundOnSplashComplete(): void {
  splashClosed = true;
  introPlayedThisLoad = true;
  introSpeakingNow = false;
  if (pendingMode === 'intro') {
    pendingSpeechText = null;
    clearUnlockListeners();
  }
  if (activeIntroAudio) {
    try {
      activeIntroAudio.pause();
      activeIntroAudio.currentTime = 0;
    } catch {
      // Ignore
    }
    activeIntroAudio = null;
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
 * Plays the loading screen robotic "DeeNex Esports" sound first, then announces the notification.
 */
export function playNotificationVoice(title: string, message: string): void {
  if (typeof window === 'undefined') return;
  const safeTitle = normalizeSpokenBrand(title).slice(0, 70);
  const safeMsg = normalizeSpokenBrand(message).slice(0, 160);
  const notificationSpeech = safeMsg ? `${safeTitle}. ${safeMsg}.` : `${safeTitle}.`;

  void (async () => {
    const playedBrand = await playRoboticBrandAudio(false, () => {
      void announceNotificationBody(notificationSpeech);
    });
    if (!playedBrand) {
      armFirstGestureFallback('notification', notificationSpeech);
    }
  })();
}
