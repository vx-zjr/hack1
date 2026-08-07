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

let audioContext: AudioContext | null = null;
let closeTimer: number | undefined;

export const getSoundPattern = (kind: UiSoundKind): readonly SoundNote[] => SOUND_PATTERNS[kind];

const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const AudioContextConstructor = window.AudioContext
    ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (AudioContextConstructor === undefined) return null;
  if (audioContext !== null && audioContext.state !== 'closed') return audioContext;

  try {
    audioContext = new AudioContextConstructor();
    return audioContext;
  } catch {
    audioContext = null;
    return null;
  }
};

export const playUiSound = (kind: UiSoundKind, enabled: boolean): void => {
  if (!enabled) return;
  const context = getAudioContext();
  if (context === null) return;

  if (closeTimer !== undefined) window.clearTimeout(closeTimer);
  if (context.state === 'suspended') void context.resume().catch(() => undefined);

  const startAt = context.currentTime + 0.005;
  let offset = 0;
  for (const note of getSoundPattern(kind)) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const noteStart = startAt + offset;
    const noteEnd = noteStart + note.duration;

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(note.frequency, noteStart);
    gain.gain.setValueAtTime(0.0001, noteStart);
    gain.gain.exponentialRampToValueAtTime(0.045, noteStart + Math.min(0.006, note.duration / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.addEventListener('ended', () => {
      oscillator.disconnect();
      gain.disconnect();
    }, { once: true });
    oscillator.start(noteStart);
    oscillator.stop(noteEnd);
    offset += note.duration + 0.012;
  }

  closeTimer = window.setTimeout(() => {
    if (audioContext !== context) return;
    audioContext = null;
    closeTimer = undefined;
    void context.close().catch(() => undefined);
  }, Math.ceil((offset + 0.08) * 1_000));
};
