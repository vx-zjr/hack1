import { describe, expect, it } from 'vitest';
import { commandRegistry } from '../commands';
import { executeCommand } from '../engine/executeCommand';
import type { SimulationWorld } from '../types';
import { createInitialWorld } from '../world/createInitialWorld';

const execute = (input: string, world: SimulationWorld) => executeCommand(input, world, commandRegistry, 1);

describe('complete mission campaign', () => {
  it('completes the literal six-stage path through the real command registry', () => {
    const commands = [
      'use recon',
      'scan 10.0.8.0/24',
      'ports 10.0.8.14',
      'use foothold',
      'grep credential /var/log/sek/bootstrap.log',
      'ssh ops@10.0.8.14',
      'use forensics',
      'journalctl',
      'audit sek-agent',
      'hash /srv/archive/manifest.db',
      'use pivot',
      'tunnel 10.0.16.0/24',
      'scan 10.0.16.0/24',
      'use root',
      'exploit sek-agent',
      'sudo -s',
      'use extract',
      'keys',
      'ssh root@10.0.16.90',
      'find / -name objective.enc',
      'scp /srv/archive/objective.enc localhost:/exports/',
    ];

    const finalWorld = commands.reduce((world, input) => execute(input, world).world, createInitialWorld(1337));

    expect(Object.values(finalWorld.missions).every((mission) => mission.status === 'complete')).toBe(true);
    expect(finalWorld.evidence).toContain('objective-exported');
  });

  it('registers every first-release command and alias', () => {
    const commandNames = [
      'help', 'clear', 'history', 'whoami', 'id', 'groups', 'pwd', 'cd', 'ls', 'env', 'ps', 'top', 'jobs', 'kill',
      'cat', 'tail', 'grep', 'find', 'cp', 'mv', 'chmod',
      'scan', 'ping', 'ports', 'hosts', 'netstat', 'traceroute', 'route', 'whois', 'inspect',
      'ssh', 'select', 'sessions', 'disconnect', 'fingerprint', 'keys', 'tunnel', 'proxy', 'scp',
      'journalctl', 'logs', 'dmesg', 'audit', 'hash', 'strings', 'events', 'trace', 'timeline', 'watch', 'diff',
      'services', 'systemctl', 'sudo', 'su', 'exploit',
      'missions', 'use', 'objective', 'status', 'hint', 'inventory', 'save', 'sound', 'reduced-motion', 'theme', 'reset', 'confirm',
    ];

    expect(commandRegistry.list().map((handler) => handler.name)).toEqual(commandNames);
    expect(commandRegistry.resolve('?')?.name).toBe('help');
    expect(commandRegistry.resolve('nmap')?.name).toBe('scan');
    expect(commandRegistry.resolve('connect')?.name).toBe('ssh');
    expect(commandRegistry.resolve('exit')?.name).toBe('disconnect');
  });

  it('applies exact settings and typed reset commands without resetting early', () => {
    let world = createInitialWorld(99);
    world.sessions.local.cwd = '/etc';

    world = execute('sound off', world).world;
    world = execute('reduced-motion on', world).world;
    world = execute('theme phosphor', world).world;
    expect(world.settings).toEqual({ sound: false, reducedMotion: true, telemetryOpen: false, theme: 'phosphor' });

    const pending = execute('reset --all', world);
    expect(pending.world.pendingConfirmation).toEqual({ kind: 'reset-all', token: 'RESET' });
    expect(pending.world.sessions.local.cwd).toBe('/etc');
    expect(pending.lines.map((line) => line.text).join('\n')).toContain('confirm RESET');

    const rejected = execute('confirm reset', pending.world);
    expect(rejected.world.sessions.local.cwd).toBe('/etc');
    expect(rejected.world.pendingConfirmation).not.toBeNull();

    const reset = execute('confirm RESET', rejected.world);
    expect(reset.world.sessions.local.cwd).toBe('/root');
    expect(reset.world.pendingConfirmation).toBeNull();
    expect(reset.world.seed).toBe(1337);
  });
});
