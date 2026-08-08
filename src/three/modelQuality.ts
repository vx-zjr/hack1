export type ModelQualityInput = {
  width: number;
  reducedMotion: boolean;
  devicePixelRatio: number;
};

export type ModelQuality = {
  nodeCount: number;
  maxDpr: number;
  animate: boolean;
};

export function getModelQuality({ width, reducedMotion }: ModelQualityInput): ModelQuality {
  const compact = width < 768;

  if (reducedMotion) {
    return {
      nodeCount: compact ? 8_000 : 24_000,
      maxDpr: compact ? 1 : 1.25,
      animate: false,
    };
  }

  return {
    nodeCount: compact ? 16_000 : 48_000,
    maxDpr: compact ? 1 : 1.25,
    animate: true,
  };
}
