import type { CommandHandler, CommandResult, SimulationWorld, VirtualEntry } from '../types';
import { accessPath, canWrite, readEntry, resolvePath } from '../world/filesystem';
import { getActiveHost, getActiveSession } from '../world/worldQueries';

const line = (text: string, tone: CommandResult['lines'][number]['tone'] = 'normal') => ({ text, tone });
const error = (command: string, path: string, message: string) => line(`${command}: ${path}: ${message}`, 'danger');

const entryAt = (world: SimulationWorld, path: string) => {
  const session = getActiveSession(world);
  return { path: resolvePath(session.cwd, path), entry: readEntry(world, session.id, path) };
};

const readableFile = (command: string, world: SimulationWorld, suppliedPath: string) => {
  const { path, entry } = entryAt(world, suppliedPath);
  const session = getActiveSession(world);
  if (!entry) return { path, failure: error(command, path, 'No such file or directory') };
  if (entry.kind !== 'file') return { path, failure: error(command, path, 'Not a directory') };
  if (accessPath(world, session.id, path, ['read']).status !== 'ok') {
    return { path, failure: error(command, path, 'Permission denied') };
  }
  return { path, entry };
};

const cat: CommandHandler = {
  name: 'cat', aliases: [], usage: 'cat <file...>', summary: 'Read virtual files.',
  execute: (args, context) => {
    if (!args.length) return { world: context.world, lines: [line('cat: missing operand', 'danger')] };
    return { world: context.world, lines: args.flatMap((path) => {
      const result = readableFile('cat', context.world, path);
      return result.failure ? [result.failure] : [line(result.entry?.content || '')];
    }) };
  },
};

const tail: CommandHandler = {
  name: 'tail', aliases: [], usage: 'tail [-n lines] <file>', summary: 'Read final virtual-file lines.',
  execute: (args, context) => {
    const hasCount = args[0] === '-n';
    const count = hasCount ? Number(args[1]) : 10;
    const suppliedPath = args[hasCount ? 2 : 0];
    if (!suppliedPath || !Number.isInteger(count) || count < 0) return { world: context.world, lines: [line('tail: invalid arguments', 'danger')] };
    const result = readableFile('tail', context.world, suppliedPath);
    return { world: context.world, lines: result.failure ? [result.failure] : [line((result.entry?.content || '').split('\n').filter(Boolean).slice(-count).join('\n'))] };
  },
};

const grep: CommandHandler = {
  name: 'grep', aliases: [], usage: 'grep <pattern> <file...>', summary: 'Search virtual files.',
  execute: (args, context) => {
    const [pattern, ...paths] = args;
    if (!pattern || !paths.length) return { world: context.world, lines: [line('grep: missing operand', 'danger')] };
    const lines: CommandResult['lines'] = [];
    let foundCredential = false;
    for (const suppliedPath of paths) {
      const result = readableFile('grep', context.world, suppliedPath);
      if (result.failure) {
        lines.push(result.failure);
        continue;
      }
      const matches = (result.entry?.content || '').split('\n').filter((entry) => entry.includes(pattern));
      lines.push(...matches.map((match) => line(match)));
      foundCredential ||= result.path === '/var/log/sek/bootstrap.log' && matches.includes('credential_ref=ops-alpha');
    }
    if (!foundCredential) return { world: context.world, lines };
    return {
      world: {
        ...context.world,
        credentials: { ...context.world.credentials, 'ops-alpha': { ...context.world.credentials['ops-alpha'], discovered: true } },
        evidence: context.world.evidence.includes('credential-ops-alpha') ? context.world.evidence : [...context.world.evidence, 'credential-ops-alpha'],
      },
      lines,
    };
  },
};

const globMatches = (name: string, pattern: string) => {
  const expression = new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
  return expression.test(name);
};

const find: CommandHandler = {
  name: 'find', aliases: [], usage: 'find [directory] [-name pattern]', summary: 'Search virtual directory entries.',
  execute: (args, context) => {
    const baseArgument = args[0] === '-name' || !args[0] ? '.' : args[0];
    const patternIndex = args.indexOf('-name');
    const pattern = patternIndex >= 0 ? args[patternIndex + 1] : undefined;
    const { path, entry } = entryAt(context.world, baseArgument);
    if (!entry) return { world: context.world, lines: [error('find', path, 'No such file or directory')] };
    if (entry && entry.kind !== 'directory') return { world: context.world, lines: [error('find', path, 'Not a directory')] };
    const session = getActiveSession(context.world);
    if (accessPath(context.world, session.id, path, ['read', 'execute']).status !== 'ok') {
      return { world: context.world, lines: [error('find', path, 'Permission denied')] };
    }
    const prefix = path === '/' ? '/' : `${path}/`;
    const results = Object.values(getActiveHost(context.world).filesystem).filter((candidate) => candidate.path.startsWith(prefix)
      && accessPath(context.world, session.id, candidate.path).status === 'ok'
      && (!pattern || globMatches(candidate.path.split('/').at(-1) || '', pattern)));
    return { world: context.world, lines: results.sort((a, b) => a.path.localeCompare(b.path)).map((candidate) => line(candidate.path)) };
  },
};

