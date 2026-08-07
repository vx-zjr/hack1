import type { OutputTone } from '../simulation/types';

export type UiSoundKind = 'key' | 'success' | 'warning' | 'session';

export type SoundNote = {
  frequency: number;
  duration: number;
};

const SOUND_PATTERNS: Record<UiSoundKind, readonly SoundNote[]> = {
  key: [{ frequency: 420, duration: 0.025 }],
  success: [{ frequency: 660, duration: 0.04 }, { frequency: 880, duration: 0.06 }],
  warning: [{ frequency: 220, duration: 0.08 }, { frequency: 165, duration: 0.1 }],
  session: [{ frequency: 520, duration: 0.04 }, { frequency: 720, duration: 0.05 }],
};

type UiOscillator = {
  type: string;
  frequency: { setValueAtTime: (value: number, startTime: number) => unknown };
  connect: (destination: UiGain) => unknown;
  disconnect: () => void;
  addEventListener: (type: 'ended', listener: () => void, options: { once: boolean }) => void;
  start: (startTime: number) => void;
  stop: (stopTime: number) => void;
};

type UiGain = {
  gain: {
    setValueAtTime: (value: number, startTime: number) => unknown;
    exponentialRampToValueAtTime: (value: number, endTime: number) => unknown;
  };
  connect: (destination: unknown) => unknown;
  disconnect: () => void;
};

export type UiAudioContext = {
  state: 'suspended' | 'running' | 'closed';
  currentTime: number;
  destination: unknown;
  createOscillator: () => UiOscillator;
  createGain: () => UiGain;
  resume: () => Promise<unknown>;
  close: () => Promise<unknown>;
};

export type UiAudioContextFactory = () => UiAudioContext | null;

export const getSoundPattern = (kind: UiSoundKind): readonly SoundNote[] => SOUND_PATTERNS[kind];

export const getResultSoundKind = (tones: readonly OutputTone[]): 'success' | 'warning' | null => {
  if (tones.some((tone) => tone === 'danger' || tone === 'warning')) return 'warning';
  if (tones.includes('success')) return 'success';
  return null;
};

export const getTranscriptDelta = <T extends { id: string }>(before: readonly T[], after: readonly T[]): readonly T[] => {
  const maximumOverlap = Math.min(before.length, after.length);
  for (let overlap = maximumOverlap; overlap > 0; overlap -= 1) {
    const beforeStart = before.length - overlap;
    let matches = true;
    for (let index = 0; index < overlap; index += 1) {
      if (before[beforeStart + index].id !== after[index].id) {
        matches = false;
        break;
      }
    }
    if (matches) return after.slice(overlap);
  }
  return after;
};

const createBrowserAudioContext: UiAudioContextFactory = () => {
  if (typeof window === 'undefined') return null;
  const AudioContextConstructor = window.AudioContext
    ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (AudioContextConstructor === undefined) return null;

  try {
    return new AudioContextConstructor() as unknown as UiAudioContext;
  } catch {
    return null;
  }
};

export const createUiSoundController = (factory: UiAudioContextFactory) => {
  let context: UiAudioContext | null = null;
  let closeTimer: ReturnType<typeof globalThis.setTimeout> | undefined;

  const getContext = (): UiAudioContext | null => {
    if (context !== null && context.state !== 'closed') return context;
    context = factory();
    return context;
  };

  const resume = (target: UiAudioContext) => {
    if (target.state === 'suspended') void target.resume().catch(() => undefined);
  };

  const scheduleClose = (target: UiAudioContext, delay: number) => {
    if (closeTimer !== undefined) globalThis.clearTimeout(closeTimer);
    closeTimer = globalThis.setTimeout(() => {
      if (context !== target) return;
      context = null;
      closeTimer = undefined;
      void target.close().catch(() => undefined);
    }, delay);
  };

  const prime = (enabled: boolean): void => {
    if (!enabled) return;
    const target = getContext();
    if (target === null) return;
    resume(target);
    scheduleClose(target, 500);
  };

  const play = (kind: UiSoundKind, enabled: boolean): void => {
    if (!enabled) return;
    const target = getContext();
    if (target === null) return;

    resume(target);

    const startAt = target.currentTime + 0.005;
    let offset = 0;
    for (const note of getSoundPattern(kind)) {
      const oscillator = target.createOscillator();
      const gain = target.createGain();
      const noteStart = startAt + offset;
      const noteEnd = noteStart + note.duration;

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(note.frequency, noteStart);
      gain.gain.setValueAtTime(0.0001, noteStart);
      gain.gain.exponentialRampToValueAtTime(0.045, noteStart + Math.min(0.006, note.duration / 3));
      gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);
      oscillator.connect(gain);
      gain.connect(target.destination);
      oscillator.addEventListener('ended', () => {
        oscillator.disconnect();
        gain.disconnect();
      }, { once: true });
      oscillator.start(noteStart);
      oscillator.stop(noteEnd);
      offset += note.duration + 0.012;
    }

    scheduleClose(target, Math.ceil((offset + 0.08) * 1_000));
  };

  return { play, prime };
};

const uiSoundController = createUiSoundController(createBrowserAudioContext);

export const primeUiSound = (enabled: boolean): void => uiSoundController.prime(enabled);
export const playUiSound = (kind: UiSoundKind, enabled: boolean): void => uiSoundController.play(kind, enabled);
