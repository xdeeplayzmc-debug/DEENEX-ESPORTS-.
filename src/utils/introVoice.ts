let introPlayedThisLoad = false;
let splashClosed = false;
let unlockArmed = false;
let activeUnlockCleanup: (() => void) | null = null;
let pendingSpeechText: string | null = null;
let pendingMode: 'intro' | 'notification' = 'intro';
let lastSpeakAttemptMs = 0;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeSourceNode: AudioBufferSourceNode | null = null;
let activeBedMasterGain: GainNode | null = null;
let sharedAudioCtx: AudioContext | null = null;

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

function makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 256;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

/**
 * Heavy, dominating cyber-boss sub-bass impact + metallic glitch slash with light tight echo.
 */
function playCyberTrailerIntroTransient(
  ctx: AudioContext,
  addFollowupThud = false,
): void {
  if (ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.34, now);
    activeBedMasterGain = masterGain;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, now);
    compressor.ratio.setValueAtTime(10, now);
    compressor.attack.setValueAtTime(0.002, now);
    compressor.release.setValueAtTime(0.14, now);

    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDriveCurve(48);
    shaper.oversample = '2x';

    // Reduced, subtle tight echo
    const delay = ctx.createDelay(0.5);
    delay.delayTime.setValueAtTime(0.105, now);

    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.setValueAtTime(580, now);

    const echoFeedback = ctx.createGain();
    echoFeedback.gain.setValueAtTime(0.11, now);

    const echoWet = ctx.createGain();
    echoWet.gain.setValueAtTime(0.14, now);

    // 1) Sharp cyber-glitch slash (0 - 0.20s)
    const noiseLen = Math.floor(ctx.sampleRate * 0.2);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const noiseData = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      noiseData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (noiseLen * 0.32));
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(2600, now);
    noiseFilter.frequency.exponentialRampToValueAtTime(280, now + 0.19);
    noiseFilter.Q.setValueAtTime(2.6, now);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.45, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    // 2) Dual-layer heavy sub-boom (sawtooth + square sub octave)
    const subOsc1 = ctx.createOscillator();
    subOsc1.type = 'sawtooth';
    subOsc1.frequency.setValueAtTime(92, now);
    subOsc1.frequency.exponentialRampToValueAtTime(24, now + 0.5);

    const subOsc2 = ctx.createOscillator();
    subOsc2.type = 'square';
    subOsc2.frequency.setValueAtTime(46, now);
    subOsc2.frequency.exponentialRampToValueAtTime(19, now + 0.5);

    const subLowpass = ctx.createBiquadFilter();
    subLowpass.type = 'lowpass';
    subLowpass.frequency.setValueAtTime(160, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(1.0, now + 0.018);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(shaper);

    subOsc1.connect(subLowpass);
    subOsc2.connect(subLowpass);
    subLowpass.connect(subGain);
    subGain.connect(shaper);

    shaper.connect(compressor);
    compressor.connect(masterGain);

    compressor.connect(delay);
    delay.connect(echoFilter);
    echoFilter.connect(echoWet);
    echoWet.connect(masterGain);
    echoFilter.connect(echoFeedback);
    echoFeedback.connect(delay);

    masterGain.connect(ctx.destination);

    noiseSrc.start(now);
    subOsc1.start(now);
    subOsc2.start(now);
    subOsc1.stop(now + 0.58);
    subOsc2.stop(now + 0.58);

    if (addFollowupThud) {
      const thudAt = now + 0.54;
      const thudOsc = ctx.createOscillator();
      const thudLp = ctx.createBiquadFilter();
      const thudGain = ctx.createGain();
      thudOsc.type = 'sawtooth';
      thudOsc.frequency.setValueAtTime(68, thudAt);
      thudOsc.frequency.exponentialRampToValueAtTime(24, thudAt + 0.4);
      thudLp.type = 'lowpass';
      thudLp.frequency.setValueAtTime(135, thudAt);
      thudGain.gain.setValueAtTime(0.001, thudAt);
      thudGain.gain.linearRampToValueAtTime(0.7, thudAt + 0.02);
      thudGain.gain.exponentialRampToValueAtTime(0.001, thudAt + 0.44);
      thudOsc.connect(thudLp);
      thudLp.connect(thudGain);
      thudGain.connect(shaper);
      thudOsc.start(thudAt);
      thudOsc.stop(thudAt + 0.46);
    }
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
      const res = await fetch(`/api/voice?v=2&text=${encodeURIComponent(text)}`, {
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
 * Heavy dominating trailer vocal rack with light echo:
 * 0.80x deep pitch drop + +14dB bass shelf + aggressive overdrive + limiter + subtle 105ms echo.
 */
async function playVocalBufferWithTrailerDSP(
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

    playCyberTrailerIntroTransient(ctx, false);

    const source = ctx.createBufferSource();
    source.buffer = decoded;
    source.playbackRate.value = 0.80;
    activeSourceNode = source;

    const bassBoost = ctx.createBiquadFilter();
    bassBoost.type = 'lowshelf';
    bassBoost.frequency.setValueAtTime(180, now);
    bassBoost.gain.setValueAtTime(14, now);

    const chestPunch = ctx.createBiquadFilter();
    chestPunch.type = 'peaking';
    chestPunch.frequency.setValueAtTime(1650, now);
    chestPunch.Q.setValueAtTime(1.1, now);
    chestPunch.gain.setValueAtTime(6, now);

    const vocalDrive = ctx.createWaveShaper();
    vocalDrive.curve = makeDriveCurve(42);
    vocalDrive.oversample = '4x';

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-18, now);
    compressor.knee.setValueAtTime(8, now);
    compressor.ratio.setValueAtTime(8, now);
    compressor.attack.setValueAtTime(0.003, now);
    compressor.release.setValueAtTime(0.12, now);

    const masterOut = ctx.createGain();
    masterOut.gain.setValueAtTime(1.35, now);

    // Subtle reduced echo on processed voice
    const echoDelay = ctx.createDelay(0.5);
    echoDelay.delayTime.setValueAtTime(0.105, now);

    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.setValueAtTime(760, now);

    const echoFeedback = ctx.createGain();
    echoFeedback.gain.setValueAtTime(0.12, now);

    const echoWet = ctx.createGain();
    echoWet.gain.setValueAtTime(0.14, now);

    source.connect(bassBoost);
    bassBoost.connect(chestPunch);
    chestPunch.connect(vocalDrive);
    vocalDrive.connect(compressor);

    compressor.connect(masterOut);
    compressor.connect(echoDelay);
    echoDelay.connect(echoFilter);
    echoFilter.connect(echoWet);
    echoWet.connect(masterOut);
    echoFilter.connect(echoFeedback);
    echoFeedback.connect(echoDelay);

    masterOut.connect(ctx.destination);

    source.onended = () => {
      if (activeSourceNode === source) activeSourceNode = null;
      if (onFinished) onFinished();
    };

    source.start(now + 0.14);

    if (isIntro) introPlayedThisLoad = true;
    clearUnlockListeners();
    pendingSpeechText = null;
    return true;
  } catch {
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
  options: { isIntro?: boolean; pitchOverride?: number; onFinished?: () => void },
): void {
  const { isIntro = false, pitchOverride = 0.22, onFinished } = options;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (onFinished) onFinished();
    return;
  }
  if (isIntro && splashClosed) return;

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

  utterance.pitch = pitchOverride;
  utterance.rate = 0.74;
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
    if (isIntro) introPlayedThisLoad = true;
    clearUnlockListeners();
    const ctx = getSharedAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx
          .resume()
          .then(() => playCyberTrailerIntroTransient(ctx, true))
          .catch(() => {});
      } else {
        playCyberTrailerIntroTransient(ctx, true);
      }
    }
  };

  utterance.onend = () => {
    if (activeUtterance === utterance) activeUtterance = null;
    if (onFinished) onFinished();
  };

  utterance.onerror = () => {
    if (activeUtterance === utterance) activeUtterance = null;
    if (!started && pitchOverride < 0.4) {
      speakFallbackSpeechSynthesis(cleanText, {
        isIntro,
        pitchOverride: 0.48,
        onFinished,
      });
      return;
    }
    if (!started) {
      if (isIntro && splashClosed) return;
      pendingSpeechText = cleanText;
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
      armFirstGestureFallback(isIntro, isIntro ? 'intro' : 'notification');
    }
    return;
  }

  window.setTimeout(() => {
    if (!started && (!isIntro || (!introPlayedThisLoad && !splashClosed))) {
      if (!synth.speaking) {
        pendingSpeechText = cleanText;
        armFirstGestureFallback(isIntro, isIntro ? 'intro' : 'notification');
      } else {
        if (isIntro) introPlayedThisLoad = true;
        clearUnlockListeners();
      }
    }
  }, 400);
}

