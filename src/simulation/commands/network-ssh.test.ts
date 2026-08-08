import { describe, expect, it } from 'vitest';
import { fileCommands } from './files';
import { networkCommands } from './network';
import { shellCommands } from './shell';
import { sshCommands } from './ssh';
import { createCommandRegistry } from '../engine/commandRegistry';
import { executeCommand } from '../engine/executeCommand';
import { missionDefinitions } from '../missions/definitions';
import type { SimulationWorld } from '../types';
import { createInitialWorld } from '../world/createInitialWorld';

const registry = createCommandRegistry([...shellCommands, ...fileCommands, ...networkCommands, ...sshCommands]);
const run = (input: string, world: SimulationWorld) => executeCommand(input, world, registry, 1);
const text = (result: ReturnType<typeof run>) => result.lines.map((entry) => entry.text).join('\n');

describe('simulated network and SSH commands', () => {
  it('discovers hosts and services without making a network request', () => {
    const scanned = run('scan 10.0.8.0/24', createInitialWorld()).world;

    expect(scanned.hosts.node14.discovered).toBe(true);
    expect(scanned.hosts.node14.services.find((service) => service.port === 22)?.discovered).toBe(true);
  });

  it('requires discovery and a simulated credential before ssh succeeds', () => {
    const initial = createInitialWorld();
    expect(text(run('ssh ops@10.0.8.14', initial))).toContain('host unreachable');

    const discovered = run('scan', initial).world;
    expect(text(run('ssh ops@10.0.8.14', discovered))).toContain('Permission denied');

    const withCredential = structuredClone(discovered);
    withCredential.credentials['ops-alpha'].discovered = true;
    const connected = run('ssh 14', withCredential).world;
    expect(connected.sessions[connected.activeSessionId]).toMatchObject({
      id: 'ssh-node14-1', hostId: 'node14', username: 'ops', cwd: '/root', privilege: 'user',
    });
  });

  it('normalizes the advertised ops-alpha credential to the canonical ops session identity', () => {
    const discovered = run('scan', createInitialWorld()).world;
    discovered.credentials['ops-alpha'].discovered = true;

    const connected = run('ssh ops-alpha@node14', discovered).world;
    const session = connected.sessions[connected.activeSessionId];

    expect(session).toMatchObject({ hostId: 'node14', username: 'ops' });
    expect(missionDefinitions.foothold.objectives[0].isComplete(connected)).toBe(true);
  });

  it('reports only literal discovered topology through the real registry', () => {
    const scanned = run('nmap local', createInitialWorld()).world;

    expect(text(run('ping 10.0.8.14', scanned))).toMatch(/PING.*\n.*ms\n.*ms/s);
    expect(text(run('ports node14', scanned))).toContain('22');
    expect(text(run('hosts', scanned))).toContain('node14 10.0.8.14 linux');
    expect(text(run('netstat', scanned))).toContain('LISTEN');
    expect(text(run('traceroute 10.0.8.14', scanned))).toContain('10.0.8.0/24');
    expect(text(run('route', scanned))).toContain('10.0.8.0/24');
    expect(text(run('whois node14', scanned))).toContain('SIMULATED LOCAL REGISTRY');
    expect(text(run('inspect node14', scanned))).toContain('service 22/ssh');
  });

  it('lists stable sessions and returns to local without removing it', () => {
    const discovered = run('scan', createInitialWorld()).world;
    discovered.credentials['ops-alpha'].discovered = true;
    const connected = run('connect ops@node14', discovered).world;

    expect(text(run('sessions', connected))).toContain('* ssh-node14-1 node14 ops /root');
    const disconnected = run('exit', connected).world;
    expect(disconnected.activeSessionId).toBe('local');
    expect(disconnected.sessions.local).toBeDefined();
    expect(disconnected.sessions['ssh-node14-1']).toBeUndefined();
  });

  it('defers an ambiguous SSH shorthand until select chooses a discovered host', () => {
    const discovered = run('scan', createInitialWorld()).world;
    discovered.credentials['ops-alpha'].discovered = true;
    const pending = run('ssh node', discovered);

    expect(pending.world.pendingChoice).toMatchObject({ kind: 'host', options: ['node14', 'node27', 'node72'] });
    expect(text(pending)).toContain('1) node14');
    const selected = run('select 1', pending.world).world;
    expect(selected.pendingChoice).toBeNull();
    expect(selected.sessions[selected.activeSessionId]).toMatchObject({ hostId: 'node14', username: 'ops' });
  });

  it('discovers the archive key on the root node14 session and keeps copies virtual', () => {
    const discovered = run('scan', createInitialWorld()).world;
    discovered.credentials['ops-alpha'].discovered = true;
    const foothold = run('ssh 14', discovered).world;
    foothold.sessions[foothold.activeSessionId].privilege = 'root';

    const keyed = run('keys', foothold).world;
    expect(keyed.credentials['archive-root'].discovered).toBe(true);
    expect(text(run('fingerprint archive90', keyed))).toContain('host unreachable');

    const pivoted = run('tunnel 10.0.16.0/24', keyed).world;
    expect(pivoted.routes).toContain('10.0.16.0/24');
    const archiveDiscovered = run('scan 10.0.16.0/24', pivoted).world;
    expect(archiveDiscovered.hosts.archive90.discovered).toBe(true);
    expect(text(run('fingerprint 10.0.16.90', archiveDiscovered))).toContain('archive90');

    const archive = run('ssh root@10.0.16.90', archiveDiscovered).world;
    const exported = run('scp /srv/archive/objective.enc localhost:/exports/', archive).world;
    expect(exported.evidence).toContain('objective-exported');
    expect(exported.hosts.archive90.filesystem['/exports/objective.enc']).toBeUndefined();
  });

  it('copies simulated files between simulated host filesystems and records proxy routes', () => {
    const scanned = run('scan', createInitialWorld()).world;
    const routed = run('proxy 10.0.16.0/24', scanned).world;
    const unauthorized = run('scp node14:/srv/archive/manifest.db gateway:/tmp/manifest.copy', routed);
    expect(text(unauthorized)).toContain('Permission denied');
    expect(unauthorized.world.hosts.gateway.filesystem['/tmp/manifest.copy']).toBeUndefined();

    routed.credentials['ops-alpha'].discovered = true;
    const connected = run('ssh ops@node14', routed).world;
    const copied = run('scp node14:/srv/archive/manifest.db gateway:/tmp/manifest.copy', connected).world;

    expect(copied.routes).toContain('10.0.16.0/24');
    expect(copied.hosts.gateway.filesystem['/tmp/manifest.copy']).toMatchObject({
      content: 'archive manifest\n', owner: 'root',
    });
  });

  it('enforces SCP source reads and destination parent permissions', () => {
    const initial = createInitialWorld();
    const protectedSource = run('scp /etc/shadow gateway:/tmp/shadow.copy', initial);
    expect(text(protectedSource)).toContain('Permission denied');
    expect(protectedSource.world.hosts.gateway.filesystem['/tmp/shadow.copy']).toBeUndefined();

    const scanned = run('scan', initial).world;
    scanned.credentials['ops-alpha'].discovered = true;
    const connected = run('ssh ops@node14', scanned).world;
    const protectedDestination = run('scp /srv/archive/manifest.db node14:/root/manifest.copy', connected);
    expect(text(protectedDestination)).toContain('Permission denied');
    expect(protectedDestination.world.hosts.node14.filesystem['/root/manifest.copy']).toBeUndefined();
  });

  it('records export evidence only for the readable archive objective from the active archive session', () => {
    const routed = run('tunnel 10.0.16.0/24', createInitialWorld()).world;
    const discovered = run('scan 10.0.16.0/24', routed).world;
    discovered.credentials['archive-root'].discovered = true;
    const archive = run('ssh root@archive90', discovered).world;
    archive.hosts.archive90.filesystem['/srv/archive/manifest.db'] = {
      path: '/srv/archive/manifest.db', kind: 'file', owner: 'root', mode: '-rw-r--r--', content: 'lookalike',
    };

    const wrongSource = run('scp /srv/archive/manifest.db localhost:/exports/', archive);
    expect(wrongSource.world.evidence).not.toContain('objective-exported');

    const invalidDestination = structuredClone(archive);
    invalidDestination.hosts.archive90.filesystem['/exports'].mode = '----------';
    const blocked = run('scp /srv/archive/objective.enc localhost:/exports/', invalidDestination);
    expect(text(blocked)).toContain('Permission denied');
    expect(blocked.world.evidence).not.toContain('objective-exported');

    const exported = run('scp /srv/archive/objective.enc localhost:/exports/', archive);
    expect(exported.world.evidence).toContain('objective-exported');
  });

  it('starts remote sessions in materialized directories that can be listed from root', () => {
    const discovered = run('scan', createInitialWorld()).world;
    discovered.credentials['ops-alpha'].discovered = true;
    const connected = run('ssh ops@node14', discovered).world;

    expect(text(run('pwd', connected))).toContain('/root');
    expect(text(run('ls /root', connected))).not.toContain('No such file or directory');
    expect(text(run('ls /', connected))).toContain('srv');
  });

  it('refuses direct pivot-host scans until its simulated subnet is routed', () => {
    const initial = createInitialWorld();

    for (const target of ['10.0.16.90', 'archive90']) {
      const result = run(`scan ${target}`, initial);
      expect(result.world.hosts.archive90.discovered).toBe(false);
      expect(text(result)).toContain('no simulated hosts in route');
    }
  });

  it('preserves an explicit SSH username through an ambiguous host selection', () => {
    const discovered = run('scan', createInitialWorld()).world;
    discovered.credentials['ops-alpha'].discovered = true;

    const pending = run('ssh root@node', discovered);
    expect(pending.world.pendingChoice).toMatchObject({
      kind: 'host', options: ['node14', 'node27', 'node72'], username: 'root',
    });

    const selected = run('select 1', pending.world);
    expect(text(selected)).toContain('Permission denied');
    expect(selected.world.activeSessionId).toBe('local');
  });

  it('never reuses an SSH session ordinal after disconnect', () => {
    const discovered = run('scan', createInitialWorld()).world;
    discovered.credentials['ops-alpha'].discovered = true;
    const first = run('ssh 14', discovered).world;
    const disconnected = run('disconnect', first).world;
    const second = run('ssh 14', disconnected).world;

    expect(second.activeSessionId).toBe('ssh-node14-2');
    expect(second.nextSessionSequence).toBe(3);
  });

  it('refuses SSH connections when the session sequence is exhausted', () => {
    const discovered = run('scan', createInitialWorld()).world;
    discovered.credentials['ops-alpha'].discovered = true;
    discovered.nextSessionSequence = Number.MAX_SAFE_INTEGER;

    const result = run('ssh 14', discovered);

    expect(text(result)).toContain('ssh: session sequence exhausted');
    expect(result.lines).toContainEqual({ text: 'ssh: session sequence exhausted', tone: 'danger' });
    expect(result.world.activeSessionId).toBe('local');
    expect(result.world.sessions).toEqual(discovered.sessions);
    expect(result.world.nextSessionSequence).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('uses the archive subnet for default and local scans in an archive session', () => {
    const routed = run('tunnel 10.0.16.0/24', createInitialWorld()).world;
    const discovered = run('scan 10.0.16.0/24', routed).world;
    discovered.credentials['archive-root'].discovered = true;
    const archiveSession = run('ssh root@10.0.16.90', discovered).world;

    for (const input of ['scan', 'scan local']) {
      const scanned = run(input, structuredClone(archiveSession));
      expect(scanned.world.hosts.archive90.subnet).toBe('10.0.16.0/24');
      expect(scanned.world.hosts.node14.discovered).toBe(false);
      expect(text(scanned)).toContain('archive90');
    }
  });

  it('exposes archive90 only at its literal pivot address after routing', () => {
    const routed = run('tunnel 10.0.16.0/24', createInitialWorld()).world;

    const staleAddress = run('scan 10.0.8.90', routed);
    expect(staleAddress.world.hosts.archive90.discovered).toBe(false);
    expect(text(staleAddress)).toContain('no simulated hosts in route');

    const pivotAddress = run('scan 10.0.16.90', routed);
    expect(pivotAddress.world.hosts.archive90).toMatchObject({
      ip: '10.0.16.90', subnet: '10.0.16.0/24', discovered: true,
    });
    expect(text(run('ssh root@10.0.8.90', pivotAddress.world))).toContain('host unreachable');
  });
});
