import { describe, expect, it } from 'vitest';
import { fileCommands } from './files';
import { shellCommands } from './shell';
import { createCommandRegistry } from '../engine/commandRegistry';
import { executeCommand } from '../engine/executeCommand';
import { createInitialWorld } from '../world/createInitialWorld';
import type { SimulationWorld } from '../types';

const registry = createCommandRegistry([...shellCommands, ...fileCommands]);
const run = (input: string, world: SimulationWorld) => executeCommand(input, world, registry, 1);
const text = (result: ReturnType<typeof run>) => result.lines.map((line) => line.text).join('\n');

describe('shell and file commands', () => {
  it('changes directory without touching the real filesystem', () => {
    const after = run('cd /etc', createInitialWorld()).world;
    expect(after.sessions.local.cwd).toBe('/etc');
  });

  it('reads a virtual file and refuses a protected virtual file', () => {
    expect(text(run('cat /etc/hosts', createInitialWorld()))).toContain('10.0.8.1');
    expect(text(run('cat /etc/shadow', createInitialWorld()))).toContain('Permission denied');
  });

  it('supports help, history, whoami, pwd, and ls through the real registry and engine', () => {
    const world = createInitialWorld();
    expect(text(run('help', world))).toContain('shell');
    expect(text(run('whoami', world))).toContain('root');
    expect(text(run('pwd', world))).toContain('/root');
    expect(text(run('ls /', world))).toContain('etc');
    expect(text(run('history', run('pwd', world).world))).toContain('1  pwd');
  });

  it('reports Linux-style virtual filesystem errors', () => {
    expect(text(run('cat /missing', createInitialWorld()))).toContain('No such file or directory');
    expect(text(run('ls /etc/hosts', createInitialWorld()))).toContain('Not a directory');
  });

  it('keeps clear output empty while preserving bounded engine history', () => {
    const before = run('pwd', createInitialWorld()).world;
    const after = run('clear', before);
    expect(after.lines).toEqual([]);
    expect(after.world.transcript).toEqual([]);
    expect(after.world.history).toEqual(['pwd', 'clear']);
  });

  it('finds the simulated credential clue and records only simulation-world effects', () => {
    const after = run('grep credential_ref /var/log/sek/bootstrap.log', createInitialWorld()).world;
    expect(after.credentials['ops-alpha'].discovered).toBe(true);
    expect(after.evidence).toContain('credential-ops-alpha');
  });

  it('reports simulated identity, environment, and process state', () => {
    const world = createInitialWorld();
    expect(text(run('id', world))).toContain('uid=0(root)');
    expect(text(run('groups', world))).toContain('root');
    expect(text(run('env', world))).toContain('SEK_SIMULATION=1');
    expect(text(run('ps', world))).toContain('PID');
  });

  it('reads, searches, copies, moves, and changes modes only in the virtual filesystem', () => {
    const world = createInitialWorld();
    const tailed = text(run('tail -n 1 /etc/hosts', world));
    expect(tailed).toContain('10.0.8.1 gateway');
    expect(text(run('find /etc -name hosts', world))).toContain('/etc/hosts');

    const copied = run('cp /etc/hosts /tmp/hosts.copy', world).world;
    expect(copied.hosts.gateway.filesystem['/tmp/hosts.copy'].content).toContain('localhost');
    const moved = run('mv /tmp/hosts.copy /tmp/hosts.moved', copied).world;
    expect(moved.hosts.gateway.filesystem['/tmp/hosts.copy']).toBeUndefined();
    const chmodded = run('chmod 600 /tmp/hosts.moved', moved).world;
    expect(chmodded.hosts.gateway.filesystem['/tmp/hosts.moved'].mode).toBe('-rw-------');
  });

  it('mutates only simulated process data when killing a process', () => {
    const world = createInitialWorld();
    world.hosts.gateway.processes = [{ pid: 101, name: 'sek-agent', user: 'root', state: 'running' }];

    expect(text(run('top', world))).toContain('sek-agent');
    expect(text(run('jobs', world))).toContain('[101] running sek-agent');
    const after = run('kill 101', world).world;
    expect(after.hosts.gateway.processes[0].state).toBe('stopped');
  });

  it('refuses copies into the virtual root when the active user cannot write it', () => {
    const world = createInitialWorld();
    world.sessions.local = { ...world.sessions.local, username: 'analyst', privilege: 'user' };

    const after = run('cp /etc/hosts /owned', world);
    expect(text(after)).toContain('Permission denied');
    expect(after.world.hosts.gateway.filesystem['/owned']).toBeUndefined();
  });

  it('preserves a virtual file when mv resolves the destination to its own path', () => {
    const world = createInitialWorld();
    world.hosts.gateway.filesystem['/tmp/a'] = {
      path: '/tmp/a', kind: 'file', owner: 'root', mode: '-rw-r--r--', content: 'keep me',
    };

    const after = run('mv /tmp/a /tmp/a', world).world;
    expect(after.hosts.gateway.filesystem['/tmp/a']?.content).toBe('keep me');
  });

  it('refuses find traversal through a readable but non-executable virtual directory', () => {
    const world = createInitialWorld();
    world.sessions.local = { ...world.sessions.local, username: 'analyst', privilege: 'user' };
    world.hosts.gateway.filesystem['/tmp/read-only'] = {
      path: '/tmp/read-only', kind: 'directory', owner: 'root', mode: 'drwxr--r--',
    };
    world.hosts.gateway.filesystem['/tmp/read-only/secret'] = {
      path: '/tmp/read-only/secret', kind: 'file', owner: 'root', mode: '-rw-r--r--', content: 'secret',
    };

    const after = run('find /tmp/read-only', world);
    expect(text(after)).toContain('Permission denied');
    expect(text(after)).not.toContain('/tmp/read-only/secret');
  });

  it('refuses find traversal when any virtual ancestor lacks execute permission', () => {
    const world = createInitialWorld();
    world.sessions.local = { ...world.sessions.local, username: 'analyst', privilege: 'user' };
    world.hosts.gateway.filesystem['/tmp/blocked'] = {
      path: '/tmp/blocked', kind: 'directory', owner: 'root', mode: 'drwxr--r--',
    };
    world.hosts.gateway.filesystem['/tmp/blocked/open'] = {
      path: '/tmp/blocked/open', kind: 'directory', owner: 'root', mode: 'drwxr-xr-x',
    };
    world.hosts.gateway.filesystem['/tmp/blocked/open/secret'] = {
      path: '/tmp/blocked/open/secret', kind: 'file', owner: 'root', mode: '-rw-r--r--', content: 'secret',
    };

    const after = run('find /tmp/blocked/open', world);
    expect(text(after)).toContain('Permission denied');
    expect(text(after)).not.toContain('/tmp/blocked/open/secret');
  });

  it('refuses shell reads and listings through a non-executable ancestor', () => {
    const world = createInitialWorld();
    world.sessions.local = { ...world.sessions.local, username: 'analyst', privilege: 'user' };
    world.hosts.gateway.filesystem['/tmp/blocked'] = {
      path: '/tmp/blocked', kind: 'directory', owner: 'root', mode: 'drwxr--r--',
    };
    world.hosts.gateway.filesystem['/tmp/blocked/open'] = {
      path: '/tmp/blocked/open', kind: 'directory', owner: 'root', mode: 'drwxr-xr-x',
    };
    world.hosts.gateway.filesystem['/tmp/blocked/open/secret'] = {
      path: '/tmp/blocked/open/secret', kind: 'file', owner: 'root', mode: '-rw-r--r--', content: 'classified',
    };

    for (const command of ['cat /tmp/blocked/open/secret', 'ls /tmp/blocked/open', 'cd /tmp/blocked/open']) {
      const result = run(command, structuredClone(world));
      expect(text(result), command).toContain('Permission denied');
      expect(text(result), command).not.toContain('classified');
    }
  });

  it('does not let find from root reveal descendants of a non-executable directory', () => {
    const world = createInitialWorld();
    world.sessions.local = { ...world.sessions.local, username: 'analyst', privilege: 'user' };
    world.hosts.gateway.filesystem['/tmp/blocked'] = {
      path: '/tmp/blocked', kind: 'directory', owner: 'root', mode: 'drwxr--r--',
    };
    world.hosts.gateway.filesystem['/tmp/blocked/hidden'] = {
      path: '/tmp/blocked/hidden', kind: 'file', owner: 'root', mode: '-rw-r--r--', content: 'classified',
    };

    expect(text(run('find / -name hidden', world))).not.toContain('/tmp/blocked/hidden');
  });

  it('requires execute as well as write permission on a copy destination directory', () => {
    const world = createInitialWorld();
    world.sessions.local = { ...world.sessions.local, username: 'analyst', privilege: 'user' };
    world.hosts.gateway.filesystem['/tmp/drop'] = {
      path: '/tmp/drop', kind: 'directory', owner: 'root', mode: 'drwx-w--w-',
    };

    const result = run('cp /etc/hosts /tmp/drop/hosts', world);

    expect(text(result)).toContain('Permission denied');
    expect(result.world.hosts.gateway.filesystem['/tmp/drop/hosts']).toBeUndefined();
  });
});
