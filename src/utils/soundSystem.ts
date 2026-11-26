export const RINGTONE_ENABLED_STORAGE_KEY = 'like_ringtone_enabled_v1';

export interface SoundSystemDebugState {
  preloaded: boolean;
  isRinging: boolean;
  ringtoneVolume: number;
  notificationVolume: number;
  ringtoneStartCount: number;
  ringtoneStopCount: number;
  vibrationTriggerCount: number;
  notificationTingCount: number;
  lastPlayedKind: 'none' | 'ringtone' | 'notification';
  autoplayBlocked: boolean;
}

const SAMPLE_RATE = 22050;

function encodePcmMono16Wav(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Generates a high-amplitude (100% normalized) dual-burst telecom ringtone loop (2.0s).
 * Cadence: 0.00-0.65s RING | 0.65-0.90s PAUSE | 0.90-1.55s RING | 1.55-2.00s PAUSE
 */
export function buildLoudRingtoneSamples(sampleRate: number = SAMPLE_RATE): Float32Array {
  const durationSec = 2.0;
  const totalSamples = Math.floor(durationSec * sampleRate);
  const samples = new Float32Array(totalSamples);

  let maxAbs = 0;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const inFirstBurst = t >= 0 && t < 0.65;
    const inSecondBurst = t >= 0.9 && t < 1.55;
    if (!inFirstBurst && !inSecondBurst) {
      samples[i] = 0;
      continue;
    }
    const localT = inFirstBurst ? t : t - 0.9;
    const fadeIn = Math.min(1, localT / 0.015);
    const fadeOut = Math.min(1, (0.65 - localT) / 0.02);
    const env = Math.min(fadeIn, fadeOut);
    // Rich multi-harmonic classic ring carrier so phone speakers cut through background noise
    const wave =
      0.42 * Math.sin(2 * Math.PI * 523.25 * t) +
      0.35 * Math.sin(2 * Math.PI * 659.25 * t) +
      0.23 * Math.sin(2 * Math.PI * 1046.5 * t);
    const val = wave * env;
    samples[i] = val;
    if (Math.abs(val) > maxAbs) maxAbs = Math.abs(val);
  }
  if (maxAbs > 0) {
    const scale = 0.98 / maxAbs;
    for (let i = 0; i < totalSamples; i++) {
      samples[i] *= scale;
    }
  }
  return samples;
}

/**
 * Generates a short crisp "ting" bell sound (~0.28s) for notifications.
 */
export function buildNotificationTingSamples(
  sampleRate: number = SAMPLE_RATE,
): Float32Array {
  const durationSec = 0.28;
  const totalSamples = Math.floor(durationSec * sampleRate);
  const samples = new Float32Array(totalSamples);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.008);
    const decay = Math.exp(-t * 14);
    const env = attack * decay;
    const wave =
      0.6 * Math.sin(2 * Math.PI * 1046.5 * t) +
      0.4 * Math.sin(2 * Math.PI * 1567.98 * t);
    samples[i] = Math.max(-0.95, Math.min(0.95, wave * env * 0.95));
  }
  return samples;
}

class LikeSoundSystem {
  private ringtoneUrl: string | null = null;
  private notifUrl: string | null = null;
  private ringtoneEl: HTMLAudioElement | null = null;
  private notifEl: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private vibrateIntervalId: number | null = null;
  private webAudioRingIntervalId: number | null = null;
  private state: SoundSystemDebugState = {
    preloaded: false,
    isRinging: false,
    ringtoneVolume: 1.0,
    notificationVolume: 0.8,
    ringtoneStartCount: 0,
    ringtoneStopCount: 0,
    vibrationTriggerCount: 0,
    notificationTingCount: 0,
    lastPlayedKind: 'none',
    autoplayBlocked: false,
  };

  private publishDebugState() {
    if (typeof window !== 'undefined') {
      (
        window as unknown as { __LIKE_SOUND_STATE__?: SoundSystemDebugState }
      ).__LIKE_SOUND_STATE__ = { ...this.state };
    }
  }

