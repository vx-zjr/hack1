import { describe, expect, it } from 'vitest';
import { getModelQuality } from './modelQuality';

describe('getModelQuality', () => {
  it('uses the full desktop particle budget with a capped DPR', () => {
    expect(getModelQuality({ width: 1440, reducedMotion: false, devicePixelRatio: 2 })).toEqual({
      nodeCount: 48_000,
      maxDpr: 1.25,
      animate: true,
    });
  });

  it('uses the compact mobile particle budget and a 1x DPR', () => {
    expect(getModelQuality({ width: 390, reducedMotion: false, devicePixelRatio: 3 })).toEqual({
      nodeCount: 16_000,
      maxDpr: 1,
      animate: true,
    });
  });

  it('uses the reduced-motion mobile budget and freezes animation', () => {
    expect(getModelQuality({ width: 390, reducedMotion: true, devicePixelRatio: 3 })).toEqual({
      nodeCount: 8_000,
      maxDpr: 1,
      animate: false,
    });
  });
});
