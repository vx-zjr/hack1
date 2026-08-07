import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import {
  createUiSoundController,
  getResultSoundKind,
  getSoundPattern,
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
});
