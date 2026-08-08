import type { CommandHandler, CommandResult, Credential, SimHost, SimulationWorld, VirtualEntry } from '../types';
import { accessPath, canWrite, resolvePath } from '../world/filesystem';
import { getActiveHost, getActiveSession } from '../world/worldQueries';
import { findSimHost, matchingSimHosts, simulatedAddress } from './network';

const line = (text: string, tone: CommandResult['lines'][number]['tone'] = 'normal') => ({ text, tone });

const credentialUser = (credential: Credential): string => credential.username.split('-')[0];

const updateCredential = (world: SimulationWorld, credentialId: string): SimulationWorld => ({
  ...world,
  credentials: { ...world.credentials, [credentialId]: { ...world.credentials[credentialId], discovered: true } },
});

const parseRemote = (input: string): { username?: string; target: string } => {
  const separator = input.indexOf('@');
  return separator < 0 ? { target: input } : { username: input.slice(0, separator), target: input.slice(separator + 1) };
};

const connectToHost = (world: SimulationWorld, host: SimHost, requestedUser: string | undefined, now: number): CommandResult => {
  const sshService = host.services.find((service) => service.port === 22 && service.discovered);
  if (!sshService) return { world, lines: [line(`ssh: ${simulatedAddress(host)}: Connection refused`, 'danger')] };
  const credential = Object.values(world.credentials).find((candidate) => candidate.hostId === host.id && candidate.discovered && (!requestedUser || requestedUser === candidate.username || requestedUser === credentialUser(candidate)));
  if (!credential) return { world, lines: [line(`ssh: ${simulatedAddress(host)}: Permission denied`, 'danger')] };

  const user = credentialUser(credential);
  const ordinal = world.nextSessionSequence;
  if (!Number.isSafeInteger(ordinal) || ordinal < 1 || ordinal >= Number.MAX_SAFE_INTEGER) {
    return { world, lines: [line('ssh: session sequence exhausted', 'danger')] };
  }
  const id = `ssh-${host.id}-${ordinal}`;
  const session = {
    id,
    hostId: host.id,
    username: user,
    cwd: '/root',
    privilege: user === 'root' ? 'root' as const : 'user' as const,
    connectedAt: now,
  };
  return {
    world: { ...world, sessions: { ...world.sessions, [id]: session }, sessionOrder: [...world.sessionOrder, id], activeSessionId: id, nextSessionSequence: ordinal + 1, pendingChoice: null },
    lines: [line(`connected to ${host.hostname} (${simulatedAddress(host)}) as ${user}`, 'success')],
  };
};

const ssh: CommandHandler = {
  name: 'ssh', aliases: ['connect'], usage: 'ssh [user@]host', summary: 'Open a simulated SSH session.',
  execute: (args, context) => {
    const supplied = args[0];
    if (!supplied) return { world: context.world, lines: [line('ssh: missing host operand', 'danger')] };
    const { username, target } = parseRemote(supplied);
    const matches = matchingSimHosts(context.world, target);
    if (!matches.length) return { world: context.world, lines: [line(`ssh: ${target}: host unreachable`, 'danger')] };
    if (matches.length > 1) {
      return {
        world: { ...context.world, pendingChoice: { kind: 'host', options: matches.map((host) => host.id), ...(username ? { username } : {}) } },
        lines: [line(`ssh: ${target}: ambiguous simulated host; select a candidate`, 'warning'), ...matches.map((host, index) => line(`${index + 1}) ${host.hostname} ${simulatedAddress(host)}`))],
      };
    }
    return connectToHost(context.world, matches[0], username, context.now);
  },
};

const select: CommandHandler = {
  name: 'select', aliases: [], usage: 'select <number>', summary: 'Complete a deferred simulated host choice.',
  execute: (args, context) => {
    const pending = context.world.pendingChoice;
    const index = Number(args[0]);
    if (!pending || pending.kind !== 'host') return { world: context.world, lines: [line('select: no pending host choice', 'warning')] };
    if (!Number.isInteger(index) || index < 1 || index > pending.options.length) return { world: context.world, lines: [line('select: invalid host choice', 'danger')] };
    const host = findSimHost(context.world, pending.options[index - 1]);
    if (!host) return { world: { ...context.world, pendingChoice: null }, lines: [line('select: host unavailable', 'danger')] };
    return connectToHost({ ...context.world, pendingChoice: null }, host, pending.username, context.now);
  },
};

