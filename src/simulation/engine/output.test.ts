import { describe, expect, it } from 'vitest';
import { createInitialWorld } from '../world/createInitialWorld';
import { appendBoundedOutput } from './output';

describe('appendBoundedOutput', () => {
  it('keeps only the newest bounded history and transcript entries', () => {
    const world = createInitialWorld();
    world.history = Array.from({ length: 500 }, (_, index) => `command-${index}`);
    world.transcript = Array.from({ length: 2_000 }, (_, index) => ({
      id: `old-${index}`,
      text: `old-${index}`,
      tone: 'normal' as const,
      timestamp: index,
    }));

    const result = appendBoundedOutput(world, 'latest', [{ text: 'complete', tone: 'success' }], 7);

    expect(world.history).toHaveLength(500);
    expect(result.history).toHaveLength(500);
    expect(result.history[0]).toBe('command-1');
    expect(result.history.at(-1)).toBe('latest');
    expect(result.transcript).toHaveLength(2_000);
    expect(result.transcript[0].id).toBe('old-1');
    expect(result.transcript.at(-1)).toEqual({ id: 'line-1', text: 'complete', tone: 'success', timestamp: 7 });
  });
});
