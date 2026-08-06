import type { CommandHandler, CommandResult, SimulationWorld, VirtualEntry } from '../types';
import { canExecute, canRead, listDirectory, readEntry, resolvePath } from '../world/filesystem';
import { getActiveHost, getActiveSession } from '../world/worldQueries';

const line = (text: string, tone: CommandResult['lines'][number]['tone'] = 'normal') => ({ text, tone });
const error = (command: string, path: string, message: string) => line(`${command}: ${path}: ${message}`, 'danger');

const withSession = (world: SimulationWorld, sessionId: string, changes: Partial<SimulationWorld['sessions'][string]>): SimulationWorld => ({
  ...world,
  sessions: { ...world.sessions, [sessionId]: { ...world.sessions[sessionId], ...changes } },
});

const directoryFor = (world: SimulationWorld, path: string): VirtualEntry | undefined => {
  if (path === '/') return { path: '/', kind: 'directory', owner: 'root', mode: 'drwxr-xr-x' };
  const session = getActiveSession(world);
  return readEntry(world, session.id, path);
};

const help: CommandHandler = {
  name: 'help', aliases: ['?'], usage: 'help [command]', summary: 'Show command help.',
  execute: (args, context) => {
    const usage: Record<string, string> = {
      help: 'help [command]', clear: 'clear', history: 'history', whoami: 'whoami', id: 'id', groups: 'groups',
      pwd: 'pwd', cd: 'cd [directory]', ls: 'ls [directory]', env: 'env', ps: 'ps', top: 'top', jobs: 'jobs', kill: 'kill <pid>',
      cat: 'cat <file...>', tail: 'tail [-n lines] <file>', grep: 'grep <pattern> <file...>', find: 'find [directory] [-name pattern]',
      cp: 'cp <source> <destination>', mv: 'mv <source> <destination>', chmod: 'chmod <mode> <path>',
    };
    if (args[0]) return { world: context.world, lines: usage[args[0]] ? [line(usage[args[0]])] : [line(`help: ${args[0]}: No such command`, 'warning')] };
    return { world: context.world, lines: [line('shell: help clear history whoami id groups pwd cd ls env ps top jobs kill'), line('files: cat tail grep find cp mv chmod')] };
  },
};

const clear: CommandHandler = {
  name: 'clear', aliases: [], usage: 'clear', summary: 'Clear the terminal transcript.',
  execute: (_args, context) => ({ world: { ...context.world, transcript: [] }, lines: [] }),
};

const history: CommandHandler = {
  name: 'history', aliases: [], usage: 'history', summary: 'Show submitted command history.',
  execute: (_args, context) => ({ world: context.world, lines: context.world.history.map((entry, index) => line(`${index + 1}  ${entry}`, 'muted')) }),
};

const whoami: CommandHandler = {
  name: 'whoami', aliases: [], usage: 'whoami', summary: 'Show the simulated user.',
  execute: (_args, context) => ({ world: context.world, lines: [line(getActiveSession(context.world).username)] }),
};

const id: CommandHandler = {
  name: 'id', aliases: [], usage: 'id', summary: 'Show simulated identity.',
  execute: (_args, context) => {
    const session = getActiveSession(context.world);
    const uid = session.privilege === 'root' ? 0 : 1000;
    return { world: context.world, lines: [line(`uid=${uid}(${session.username}) gid=${uid}(${session.username}) groups=${uid}(${session.username})`)] };
  },
};

const groups: CommandHandler = {
  name: 'groups', aliases: [], usage: 'groups', summary: 'Show simulated groups.',
  execute: (_args, context) => ({ world: context.world, lines: [line(getActiveSession(context.world).username)] }),
};

const pwd: CommandHandler = {
  name: 'pwd', aliases: [], usage: 'pwd', summary: 'Print the simulated working directory.',
  execute: (_args, context) => ({ world: context.world, lines: [line(getActiveSession(context.world).cwd)] }),
};

