import { describe, expect, expectTypeOf, it } from 'vitest';
import { getSoundPattern, type UiSoundKind } from './sound';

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
