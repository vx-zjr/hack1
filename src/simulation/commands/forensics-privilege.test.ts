import { describe, expect, it } from 'vitest';
import { fileCommands } from './files';
import { forensicsCommands } from './forensics';
import { networkCommands } from './network';
import { privilegeCommands } from './privilege';
import { shellCommands } from './shell';
import { sshCommands } from './ssh';
import { createCommandRegistry } from '../engine/commandRegistry';
import { executeCommand } from '../engine/executeCommand';
import type { SimulationWorld } from '../types';
import { createInitialWorld } from '../world/createInitialWorld';

const registry = createCommandRegistry([
  ...shellCommands,
  ...fileCommands,
  ...networkCommands,
  ...sshCommands,
  ...forensicsCommands,
  ...privilegeCommands,
]);
const run = (input: string, world: SimulationWorld) => executeCommand(input, world, registry, 1);
const text = (result: ReturnType<typeof run>) => result.lines.map((entry) => entry.text).join('\n');

const worldOnNode14AsOps = (): SimulationWorld => {
  const credential = run('grep credential /var/log/sek/bootstrap.log', createInitialWorld()).world;
  const discovered = run('scan 10.0.8.0/24', credential).world;
  return run('ssh ops@node14', discovered).world;
};

describe('simulated forensic and privilege commands', () => {
  it('discovers the tutorial credential through virtual log analysis', () => {
    const result = run('grep credential /var/log/sek/bootstrap.log', createInitialWorld());

    expect(result.world.credentials['ops-alpha'].discovered).toBe(true);
    expect(result.world.evidence).toContain('credential-ops-alpha');
  });

  it('keeps privilege escalation locked until audit evidence is discovered', () => {
    const sshWorld = worldOnNode14AsOps();
    expect(text(run('sudo -s', sshWorld))).toContain('Permission denied');
    expect(text(run('exploit sek-agent', sshWorld))).toContain('audit evidence required');

    const audited = run('audit sek-agent', sshWorld).world;
    const exploited = run('exploit sek-agent', audited).world;
    const root = run('sudo -s', exploited).world;
    expect(root.sessions[root.activeSessionId].privilege).toBe('root');
    expect(root.evidence).toEqual(expect.arrayContaining(['audit-sek-agent', 'root-sek-agent']));
  });

  it('limits audit evidence to the node14 simulated service', () => {
    const gateway = createInitialWorld();
    const noTarget = run('audit sek-agent', gateway);

    expect(text(noTarget)).toContain('No such simulated service');
    expect(noTarget.world.evidence).not.toContain('audit-sek-agent');
  });

  it('hashes only virtual manifest content and records its evidence', () => {
    const result = run('hash /srv/archive/manifest.db', worldOnNode14AsOps());

    expect(text(result)).toContain('SHA256');
    expect(result.world.evidence).toContain('manifest-hash');
  });

  it('returns bounded deterministic forensic views through the real registry', () => {
    const world = worldOnNode14AsOps();
    const commands = [
      ['journalctl -u sek-agent', 'sek-agent'],
      ['logs sek-agent', 'sek-agent'],
      ['dmesg', 'SIMULATED'],
      ['strings /srv/archive/manifest.db', 'archive manifest'],
      ['events', 'SIMULATED EVENTS'],
      ['trace sek-agent', 'sek-agent'],
      ['timeline', 'SIMULATED TIMELINE'],
      ['watch services', 'snapshot 1/1'],
      ['diff /srv/archive/manifest.db /srv/archive/manifest.db', 'no differences'],
      ['services', 'sek-agent'],
      ['systemctl status sek-agent', 'active (running)'],
    ] as const;

    for (const [command, expected] of commands) expect(text(run(command, world))).toContain(expected);
  });

  it('accepts only literal simulated service IDs for escalation', () => {
    const audited = run('audit sek-agent', worldOnNode14AsOps()).world;
    const rejected = run('exploit /bin/sh', audited);
    const root = run('exploit sek-agent', audited).world;

    expect(text(rejected)).toContain('unknown simulated service');
    expect(root.evidence).toContain('root-sek-agent');
    expect(run('su root', root).world.sessions[root.activeSessionId].privilege).toBe('root');
  });

  it('does not expose node14 sek-agent logs from the gateway', () => {
    const gateway = createInitialWorld();

    expect(text(run('journalctl', gateway))).not.toContain('sek-agent');
    expect(text(run('logs', gateway))).not.toContain('sek-agent');
  });

  it('keeps node14 root evidence bound to the active node14 session', () => {
    const audited = run('audit sek-agent', worldOnNode14AsOps()).world;
    const exploited = run('exploit sek-agent', audited).world;
    const gateway = run('disconnect', exploited).world;

    expect(text(run('sudo -s', gateway))).toContain('Permission denied');
    expect(text(run('su root', gateway))).toContain('Permission denied');
  });

  it('does not grant manifest evidence for a copied lookalike path on another host', () => {
    const world = createInitialWorld();
    const manifest = world.hosts.node14.filesystem['/srv/archive/manifest.db'];
    world.hosts.gateway.filesystem['/srv'] = {
      path: '/srv', kind: 'directory', owner: 'root', mode: 'drwxr-xr-x',
    };
    world.hosts.gateway.filesystem['/srv/archive'] = {
      path: '/srv/archive', kind: 'directory', owner: 'root', mode: 'drwxr-xr-x',
    };
    world.hosts.gateway.filesystem['/srv/archive/manifest.db'] = { ...manifest };

    const result = run('hash /srv/archive/manifest.db', world);
    expect(text(result)).toContain('SHA256');
    expect(result.world.evidence).not.toContain('manifest-hash');
  });

  it('does not grant audit evidence when audit has surplus arguments', () => {
    const result = run('audit sek-agent extra', worldOnNode14AsOps());

    expect(text(result)).toContain('usage: audit <service>');
    expect(result.world.evidence).not.toContain('audit-sek-agent');
  });

  it('rejects invalid forensic and service argument counts without side effects', () => {
    const world = worldOnNode14AsOps();
    const commands = [
      ['trace sek-agent extra', 'usage: trace <service>'],
      ['hash /srv/archive/manifest.db extra', 'usage: hash <file>'],
      ['strings /srv/archive/manifest.db extra', 'usage: strings <file>'],
      ['diff /srv/archive/manifest.db /srv/archive/manifest.db extra', 'usage: diff <file> <file>'],
      ['services extra', 'usage: services'],
      ['systemctl status sek-agent extra', 'usage: systemctl status <service>'],
      ['journalctl -u', 'usage: journalctl [-u service]'],
    ] as const;

    for (const [command, expected] of commands) {
      const result = run(command, world);
      expect(text(result)).toContain(expected);
      expect(result.world.evidence).toEqual(world.evidence);
    }
  });

  it('refuses forensic file access through a non-executable virtual ancestor', () => {
    const world = worldOnNode14AsOps();
    world.hosts.node14.filesystem['/srv/archive'] = {
      path: '/srv/archive', kind: 'directory', owner: 'root', mode: 'drwx------',
    };

    for (const command of ['hash /srv/archive/manifest.db', 'strings /srv/archive/manifest.db']) {
      const result = run(command, structuredClone(world));
      expect(text(result), command).toContain('Permission denied');
      expect(result.world.evidence, command).not.toContain('manifest-hash');
    }
  });
});
