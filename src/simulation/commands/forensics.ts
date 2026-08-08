import type { CommandHandler, CommandResult, SimulationWorld, VirtualEntry } from '../types';
import { accessPath, readEntry, resolvePath } from '../world/filesystem';
import { getActiveHost, getActiveSession } from '../world/worldQueries';

const line = (text: string, tone: CommandResult['lines'][number]['tone'] = 'normal') => ({ text, tone });
const usage = (command: string, syntax: string) => line(`${command}: usage: ${syntax}`, 'warning');

const virtualFile = (command: string, world: SimulationWorld, suppliedPath: string | undefined):
  | { path: string; entry: VirtualEntry }
  | { failure: CommandResult['lines'][number] } => {
  const session = getActiveSession(world);
  const path = resolvePath(session.cwd, suppliedPath || '');
  const entry = suppliedPath && readEntry(world, session.id, suppliedPath);
  if (!suppliedPath) return { failure: line(`${command}: missing file operand`, 'danger') };
  if (!entry) return { failure: line(`${command}: ${path}: No such file or directory`, 'danger') };
  if (entry.kind !== 'file') return { failure: line(`${command}: ${path}: Not a file`, 'danger') };
  if (accessPath(world, session.id, path, ['read']).status !== 'ok') {
    return { failure: line(`${command}: ${path}: Permission denied`, 'danger') };
  }
  return { path, entry };
};

const addEvidence = (world: SimulationWorld, evidence: string): SimulationWorld => ({
  ...world,
  evidence: world.evidence.includes(evidence) ? world.evidence : [...world.evidence, evidence],
});

// This deliberately hashes only a string already held in the virtual filesystem.
const deterministicHash = (content: string): string => {
  const states = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f, 0x165667b1, 0xd3a2646c, 0xfd7046c5];
  for (let index = 0; index < content.length; index += 1) {
    for (let stateIndex = 0; stateIndex < states.length; stateIndex += 1) {
      states[stateIndex] = Math.imul(states[stateIndex] ^ (content.charCodeAt(index) + stateIndex * 17), 0x01000193) >>> 0;
    }
  }
  return states.map((state) => state.toString(16).padStart(8, '0')).join('');
};

const activeSekAgent = (world: SimulationWorld): boolean => getActiveHost(world).id === 'node14';
const serviceMissing = (command: string, supplied: string | undefined) => line(`${command}: ${supplied || ''}: No such simulated service`, 'danger');

const journalctl: CommandHandler = {
  name: 'journalctl', aliases: [], usage: 'journalctl [-u service]', summary: 'Read deterministic simulated journal entries.',
  execute: (args, context) => {
    const host = getActiveHost(context.world);
    if (!args.length) {
      return activeSekAgent(context.world)
        ? { world: context.world, lines: [line(`SIMULATED JOURNAL host=${host.hostname}`, 'muted'), line('sek-agent[214]: policy loaded'), line('sek-agent[214]: archive manifest watcher online')] }
        : { world: context.world, lines: [line(`SIMULATED JOURNAL host=${host.hostname}`, 'muted'), line(`${host.hostname}: virtual local journal has no service alerts`)] };
    }
    if (args.length !== 2 || args[0] !== '-u') return { world: context.world, lines: [usage('journalctl', 'journalctl [-u service]')] };
    if (!activeSekAgent(context.world) || args[1] !== 'sek-agent') return { world: context.world, lines: [serviceMissing('journalctl', args[1])] };
    return { world: context.world, lines: [line(`SIMULATED JOURNAL host=${host.hostname}`, 'muted'), line('sek-agent[214]: policy loaded'), line('sek-agent[214]: archive manifest watcher online')] };
  },
};

const logs: CommandHandler = {
  name: 'logs', aliases: [], usage: 'logs [service]', summary: 'Show literal simulated service logs.',
  execute: (args, context) => {
    if (args.length > 1) return { world: context.world, lines: [usage('logs', 'logs [service]')] };
    if (!args.length) {
      return activeSekAgent(context.world)
        ? { world: context.world, lines: [line('sek-agent: simulated log stream'), line('sek-agent: manifest policy accepted')] }
        : { world: context.world, lines: [line(`${getActiveHost(context.world).hostname}: no simulated service logs`, 'muted')] };
    }
    if (!activeSekAgent(context.world) || args[0] !== 'sek-agent') return { world: context.world, lines: [serviceMissing('logs', args[0])] };
    return { world: context.world, lines: [line('sek-agent: simulated log stream'), line('sek-agent: manifest policy accepted')] };
  },
};

const dmesg: CommandHandler = {
  name: 'dmesg', aliases: [], usage: 'dmesg', summary: 'Show deterministic simulated kernel messages.',
  execute: (_args, context) => ({ world: context.world, lines: [line('SIMULATED DMESG', 'muted'), line('[0.000000] SEK virtual kernel booted'), line('[1.140000] sek-agent audit channel ready')] }),
};