const sessions: CommandHandler = {
  name: 'sessions', aliases: [], usage: 'sessions', summary: 'List simulated sessions.',
  execute: (_args, context) => ({
    world: context.world,
    lines: context.world.sessionOrder.map((id) => {
      const session = context.world.sessions[id];
      return line(`${id === context.world.activeSessionId ? '*' : ' '} ${id} ${session.hostId} ${session.username} ${session.cwd}`);
    }),
  }),
};

const disconnect: CommandHandler = {
  name: 'disconnect', aliases: ['exit'], usage: 'disconnect', summary: 'Close the active simulated SSH session.',
  execute: (_args, context) => {
    const activeId = context.world.activeSessionId;
    if (activeId === 'local') return { world: context.world, lines: [line('disconnect: local session retained', 'warning')] };
    const sessions = { ...context.world.sessions };
    delete sessions[activeId];
    const sessionOrder = context.world.sessionOrder.filter((id) => id !== activeId);
    return { world: { ...context.world, sessions, sessionOrder, activeSessionId: sessionOrder.at(-1) || 'local' }, lines: [line(`disconnected ${activeId}`, 'success')] };
  },
};

const fingerprint: CommandHandler = {
  name: 'fingerprint', aliases: [], usage: 'fingerprint [host]', summary: 'Show a discovered simulated host fingerprint.',
  execute: (args, context) => {
    const target = args[0];
    const host = target ? findSimHost(context.world, target) : getActiveHost(context.world);
    if (!host || !host.discovered) return { world: context.world, lines: [line(`fingerprint: ${target || ''}: host unreachable`, 'danger')] };
    return { world: context.world, lines: [line(`${host.hostname} ${simulatedAddress(host)} SHA256:sim-${host.id}-ed25519`, 'info')] };
  },
};

const keys: CommandHandler = {
  name: 'keys', aliases: [], usage: 'keys', summary: 'List discovered simulated credentials.',
  execute: (_args, context) => {
    const activeHost = getActiveHost(context.world);
    const activeSession = getActiveSession(context.world);
    const archiveKey = activeHost.id === 'node14'
      && activeSession.privilege === 'root'
      && accessPath(context.world, activeSession.id, '/root/.ssh/archive.key', ['read']).status === 'ok';
    const nextWorld = archiveKey && !context.world.credentials['archive-root'].discovered ? updateCredential(context.world, 'archive-root') : context.world;
    const discovered = Object.values(nextWorld.credentials).filter((credential) => credential.discovered);
    return { world: nextWorld, lines: discovered.length ? discovered.map((credential) => line(`${credential.id} ${credentialUser(credential)}@${credential.hostId}`)) : [line('keys: no discovered simulated keys', 'muted')] };
  },
};

const addRoute = (world: SimulationWorld, supplied: string | undefined, command: 'tunnel' | 'proxy'): CommandResult => {
  const route = supplied || '10.0.16.0/24';
  if (!/^10\.0\.\d+\.0\/24$/.test(route)) return { world, lines: [line(`${command}: route must be a simulated /24`, 'danger')] };
  const routes = world.routes.includes(route) ? world.routes : [...world.routes, route];
  return { world: { ...world, routes }, lines: [line(`${command}: simulated route ${route} active`, 'success')] };
};

const tunnel: CommandHandler = { name: 'tunnel', aliases: [], usage: 'tunnel [subnet]', summary: 'Add a simulated pivot route.', execute: (args, context) => addRoute(context.world, args[0], 'tunnel') };
const proxy: CommandHandler = { name: 'proxy', aliases: [], usage: 'proxy [subnet]', summary: 'Add a simulated proxy route.', execute: (args, context) => addRoute(context.world, args[0], 'proxy') };

type VirtualLocation = {
  host: SimHost;
  path: string;
  sessionId?: string;
  exportDestination: boolean;
  directoryHint: boolean;
};

const sessionForHost = (world: SimulationWorld, hostId: string): string | undefined => {
  const active = world.sessions[world.activeSessionId];
  if (active?.hostId === hostId) return active.id;
  return [...world.sessionOrder].reverse().find((sessionId) => world.sessions[sessionId]?.hostId === hostId);
};