async function speakDeepTrailerVoice(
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
  if (!onFinished && now - lastSpeakAttemptMs < 550) return;
  lastSpeakAttemptMs = now;

  if (resolvedWavCache.has(key)) {
    const cachedWav = resolvedWavCache.get(key) ?? null;
    if (cachedWav) {
      const played = await playVocalBufferWithTrailerDSP(cachedWav, isIntro, onFinished);
      if (played) return;
      if (isIntro && splashClosed) return;
      pendingSpeechText = cleanText;
      pendingMode = bedMode;
      armFirstGestureFallback(isIntro, bedMode);
      return;
    }
    speakFallbackSpeechSynthesis(cleanText, { isIntro, onFinished });
    return;
  }

  const wavBytes = await fetchServerVoiceWav(cleanText);
  if (wavBytes) {
    const played = await playVocalBufferWithTrailerDSP(wavBytes, isIntro, onFinished);
    if (played) return;
    if (isIntro && splashClosed) return;

    pendingSpeechText = cleanText;
    pendingMode = bedMode;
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
    // Never fire loading intro voice after the loading screen has finished and closed
    if (mode === 'intro' && splashClosed) return;

    const ctx = getSharedAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    void speakDeepTrailerVoice(queued, {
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
 * Speaks "DeeNex Esports" during the loading screen with reduced tight echo.
 */
export function triggerIntroVoiceOnLoad(): void {
  if (typeof window === 'undefined' || introPlayedThisLoad || splashClosed) return;
  void fetchServerVoiceWav('Dee Nex Esports.');
  void speakDeepTrailerVoice('Dee Nex Esports.', { isIntro: true, bedMode: 'intro' });
}

/**
 * Plays "DeeNex Esports" if tapped while the loading screen is still active.
 */
export function playIntroVoiceFromGesture(): void {
  if (introPlayedThisLoad || splashClosed) return;
  pendingSpeechText = null;
  clearUnlockListeners();
  const ctx = getSharedAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  void speakDeepTrailerVoice('Dee Nex Esports.', {
    isIntro: true,
    force: true,
    bedMode: 'intro',
  });
}

/**
 * Stops all intro audio/listeners once the loading screen closes so zero sound leaks into the app.
 */
export function stopIntroSoundOnSplashComplete(): void {
  splashClosed = true;
  introPlayedThisLoad = true;
  if (pendingMode === 'intro') {
    pendingSpeechText = null;
    clearUnlockListeners();
  }
  try {
    if (activeSourceNode) {
      activeSourceNode.stop();
      activeSourceNode = null;
    }
  } catch {
    // Ignore already stopped
  }
  if (activeBedMasterGain && sharedAudioCtx) {
    try {
      activeBedMasterGain.gain.exponentialRampToValueAtTime(
        0.0001,
        sharedAudioCtx.currentTime + 0.08,
      );
    } catch {
      // Ignore gain fade errors
    }
    activeBedMasterGain = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window && activeUtterance) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
    activeUtterance = null;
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
        // 0: Classic C-Major Gaming Victory Fanfare
        [
          { freq: 523.25, delay: 0.0, dur: 0.14, type: 'triangle' },
          { freq: 659.25, delay: 0.11, dur: 0.14, type: 'triangle' },
          { freq: 783.99, delay: 0.22, dur: 0.16, type: 'triangle' },
          { freq: 1046.5, delay: 0.34, dur: 0.55, type: 'sine' },
          { freq: 523.25, delay: 0.34, dur: 0.55, type: 'triangle' },
        ],
        // 1: Ascending Esports Power Chime
        [
          { freq: 587.33, delay: 0.0, dur: 0.12, type: 'triangle' },
          { freq: 739.99, delay: 0.09, dur: 0.12, type: 'triangle' },
          { freq: 880.0, delay: 0.18, dur: 0.14, type: 'triangle' },
          { freq: 1174.66, delay: 0.28, dur: 0.55, type: 'sine' },
          { freq: 880.0, delay: 0.28, dur: 0.5, type: 'triangle' },
        ],
        // 2: Champion Double-Hit Celebration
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

  // Play the exact loading screen "Dee Nex Esports" intro sound first, then announce the notification
  const cachedBrandWav = resolvedWavCache.get('dee nex esports.') ?? null;
  if (cachedBrandWav) {
    void playVocalBufferWithTrailerDSP(cachedBrandWav, false, () => {
      void speakDeepTrailerVoice(notificationSpeech, {
        isIntro: false,
        force: true,
        bedMode: 'notification',
      });
    });
    return;
  }

  void speakDeepTrailerVoice(`Dee Nex Esports. ${notificationSpeech}`, {
    isIntro: false,
    force: true,
    bedMode: 'notification',
  });
}