const cd: CommandHandler = {
  name: 'cd', aliases: [], usage: 'cd [directory]', summary: 'Change simulated working directory.',
  execute: (args, context) => {
    const session = getActiveSession(context.world);
    const path = resolvePath(session.cwd, args[0] || '/root');
    const entry = directoryFor(context.world, path);
    if (!entry) return { world: context.world, lines: [error('cd', path, 'No such file or directory')] };
    if (entry.kind !== 'directory') return { world: context.world, lines: [error('cd', path, 'Not a directory')] };
    if (!canExecute(entry, session)) return { world: context.world, lines: [error('cd', path, 'Permission denied')] };
    return { world: withSession(context.world, session.id, { cwd: path }), lines: [] };
  },
};

const ls: CommandHandler = {
  name: 'ls', aliases: [], usage: 'ls [directory]', summary: 'List a virtual directory.',
  execute: (args, context) => {
    const session = getActiveSession(context.world);
    const path = resolvePath(session.cwd, args[0] || '.');
    const entry = directoryFor(context.world, path);
    if (!entry) return { world: context.world, lines: [error('ls', path, 'No such file or directory')] };
    if (entry.kind !== 'directory') return { world: context.world, lines: [error('ls', path, 'Not a directory')] };
    if (!canRead(entry, session) || !canExecute(entry, session)) return { world: context.world, lines: [error('ls', path, 'Permission denied')] };
    return { world: context.world, lines: listDirectory(context.world, session.id, path).map((item) => line(item.path.split('/').at(-1) || '/')) };
  },
};

const env: CommandHandler = {
  name: 'env', aliases: [], usage: 'env', summary: 'Show fixed simulation environment.',
  execute: (_args, context) => {
    const session = getActiveSession(context.world);
    const host = getActiveHost(context.world);
    return { world: context.world, lines: ['HOME=/root', `HOSTNAME=${host.hostname}`, 'PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', 'SEK_SIMULATION=1', `USER=${session.username}`].map((item) => line(item)) };
  },
};

const processLines = (world: SimulationWorld) => {
  const host = getActiveHost(world);
  return [line('PID STATE USER COMMAND', 'muted'), ...host.processes.map((process) => line(`${process.pid} ${process.state} ${process.user} ${process.name}`))];
};

const ps: CommandHandler = { name: 'ps', aliases: [], usage: 'ps', summary: 'List simulated processes.', execute: (_args, context) => ({ world: context.world, lines: processLines(context.world) }) };
const top: CommandHandler = { name: 'top', aliases: [], usage: 'top', summary: 'Show simulated process activity.', execute: (_args, context) => ({ world: context.world, lines: [line('top - simulated host', 'muted'), ...processLines(context.world)] }) };
const jobs: CommandHandler = { name: 'jobs', aliases: [], usage: 'jobs', summary: 'List simulated jobs.', execute: (_args, context) => ({ world: context.world, lines: getActiveHost(context.world).processes.map((process) => line(`[${process.pid}] ${process.state} ${process.name}`)) }) };

const kill: CommandHandler = {
  name: 'kill', aliases: [], usage: 'kill <pid>', summary: 'Stop a simulated process.',
  execute: (args, context) => {
    const pid = Number(args[0]);
    const host = getActiveHost(context.world);
    const process = host.processes.find((candidate) => candidate.pid === pid);
    const session = getActiveSession(context.world);
    if (!Number.isInteger(pid) || !process) return { world: context.world, lines: [line(`kill: (${args[0] || ''}) - No such process`, 'danger')] };
    if (session.privilege !== 'root' && process.user !== session.username) return { world: context.world, lines: [line(`kill: (${pid}) - Permission denied`, 'danger')] };
    const nextHost = { ...host, processes: host.processes.map((candidate) => candidate.pid === pid ? { ...candidate, state: 'stopped' as const } : candidate) };
    return { world: { ...context.world, hosts: { ...context.world.hosts, [host.id]: nextHost } }, lines: [] };
  },
};

export const shellCommands: CommandHandler[] = [help, clear, history, whoami, id, groups, pwd, cd, ls, env, ps, top, jobs, kill];
