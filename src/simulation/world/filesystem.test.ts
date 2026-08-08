import { describe, expect, it } from 'vitest';
import { resolvePath, readEntry, listDirectory } from './filesystem';
import { createInitialWorld } from './createInitialWorld';

describe('virtual filesystem', () => {
  it('normalizes absolute and relative paths without consulting the host filesystem', () => {
    expect(resolvePath('/root', '../etc//./hosts')).toBe('/etc/hosts');
    expect(resolvePath('/root', '/var///log/../log/sek')).toBe('/var/log/sek');
    expect(resolvePath('/root', '../../..')).toBe('/');
  });

  it('reads and lists only entries belonging to the active simulated host', () => {
    const world = createInitialWorld();

    expect(readEntry(world, 'local', '/etc/hosts')?.content).toContain('10.0.8.1');
    expect(listDirectory(world, 'local', '/etc').map((entry) => entry.path)).toContain('/etc/hosts');
  });
});