const parseLocation = (world: SimulationWorld, supplied: string): VirtualLocation | undefined => {
  const separator = supplied.indexOf(':');
  if (separator < 0) {
    const session = getActiveSession(world);
    return {
      host: getActiveHost(world),
      path: resolvePath(session.cwd, supplied),
      sessionId: session.id,
      exportDestination: false,
      directoryHint: supplied.endsWith('/'),
    };
  }
  const rawHost = supplied.slice(0, separator);
  const suppliedPath = supplied.slice(separator + 1);
  if (rawHost === 'localhost') {
    const session = getActiveSession(world);
    const path = resolvePath(session.cwd, suppliedPath);
    return {
      host: getActiveHost(world),
      path,
      sessionId: session.id,
      exportDestination: path === '/exports' || path.startsWith('/exports/'),
      directoryHint: suppliedPath.endsWith('/'),
    };
  }
  const { target } = parseRemote(rawHost);
  const host = findSimHost(world, target);
  return host ? {
    host,
    path: resolvePath('/', suppliedPath),
    sessionId: sessionForHost(world, host.id),
    exportDestination: false,
    directoryHint: suppliedPath.endsWith('/'),
  } : undefined;
};

const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const parentOf = (path: string) => path === '/' ? '/' : path.slice(0, path.lastIndexOf('/')) || '/';

const scp: CommandHandler = {
  name: 'scp', aliases: [], usage: 'scp <source> <destination>', summary: 'Copy between virtual filesystems.',
  execute: (args, context) => {
    const [sourceArgument, destinationArgument] = args;
    if (!sourceArgument || !destinationArgument) return { world: context.world, lines: [line('scp: missing file operand', 'danger')] };
    const source = parseLocation(context.world, sourceArgument);
    const destination = parseLocation(context.world, destinationArgument);
    if (!source || !destination) return { world: context.world, lines: [line('scp: host unreachable', 'danger')] };
    if (!source.sessionId) {
      return { world: context.world, lines: [line(`scp: ${source.host.hostname}: Permission denied`, 'danger')] };
    }
    if (!destination.sessionId) {
      return { world: context.world, lines: [line(`scp: ${destination.host.hostname}: Permission denied`, 'danger')] };
    }

    const sourceAccess = accessPath(context.world, source.sessionId, source.path, ['read']);
    if (sourceAccess.status === 'missing' || sourceAccess.entry?.kind !== 'file') {
      return { world: context.world, lines: [line(`scp: ${source.path}: No such file or directory`, 'danger')] };
    }
    if (sourceAccess.status !== 'ok') {
      return { world: context.world, lines: [line(`scp: ${source.path}: Permission denied`, 'danger')] };
    }
    const entry = sourceAccess.entry;

    const destinationEntry = destination.host.filesystem[destination.path];
    const destinationIsDirectory = destinationEntry?.kind === 'directory' || destination.directoryHint;
    const destinationPath = destinationIsDirectory
      ? resolvePath(destination.path, baseName(source.path))
      : destination.path;
    const destinationParent = parentOf(destinationPath);
    const parentAccess = accessPath(context.world, destination.sessionId, destinationParent, ['write', 'execute']);
    if (parentAccess.status === 'missing') {
      return { world: context.world, lines: [line(`scp: ${destinationParent}: No such file or directory`, 'danger')] };
    }
    if (parentAccess.status !== 'ok') {
      return { world: context.world, lines: [line(`scp: ${destinationParent}: Permission denied`, 'danger')] };
    }
    const existingDestination = destination.host.filesystem[destinationPath];
    const destinationSession = context.world.sessions[destination.sessionId];
    if (existingDestination && (!canWrite(existingDestination, destinationSession)
      || accessPath(context.world, destination.sessionId, destinationPath).status !== 'ok')) {
      return { world: context.world, lines: [line(`scp: ${destinationPath}: Permission denied`, 'danger')] };
    }

    if (destination.exportDestination) {
      const activeSession = context.world.sessions[context.world.activeSessionId];
      const exportsObjective = source.host.id === 'archive90'
        && source.path === '/srv/archive/objective.enc'
        && source.sessionId === activeSession?.id
        && activeSession.hostId === 'archive90';
      const evidence = exportsObjective && !context.world.evidence.includes('objective-exported')
        ? [...context.world.evidence, 'objective-exported']
        : context.world.evidence;
      return { world: { ...context.world, evidence }, lines: [line(`scp: simulated export recorded for ${baseName(source.path)}`, 'success')] };
    }
    const copied: VirtualEntry = { ...entry, path: destinationPath };
    const nextHost = { ...destination.host, filesystem: { ...destination.host.filesystem, [destinationPath]: copied } };
    return { world: { ...context.world, hosts: { ...context.world.hosts, [destination.host.id]: nextHost } }, lines: [line(`scp: copied ${source.path} to ${destination.host.hostname}:${destinationPath}`, 'success')] };
  },
};

export const sshCommands: CommandHandler[] = [ssh, select, sessions, disconnect, fingerprint, keys, tunnel, proxy, scp];