  private ensureAudioAssets() {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    if (!this.ringtoneUrl) {
      const wav = encodePcmMono16Wav(buildLoudRingtoneSamples(), SAMPLE_RATE);
      this.ringtoneUrl = URL.createObjectURL(wav);
    }
    if (!this.notifUrl) {
      const wav = encodePcmMono16Wav(buildNotificationTingSamples(), SAMPLE_RATE);
      this.notifUrl = URL.createObjectURL(wav);
    }
    if (!this.ringtoneEl && this.ringtoneUrl) {
      const el = new Audio(this.ringtoneUrl);
      el.preload = 'auto';
      el.loop = true;
      el.volume = 1.0;
      this.ringtoneEl = el;
    }
    if (!this.notifEl && this.notifUrl) {
      const el = new Audio(this.notifUrl);
      el.preload = 'auto';
      el.loop = false;
      el.volume = 0.8;
      this.notifEl = el;
    }
  }

  private ensureAudioContext() {
    if (typeof window === 'undefined') return null;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      if (!this.audioCtx) {
        this.audioCtx = new Ctor({ latencyHint: 'interactive' });
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  /**
   * Call on user gesture (e.g. Listener clicking "Go Online") to preload ringtone
   * and unlock HTMLAudioElement + AudioContext so incoming call plays at 100% immediately.
   */
  preloadOnUserGesture(): boolean {
    if (typeof window === 'undefined') return false;
    this.ensureAudioAssets();
    this.ensureAudioContext();

    if (this.ringtoneEl) {
      this.ringtoneEl.load();
      // Silent primer inside gesture to satisfy mobile Safari/Chrome autoplay unlock
      const prevMuted = this.ringtoneEl.muted;
      this.ringtoneEl.muted = true;
      void this.ringtoneEl
        .play()
        .then(() => {
          if (!this.state.isRinging && this.ringtoneEl) {
            this.ringtoneEl.pause();
            this.ringtoneEl.currentTime = 0;
          }
          if (this.ringtoneEl) {
            this.ringtoneEl.muted = prevMuted;
          }
        })
        .catch(() => {
          if (this.ringtoneEl) {
            this.ringtoneEl.muted = prevMuted;
          }
        });
    }
    if (this.notifEl) {
      this.notifEl.load();
    }

    this.state.preloaded = true;
    this.state.autoplayBlocked = false;
    this.publishDebugState();
    return true;
  }

  private triggerVibrationPulse() {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([700, 300, 700, 300]);
        this.state.vibrationTriggerCount += 1;
      }
    } catch {
      // Ignore vibration API restrictions
    }
  }

