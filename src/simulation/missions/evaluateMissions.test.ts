import { describe, expect, it } from 'vitest';
import type { MissionId, SimulationWorld } from '../types';
import { createInitialWorld } from '../world/createInitialWorld';
import { missionDefinitions } from './definitions';
import { evaluateMissions } from './evaluateMissions';

const completePredicate = (missionId: MissionId, world: SimulationWorld) =>
  missionDefinitions[missionId].objectives.every((objective) => objective.isComplete(world));

describe('missionDefinitions', () => {
  it('completes recon only after node14 and its SSH port are discovered', () => {
    const world = createInitialWorld();
    world.hosts.node14.discovered = true;
    world.hosts.node14.services = [{ port: 22, name: 'ssh', version: 'OpenSSH 9.3', discovered: false }];

    expect(completePredicate('recon', world)).toBe(false);
    world.hosts.node14.services[0].discovered = true;
    expect(completePredicate('recon', world)).toBe(true);
  });

  it('completes foothold when a retained ops session exists on node14', () => {
    const world = createInitialWorld();
    world.sessions.retained = {
      id: 'retained', hostId: 'node14', username: 'ops', cwd: '/root', privilege: 'user', connectedAt: 1,
    };

    expect(completePredicate('foothold', world)).toBe(true);
    world.sessions.retained.username = 'root';
    expect(completePredicate('foothold', world)).toBe(false);
  });

  it('completes forensics only with audit and manifest evidence', () => {
    const world = createInitialWorld();
    world.evidence.push('audit-sek-agent');

    expect(completePredicate('forensics', world)).toBe(false);
    world.evidence.push('manifest-hash');
    expect(completePredicate('forensics', world)).toBe(true);
  });

  it('completes pivot only after routing and discovering archive90', () => {
    const world = createInitialWorld();
    world.routes.push('10.0.16.0/24');

    expect(completePredicate('pivot', world)).toBe(false);
    world.hosts.archive90.discovered = true;
    expect(completePredicate('pivot', world)).toBe(true);
  });

  it('completes root only with exploit evidence and node14 root access', () => {
    const world = createInitialWorld();
    world.evidence.push('root-sek-agent');
    world.sessions.root = {
      id: 'root', hostId: 'node14', username: 'ops', cwd: '/root', privilege: 'user', connectedAt: 1,
    };

    expect(completePredicate('root', world)).toBe(false);
    world.sessions.root.privilege = 'root';
    expect(completePredicate('root', world)).toBe(true);
  });

  it('completes extract only after the objective is exported', () => {
    const world = createInitialWorld();

    expect(completePredicate('extract', world)).toBe(false);
    world.evidence.push('objective-exported');
    expect(completePredicate('extract', world)).toBe(true);
  });
});

describe('evaluateMissions', () => {
  it('completes the active mission, unlocks the next, and preserves free-shell state', () => {
    const before = createInitialWorld();
    before.missions.recon.status = 'active';
    before.activeMissionId = 'recon';
    before.sessions.local.cwd = '/etc';
    before.hosts.node14.discovered = true;
    before.hosts.node14.services = [{ port: 22, name: 'ssh', version: 'OpenSSH 9.3', discovered: true }];
    const after = structuredClone(before);
    after.evidence.push('free-shell-marker');

    const result = evaluateMissions(before, after, 'ports');

    expect(result.world.missions.recon).toMatchObject({
      status: 'complete', objectiveIndex: 2, completedObjectives: ['discover-node14', 'discover-node14-ssh'],
    });
    expect(result.world.missions.foothold.status).toBe('available');
    expect(result.world.activeMissionId).toBeNull();
    expect(result.world.sessions.local.cwd).toBe('/etc');
    expect(result.world.evidence).toContain('free-shell-marker');
    expect(result.lines.filter((line) => line.tone === 'success')).toHaveLength(3);
  });

  it('is idempotent after recorded objectives and mission completion', () => {
    const world = createInitialWorld();
    world.missions.recon = {
      id: 'recon', status: 'complete', objectiveIndex: 2,
      completedObjectives: ['discover-node14', 'discover-node14-ssh'],
    };
    world.missions.foothold.status = 'available';
    world.hosts.node14.discovered = true;
    world.hosts.node14.services = [{ port: 22, name: 'ssh', version: 'OpenSSH 9.3', discovered: true }];

    const result = evaluateMissions(world, structuredClone(world), 'ports');

    expect(result.world).toEqual(world);
    expect(result.lines).toEqual([]);
  });
});