const parentOf = (path: string) => path === '/' ? '/' : path.slice(0, path.lastIndexOf('/')) || '/';
const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

const writableParent = (world: SimulationWorld, command: string, path: string) => {
  const parentPath = parentOf(path);
  const { entry } = entryAt(world, parentPath);
  const session = getActiveSession(world);
  if (!entry) return error(command, parentPath, 'No such file or directory');
  if (entry.kind !== 'directory') return error(command, parentPath, 'Not a directory');
  if (accessPath(world, session.id, parentPath, ['write', 'execute']).status !== 'ok') {
    return error(command, parentPath, 'Permission denied');
  }
  return undefined;
};

const updateFilesystem = (world: SimulationWorld, entries: Record<string, VirtualEntry>): SimulationWorld => {
  const host = getActiveHost(world);
  return { ...world, hosts: { ...world.hosts, [host.id]: { ...host, filesystem: entries } } };
};

const copyOrMove = (command: 'cp' | 'mv', args: string[], context: { world: SimulationWorld }) => {
  const [sourceArgument, destinationArgument] = args;
  if (!sourceArgument || !destinationArgument) return { world: context.world, lines: [line(`${command}: missing file operand`, 'danger')] };
  const sourceResult = readableFile(command, context.world, sourceArgument);
  if (sourceResult.failure) return { world: context.world, lines: [sourceResult.failure] };
  const source = sourceResult.entry as VirtualEntry;
  const session = getActiveSession(context.world);
  if (!canWrite(source, session) && command === 'mv') return { world: context.world, lines: [error(command, sourceResult.path, 'Permission denied')] };
  const suppliedDestination = entryAt(context.world, destinationArgument);
  const destinationPath = suppliedDestination.entry?.kind === 'directory' ? resolvePath(suppliedDestination.path, baseName(sourceResult.path)) : suppliedDestination.path;
  if (command === 'mv' && destinationPath === sourceResult.path) return { world: context.world, lines: [] };
  const parentFailure = writableParent(context.world, command, destinationPath);
  if (parentFailure) return { world: context.world, lines: [parentFailure] };
  if (suppliedDestination.entry && !canWrite(suppliedDestination.entry, session)) return { world: context.world, lines: [error(command, suppliedDestination.path, 'Permission denied')] };
  const files = { ...getActiveHost(context.world).filesystem, [destinationPath]: { ...source, path: destinationPath } };
  if (command === 'mv') delete files[sourceResult.path];
  return { world: updateFilesystem(context.world, files), lines: [] };
};

const cp: CommandHandler = { name: 'cp', aliases: [], usage: 'cp <source> <destination>', summary: 'Copy virtual files.', execute: (args, context) => copyOrMove('cp', args, context) };
const mv: CommandHandler = { name: 'mv', aliases: [], usage: 'mv <source> <destination>', summary: 'Move virtual files.', execute: (args, context) => copyOrMove('mv', args, context) };

const chmod: CommandHandler = {
  name: 'chmod', aliases: [], usage: 'chmod <mode> <path>', summary: 'Change a virtual entry mode.',
  execute: (args, context) => {
    const [mode, suppliedPath] = args;
    if (!mode || !/^[0-7]{3}$/.test(mode) || !suppliedPath) return { world: context.world, lines: [line('chmod: invalid mode or missing operand', 'danger')] };
    const { path, entry } = entryAt(context.world, suppliedPath);
    const session = getActiveSession(context.world);
    if (!entry) return { world: context.world, lines: [error('chmod', path, 'No such file or directory')] };
    if (accessPath(context.world, session.id, path).status !== 'ok') {
      return { world: context.world, lines: [error('chmod', path, 'Permission denied')] };
    }
    if (session.privilege !== 'root' && session.username !== entry.owner) return { world: context.world, lines: [error('chmod', path, 'Permission denied')] };
    const symbols = mode.split('').map((digit) => {
      const value = Number(digit);
      return `${value & 4 ? 'r' : '-'}${value & 2 ? 'w' : '-'}${value & 1 ? 'x' : '-'}`;
    }).join('');
    const files = { ...getActiveHost(context.world).filesystem, [path]: { ...entry, mode: `${entry.kind === 'directory' ? 'd' : '-'}${symbols}` } };
    return { world: updateFilesystem(context.world, files), lines: [] };
  },
};

export const fileCommands: CommandHandler[] = [cat, tail, grep, find, cp, mv, chmod];
