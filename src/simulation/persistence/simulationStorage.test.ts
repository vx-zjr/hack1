import { describe, expect, it } from 'vitest';
import { createInitialWorld } from '../world/createInitialWorld';
import { hydrateSimulation, serializeSimulation } from './simulationStorage';

describe('simulation storage', () => {
  it('creates the stable default world when storage is empty', () => {
    const result = hydrateSimulation(null);

    expect(result).toEqual({
      world: createInitialWorld(1337),
      backupRaw: null,
      warning: null,
    });
  });

  it('restores a valid v1 world including sessions, missions, settings, and pending username choice', () => {
    const world = createInitialWorld(72);
    world.sessions.ops = {
      id: 'ops', hostId: 'node14', username: 'ops-alpha', cwd: '/srv', privilege: 'user', connectedAt: 12,
    };
    world.sessionOrder = ['local', 'ops'];
    world.activeSessionId = 'ops';
    world.nextSessionSequence = 9;
    world.missions.recon = { ...world.missions.recon, status: 'complete', objectiveIndex: 2, completedObjectives: ['scan'] };
    world.settings.sound = false;
    world.pendingChoice = { kind: 'host', options: ['node14'], username: 'ops-alpha' };

    const result = hydrateSimulation(JSON.stringify(world));

    expect(result.backupRaw).toBeNull();
    expect(result.warning).toBeNull();
    expect(result.world).toMatchObject({
      seed: 72,
      activeSessionId: 'ops',
      nextSessionSequence: 9,
      sessionOrder: ['local', 'ops'],
      settings: { sound: false, reducedMotion: false, telemetryOpen: false, theme: 'phosphor' },
      pendingChoice: { kind: 'host', options: ['node14'], username: 'ops-alpha' },
    });
    expect(result.world.sessions.ops.username).toBe('ops-alpha');
    expect(result.world.missions.recon).toMatchObject({ status: 'complete', objectiveIndex: 2, completedObjectives: ['scan'] });
  });

  it('backs up malformed JSON and starts from a fresh world', () => {
    const result = hydrateSimulation('{not-json');

    expect(result.world).toEqual(createInitialWorld(1337));
    expect(result.backupRaw).toBe('{not-json');
    expect(result.warning).toMatch(/invalid/i);
  });

  it('keeps the newest 500 history entries and 2,000 transcript lines when serializing', () => {
    const world = createInitialWorld();
    world.history = Array.from({ length: 502 }, (_, index) => `command-${index}`);
    world.transcript = Array.from({ length: 2_002 }, (_, index) => ({
      id: `line-${index}`, text: `output-${index}`, tone: 'normal' as const, timestamp: index,
    }));
    world.nextLineSequence = 2_002;

    const result = hydrateSimulation(serializeSimulation(world));

    expect(result.world.history).toEqual(['command-2', 'command-3', 'command-4', ...Array.from({ length: 497 }, (_, index) => `command-${index + 5}`)]);
    expect(result.world.history).toHaveLength(500);
    expect(result.world.transcript).toHaveLength(2_000);
    expect(result.world.transcript[0]).toMatchObject({ id: 'line-2', text: 'output-2' });
    expect(result.world.transcript.at(-1)).toMatchObject({ id: 'line-2001', text: 'output-2001' });
  });

  it('backs up unknown schema versions instead of trusting their shape', () => {
    const raw = JSON.stringify({ schemaVersion: 99, seed: 12 });
    const result = hydrateSimulation(raw);

    expect(result.world).toEqual(createInitialWorld(1337));
    expect(result.backupRaw).toBe(raw);
    expect(result.warning).toMatch(/schema/i);
  });

  it('rejects malformed next session sequences and pending choice usernames', () => {
    const malformed = createInitialWorld();
    malformed.nextSessionSequence = 0;
    malformed.pendingChoice = { kind: 'host', options: ['node14'], username: 42 as never };

    const result = hydrateSimulation(JSON.stringify(malformed));

    expect(result.world).toEqual(createInitialWorld(1337));
    expect(result.backupRaw).toBe(JSON.stringify(malformed));
  });

  it('rejects a transcript sequence that would reuse an existing line ID', () => {
    const malformed = createInitialWorld();
    malformed.transcript = [{ id: 'line-8', text: 'saved', tone: 'normal', timestamp: 1 }];
    malformed.nextLineSequence = 8;
    const raw = JSON.stringify(malformed);

    const result = hydrateSimulation(raw);

    expect(result.world).toEqual(createInitialWorld(1337));
    expect(result.backupRaw).toBe(raw);
  });

  it('rejects a session sequence that would reuse an existing SSH session ID', () => {
    const malformed = createInitialWorld();
    malformed.sessions['ssh-node14-4'] = {
      id: 'ssh-node14-4', hostId: 'node14', username: 'ops-alpha', cwd: '/', privilege: 'user', connectedAt: 1,
    };
    malformed.sessionOrder.push('ssh-node14-4');
    malformed.nextSessionSequence = 4;
    const raw = JSON.stringify(malformed);

    const result = hydrateSimulation(raw);

    expect(result.world).toEqual(createInitialWorld(1337));
    expect(result.backupRaw).toBe(raw);
  });

  it('rejects an unsafe next transcript sequence', () => {
    const malformed = createInitialWorld();
    malformed.nextLineSequence = Number.MAX_SAFE_INTEGER + 1;
    const raw = JSON.stringify(malformed);

    const result = hydrateSimulation(raw);

    expect(result.world).toEqual(createInitialWorld(1337));
    expect(result.backupRaw).toBe(raw);
  });

  it('rejects an unsafe next session sequence', () => {
    const malformed = createInitialWorld();
    malformed.nextSessionSequence = Number.MAX_SAFE_INTEGER + 1;
    const raw = JSON.stringify(malformed);

    const result = hydrateSimulation(raw);

    expect(result.world).toEqual(createInitialWorld(1337));
    expect(result.backupRaw).toBe(raw);
  });
});
