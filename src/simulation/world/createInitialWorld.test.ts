import { describe, expect, it } from 'vitest';
import { createInitialWorld } from './createInitialWorld';

describe('createInitialWorld', () => {
  it('creates the stable tutorial world and local root session', () => {
    const world = createInitialWorld(1337);

    expect(world.schemaVersion).toBe(1);
    expect(Object.keys(world.hosts)).toHaveLength(10);
    expect(world.hosts.gateway.ip).toBe('10.0.8.1');
    expect(world.hosts.node14.ip).toBe('10.0.8.14');
    expect(world.hosts.node14.discovered).toBe(false);
    expect(world.sessions.local).toMatchObject({
      hostId: 'gateway',
      username: 'root',
      cwd: '/root',
      privilege: 'root',
    });
    expect(world.activeSessionId).toBe('local');
    expect(world.history).toEqual([]);
    expect(world.transcript).toEqual([]);
  });

  it('returns the same tutorial-critical data for the same seed', () => {
    expect(createInitialWorld(1337)).toEqual(createInitialWorld(1337));
  });

  it('materializes every filesystem ancestor and each host session home', () => {
    const world = createInitialWorld();

    for (const host of Object.values(world.hosts)) {
      expect(host.filesystem['/'], `${host.id} root`).toMatchObject({ path: '/', kind: 'directory' });
      expect(host.filesystem['/root'], `${host.id} home`).toMatchObject({ path: '/root', kind: 'directory' });
      for (const path of Object.keys(host.filesystem)) {
        if (path === '/') continue;
        const parent = path.slice(0, path.lastIndexOf('/')) || '/';
        expect(host.filesystem[parent], `${host.id}:${path} parent`).toMatchObject({ path: parent, kind: 'directory' });
      }
    }
  });
});