const audit: CommandHandler = {
  name: 'audit', aliases: [], usage: 'audit <service>', summary: 'Audit a literal simulated service.',
  execute: (args, context) => {
    if (args.length !== 1) return { world: context.world, lines: [usage('audit', 'audit <service>')] };
    if (!activeSekAgent(context.world) || args[0] !== 'sek-agent') return { world: context.world, lines: [serviceMissing('audit', args[0])] };
    return { world: addEvidence(context.world, 'audit-sek-agent'), lines: [line('audit: sek-agent simulated boundary weakness recorded', 'success')] };
  },
};

const hash: CommandHandler = {
  name: 'hash', aliases: [], usage: 'hash <file>', summary: 'Hash virtual-file content deterministically.',
  execute: (args, context) => {
    if (args.length !== 1) return { world: context.world, lines: [usage('hash', 'hash <file>')] };
    const result = virtualFile('hash', context.world, args[0]);
    if ('failure' in result) return { world: context.world, lines: [result.failure] };
    const world = activeSekAgent(context.world) && result.path === '/srv/archive/manifest.db' && result.entry.content === 'archive manifest\n'
      ? addEvidence(context.world, 'manifest-hash')
      : context.world;
    return { world, lines: [line(`SHA256 ${deterministicHash(result.entry.content || '')} ${result.path}`)] };
  },
};

const strings: CommandHandler = {
  name: 'strings', aliases: [], usage: 'strings <file>', summary: 'Read printable strings from a virtual file.',
  execute: (args, context) => {
    if (args.length !== 1) return { world: context.world, lines: [usage('strings', 'strings <file>')] };
    const result = virtualFile('strings', context.world, args[0]);
    if ('failure' in result) return { world: context.world, lines: [result.failure] };
    const strings = (result.entry.content || '').match(/[ -~]{4,}/g) || [];
    return { world: context.world, lines: strings.map((entry) => line(entry)) };
  },
};

const events: CommandHandler = {
  name: 'events', aliases: [], usage: 'events', summary: 'List literal simulated security events.',
  execute: (_args, context) => ({ world: context.world, lines: [line('SIMULATED EVENTS', 'muted'), line('01 boot gateway policy loaded'), line('02 node14 sek-agent scheduled')] }),
};

const trace: CommandHandler = {
  name: 'trace', aliases: [], usage: 'trace <service>', summary: 'Trace a literal simulated service.',
  execute: (args, context) => {
    if (args.length !== 1) return { world: context.world, lines: [usage('trace', 'trace <service>')] };
    if (!activeSekAgent(context.world) || args[0] !== 'sek-agent') return { world: context.world, lines: [serviceMissing('trace', args[0])] };
    return { world: context.world, lines: [line('trace: sek-agent simulated syscall snapshot'), line('sek-agent -> /srv/archive/manifest.db')] };
  },
};

const timeline: CommandHandler = {
  name: 'timeline', aliases: [], usage: 'timeline', summary: 'Show a deterministic simulated event timeline.',
  execute: (_args, context) => ({ world: context.world, lines: [line('SIMULATED TIMELINE', 'muted'), line('00:00 bootstrap complete'), line('00:01 archive watcher online')] }),
};

const watch: CommandHandler = {
  name: 'watch', aliases: [], usage: 'watch <command>', summary: 'Emit one bounded simulated command snapshot.',
  execute: (args, context) => {
    if (!args.length) return { world: context.world, lines: [line('watch: missing command', 'danger')] };
    return { world: context.world, lines: [line('watch: simulated snapshot 1/1', 'muted'), line(`$ ${args.join(' ')}`), line('bounded observation complete', 'info')] };
  },
};

const diff: CommandHandler = {
  name: 'diff', aliases: [], usage: 'diff <file> <file>', summary: 'Compare two virtual files.',
  execute: (args, context) => {
    if (args.length !== 2) return { world: context.world, lines: [usage('diff', 'diff <file> <file>')] };
    const left = virtualFile('diff', context.world, args[0]);
    const right = virtualFile('diff', context.world, args[1]);
    if ('failure' in left) return { world: context.world, lines: [left.failure] };
    if ('failure' in right) return { world: context.world, lines: [right.failure] };
    if (left.entry.content === right.entry.content) return { world: context.world, lines: [line('diff: no differences', 'success')] };
    return { world: context.world, lines: [line(`--- ${left.path}`), line(`+++ ${right.path}`), line('@@ simulated virtual content differs @@', 'warning')] };
  },
};

export const forensicsCommands: CommandHandler[] = [journalctl, logs, dmesg, audit, hash, strings, events, trace, timeline, watch, diff];
