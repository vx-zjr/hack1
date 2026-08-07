import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import {
  createUiSoundController,
  getResultSoundKind,
  getSoundPattern,
  getTranscriptDelta,
  type UiSoundKind,
} from './sound';

afterEach(() => {
  vi.useRealTimers();
});

describe('sound patterns', () => {
  it('uses the fixed two-note success cue', () => {
    expect(getSoundPattern('success')).toEqual([
      { frequency: 660, duration: 0.04 },
      { frequency: 880, duration: 0.06 },
    ]);
  });

  it('only accepts the supported UI sound kinds', () => {
    expectTypeOf(getSoundPattern).parameter(0).toEqualTypeOf<UiSoundKind>();
    expectTypeOf<'unknown'>().not.toMatchTypeOf<UiSoundKind>();
  });
});

describe('result sound selection', () => {
  it('keeps warning severity when later result lines are informational', () => {
    expect(getResultSoundKind(['warning', 'info'])).toBe('warning');
  });

  it('maps danger and warning ahead of success and ignores neutral-only results', () => {
    expect(getResultSoundKind(['success', 'danger'])).toBe('warning');
    expect(getResultSoundKind(['normal', 'warning', 'success'])).toBe('warning');
    expect(getResultSoundKind(['info', 'success'])).toBe('success');
    expect(getResultSoundKind(['normal', 'info', 'muted'])).toBeNull();
  });

  it('uses overlap at the 2,000-row cap and excludes an overlapping stale warning', () => {
    const before = Array.from({ length: 2_000 }, (_, index) => ({
      id: `line-${index + 1}`,
      tone: index === 1_998 ? 'warning' as const : 'normal' as const,
    }));
    const after = [
      ...before.slice(2),
      { id: 'line-2001', tone: 'info' as const },
      { id: 'line-2002', tone: 'success' as const },
    ];

    const delta = getTranscriptDelta(before, after);

    expect(delta.map((line) => line.id)).toEqual(['line-2001', 'line-2002']);
    expect(getResultSoundKind(delta.map((line) => line.tone))).toBe('success');
  });
});

describe('sound controller priming', () => {
  const createFakeAudio = () => {
    const oscillator = {
      type: 'sine',
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
      addEventListener: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    const gain = {
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const context = {
      state: 'suspended' as 'suspended' | 'running' | 'closed',
      currentTime: 0,
      destination: {},
      createOscillator: vi.fn(() => ({ ...oscillator })),
      createGain: vi.fn(() => ({ ...gain, gain: { ...gain.gain } })),
      resume: vi.fn(async () => { context.state = 'running'; }),
      close: vi.fn(async () => { context.state = 'closed'; }),
    };
    return context;
  };

  it('does not create or play audio for a disabled ordinary command', () => {
    const factory = vi.fn(createFakeAudio);
    const controller = createUiSoundController(factory);

    controller.play('key', false);

    expect(factory).not.toHaveBeenCalled();
  });

  it('primes synchronously and lets the first enabled result reuse that context', () => {
    vi.useFakeTimers();
    const context = createFakeAudio();
    const factory = vi.fn(() => context);
    const controller = createUiSoundController(factory);

    controller.prime(true);

    expect(factory).toHaveBeenCalledTimes(1);
    expect(context.resume).toHaveBeenCalledTimes(1);

    controller.play('success', true);

    expect(factory).toHaveBeenCalledTimes(1);
    expect(context.createOscillator).toHaveBeenCalledTimes(2);
  });

  it('cancels an existing close timer when primed and reuses the context for playback', async () => {
    vi.useFakeTimers();
    const context = createFakeAudio();
    const factory = vi.fn(() => context);
    const controller = createUiSoundController(factory);

    controller.play('key', true);
    await vi.advanceTimersByTimeAsync(100);
    controller.prime(true);
    await vi.advanceTimersByTimeAsync(30);

    expect(context.close).not.toHaveBeenCalled();

    controller.play('success', true);

    expect(factory).toHaveBeenCalledTimes(1);
    await vi.runAllTimersAsync();
    expect(context.close).toHaveBeenCalledTimes(1);
  });

  it('closes a primed context when no playback follows', async () => {
    vi.useFakeTimers();
    const context = createFakeAudio();
    const controller = createUiSoundController(() => context);

    controller.prime(true);
    await vi.runAllTimersAsync();

    expect(context.close).toHaveBeenCalledTimes(1);
  });
});