  private playWebAudioRingBurst() {
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(1.0, now + 0.02);
      gain.gain.setValueAtTime(1.0, now + 0.55);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      gain.connect(ctx.destination);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(523.25, now);
      osc2.frequency.setValueAtTime(659.25, now);
      osc1.connect(gain);
      osc2.connect(gain);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.64);
      osc2.stop(now + 0.64);
    } catch {
      // Ignore WebAudio fallback errors
    }
  }

  async startLoudRingtoneLoop(options: {
    enabled?: boolean;
    onAutoplayBlocked?: (blocked: boolean) => void;
  } = {}): Promise<{ started: boolean; autoplayBlocked: boolean }> {
    const { enabled = true, onAutoplayBlocked } = options;
    if (!enabled) {
      this.stopLoudRingtoneLoop();
      return { started: false, autoplayBlocked: false };
    }

    if (this.state.isRinging) {
      return { started: true, autoplayBlocked: this.state.autoplayBlocked };
    }

    this.ensureAudioAssets();
    this.ensureAudioContext();

    this.state.isRinging = true;
    this.state.ringtoneVolume = 1.0;
    this.state.ringtoneStartCount += 1;
    this.state.lastPlayedKind = 'ringtone';
    this.state.autoplayBlocked = false;

    this.triggerVibrationPulse();
    if (this.vibrateIntervalId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.vibrateIntervalId);
    }
    if (typeof window !== 'undefined') {
      this.vibrateIntervalId = window.setInterval(() => {
        if (this.state.isRinging) {
          this.triggerVibrationPulse();
        }
      }, 2000);
    }

    let autoplayBlocked = false;
    if (this.ringtoneEl) {
      this.ringtoneEl.loop = true;
      this.ringtoneEl.muted = false;
      this.ringtoneEl.volume = 1.0;
      this.ringtoneEl.currentTime = 0;
      try {
        await this.ringtoneEl.play();
      } catch {
        autoplayBlocked = true;
      }
    } else if (typeof window !== 'undefined') {
      this.playWebAudioRingBurst();
      this.webAudioRingIntervalId = window.setInterval(() => {
        if (this.state.isRinging) {
          this.playWebAudioRingBurst();
        }
      }, 1500);
    }

    this.state.autoplayBlocked = autoplayBlocked;
    onAutoplayBlocked?.(autoplayBlocked);
    this.publishDebugState();
    return { started: true, autoplayBlocked };
  }

  stopLoudRingtoneLoop(): void {
    const wasRinging = this.state.isRinging;
    this.state.isRinging = false;
    this.state.autoplayBlocked = false;
    if (wasRinging) {
      this.state.ringtoneStopCount += 1;
    }

    if (this.ringtoneEl) {
      try {
        this.ringtoneEl.pause();
        this.ringtoneEl.currentTime = 0;
      } catch {
        // Ignore pause error
      }
    }

    if (this.vibrateIntervalId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.vibrateIntervalId);
      this.vibrateIntervalId = null;
    }

    if (this.webAudioRingIntervalId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.webAudioRingIntervalId);
      this.webAudioRingIntervalId = null;
    }

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(0);
      }
    } catch {
      // Ignore vibration error
    }

    this.publishDebugState();
  }

  async playNotificationTing(options: { volume?: number } = {}): Promise<void> {
    const vol =
      typeof options.volume === 'number'
        ? Math.max(0, Math.min(1, options.volume))
        : 0.8;
    if (typeof window === 'undefined') return;
    if (this.state.isRinging) return;

    this.ensureAudioAssets();
    this.state.notificationVolume = vol;
    this.state.notificationTingCount += 1;
    this.state.lastPlayedKind = 'notification';
    this.publishDebugState();

    if (this.notifEl) {
      this.notifEl.loop = false;
      this.notifEl.muted = false;
      this.notifEl.volume = vol;
      this.notifEl.currentTime = 0;
      try {
        await this.notifEl.play();
        return;
      } catch {
        // Fallback to WebAudio ting
      }
    }

    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      gain.connect(ctx.destination);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046.5, now);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch {
      // Ignore WebAudio error
    }
  }

  getDebugState(): SoundSystemDebugState {
    return { ...this.state };
  }
}

const soundEngine = new LikeSoundSystem();

export function preloadCallAudioOnUserGesture(): boolean {
  return soundEngine.preloadOnUserGesture();
}

export function startLoudRingtoneLoop(options?: {
  enabled?: boolean;
  onAutoplayBlocked?: (blocked: boolean) => void;
}) {
  return soundEngine.startLoudRingtoneLoop(options);
}

export function stopLoudRingtoneLoop(): void {
  soundEngine.stopLoudRingtoneLoop();
}

export function playNotificationTing(options?: { volume?: number }): Promise<void> {
  return soundEngine.playNotificationTing(options);
}

export function getSoundSystemDebugState(): SoundSystemDebugState {
  return soundEngine.getDebugState();
}

export function readRingtoneEnabledPref(
  storage: Pick<Storage, 'getItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): boolean {
  if (!storage) return true;
  try {
    const val = storage.getItem(RINGTONE_ENABLED_STORAGE_KEY);
    if (val === '0' || val === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveRingtoneEnabledPref(
  enabled: boolean,
  storage: Pick<Storage, 'setItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): void {
  if (!storage) return;
  try {
    storage.setItem(RINGTONE_ENABLED_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage error
  }
}

export function resolveRingtoneEnabled(
  user?: { ringtoneEnabled?: boolean } | null,
  storage?: Pick<Storage, 'getItem'>,
): boolean {
  if (typeof user?.ringtoneEnabled === 'boolean') {
    return user.ringtoneEnabled;
  }
  return readRingtoneEnabledPref(storage);
}
