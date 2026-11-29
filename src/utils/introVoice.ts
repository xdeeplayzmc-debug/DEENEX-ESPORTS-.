const BRAND_VOICE_URL = '/assets/aistudio/luvvoice.com-20261129-h2za25_4e8ab445.mp3';

let introPlayedThisLoad = false;
let splashClosed = false;
let unlockArmed = false;
let activeUnlockCleanup: (() => void) | null = null;
let pendingMode: 'intro' | 'notification' = 'intro';
let lastIntroAttemptMs = 0;
let lastNotifPlayMs = 0;
let activeBrandAudio: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;
let introSpeakingNow = false;

const introStartCallbacks = new Set<() => void>();
const introEndCallbacks = new Set<() => void>();

// Eagerly preload the uploaded MP3 in browser so loading-screen playback starts instantaneously
let preloadedAudio: HTMLAudioElement | null = null;
if (typeof window !== 'undefined') {
  try {
    preloadedAudio = new Audio(BRAND_VOICE_URL);
    preloadedAudio.preload = 'auto';
    preloadedAudio.load();
  } catch {
    preloadedAudio = null;
  }
}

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
 * Plays the uploaded "DeeNex Esports" MP3 audio clip.
 * For loading screen (`isIntro = true`), guaranteed to play strictly 1 time and stop cleanly on end.
 */
async function playUploadedBrandAudio(isIntro: boolean): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (isIntro && (splashClosed || introPlayedThisLoad)) return false;

  try {
    if (activeBrandAudio) {
      activeBrandAudio.pause();
      activeBrandAudio.currentTime = 0;
      activeBrandAudio = null;
    }

    const audio =
      isIntro && preloadedAudio
        ? preloadedAudio
        : new Audio(BRAND_VOICE_URL);

    if (isIntro && preloadedAudio) {
      preloadedAudio = null;
    }

    audio.preload = 'auto';
    audio.volume = 1.0;
    audio.currentTime = 0;
    activeBrandAudio = audio;

    if (isIntro) {
      notifyIntroStarted();
    }

    audio.onended = () => {
      if (activeBrandAudio === audio) {
        activeBrandAudio = null;
      }
      if (isIntro) {
        introPlayedThisLoad = true;
        notifyIntroFinished();
      }
    };

    audio.onerror = () => {
      if (activeBrandAudio === audio) {
        activeBrandAudio = null;
      }
      if (isIntro) {
        notifyIntroFinished();
      }
    };

    await audio.play();

    // If splash closed or audio was aborted while play() promise was resolving, stop immediately
    if (isIntro && (splashClosed || activeBrandAudio !== audio)) {
      audio.pause();
      audio.currentTime = 0;
      return false;
    }

    if (isIntro) {
      introPlayedThisLoad = true;
    }
    clearUnlockListeners();
    return true;
  } catch {
    if (isIntro) {
      notifyIntroFinished();
    }
    activeBrandAudio = null;
    return false;
  }
}

function armFirstGestureFallback(mode: 'intro' | 'notification'): void {
  if (typeof window === 'undefined' || unlockArmed) return;
  if (mode === 'intro' && (splashClosed || introPlayedThisLoad)) return;
  unlockArmed = true;
  pendingMode = mode;

  const handleFirstInteraction = () => {
    const activeMode = pendingMode;
    clearUnlockListeners();

    if (activeMode === 'intro') {
      if (splashClosed || introPlayedThisLoad) return;
      void playUploadedBrandAudio(true);
      return;
    }

    void playUploadedBrandAudio(false);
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
 * Automatically plays the uploaded voice once as the loading screen starts.
 * Strictly plays only 1 time per app load and stops when it ends.
 */
export function triggerIntroVoiceOnLoad(): void {
  if (typeof window === 'undefined' || introPlayedThisLoad || splashClosed) return;
  const now = Date.now();
  if (now - lastIntroAttemptMs < 350) return;
  lastIntroAttemptMs = now;

  void (async () => {
    const played = await playUploadedBrandAudio(true);
    if (!played && !splashClosed && !introPlayedThisLoad) {
      armFirstGestureFallback('intro');
    }
  })();
}

/**
 * Allows playing once during splash ONLY if automatic playback was blocked by browser autoplay policy.
 */
export function playIntroVoiceFromGesture(): boolean {
  if (introPlayedThisLoad || splashClosed || introSpeakingNow) return false;
  clearUnlockListeners();
  void playUploadedBrandAudio(true);
  return true;
}

/**
 * Cleans up pending timer/playback during React StrictMode dev remount without locking splashClosed.
 */
export function pauseIntroForRemount(): void {
  introSpeakingNow = false;
  lastIntroAttemptMs = 0;
  if (pendingMode === 'intro') {
    clearUnlockListeners();
  }
  if (activeBrandAudio && !introPlayedThisLoad) {
    try {
      activeBrandAudio.pause();
      activeBrandAudio.currentTime = 0;
    } catch {
      // Ignore
    }
    activeBrandAudio = null;
  }
}

/**
 * Stops all loading-screen intro audio and locks out any replay once splash finishes.
 */
export function stopIntroSoundOnSplashComplete(): void {
  splashClosed = true;
  introPlayedThisLoad = true;
  introSpeakingNow = false;
  if (pendingMode === 'intro') {
    clearUnlockListeners();
  }
  if (activeBrandAudio) {
    try {
      activeBrandAudio.pause();
      activeBrandAudio.currentTime = 0;
    } catch {
      // Ignore
    }
    activeBrandAudio = null;
  }
}

/**
 * Plays a random upbeat celebration chime when a player joins a tournament.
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
 * Plays the uploaded "DeeNex Esports" voice sound on every app notification.
 */
export function playNotificationVoice(_title?: string, _message?: string): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (now - lastNotifPlayMs < 800) return;
  lastNotifPlayMs = now;

  void (async () => {
    const played = await playUploadedBrandAudio(false);
    if (!played) {
      armFirstGestureFallback('notification');
    }
  })();
}
