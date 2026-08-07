import type { CommandHandler, CommandResult, SimulationWorld } from '../types';
import { getActiveHost, getActiveSession } from '../world/worldQueries';

const line = (text: string, tone: CommandResult['lines'][number]['tone'] = 'normal') => ({ text, tone });
const usage = (command: string, syntax: string) => line(`${command}: usage: ${syntax}`, 'warning');

const hasSekAgent = (world: SimulationWorld): boolean => getActiveHost(world).id === 'node14';
const serviceFailure = (command: string, supplied: string | undefined) => line(`${command}: ${supplied || ''}: unknown simulated service`, 'danger');

const asRoot = (world: SimulationWorld): SimulationWorld => {
  const session = getActiveSession(world);
  return {
    ...world,
    sessions: { ...world.sessions, [session.id]: { ...session, username: 'root', privilege: 'root', cwd: '/root' } },
  };
};

const services: CommandHandler = {
  name: 'services', aliases: [], usage: 'services', summary: 'List active literal simulated services.',
  execute: (args, context) => {
    if (args.length) return { world: context.world, lines: [usage('services', 'services')] };
    if (!hasSekAgent(context.world)) return { world: context.world, lines: [line('services: no simulated services on this host', 'muted')] };
    return { world: context.world, lines: [line('SERVICE STATUS', 'muted'), line('sek-agent active (running)')] };
  },
};

const systemctl: CommandHandler = {
  name: 'systemctl', aliases: [], usage: 'systemctl status <service>', summary: 'Inspect a literal simulated service.',
  execute: (args, context) => {
    const [action, service] = args;
    if (args.length !== 2) return { world: context.world, lines: [usage('systemctl', 'systemctl status <service>')] };
    if (action !== 'status' || !hasSekAgent(context.world) || service !== 'sek-agent') return { world: context.world, lines: [serviceFailure('systemctl', service)] };
    return { world: context.world, lines: [line('● sek-agent.service - SEK archive agent'), line('   Active: active (running) [simulated]'), line('   Main PID: 214 (sek-agent)')] };
  },
};

const sudo: CommandHandler = {
  name: 'sudo', aliases: [], usage: 'sudo -s', summary: 'Open a root simulated shell after evidence escalation.',
  execute: (args, context) => {
    if (args.length !== 1 || args[0] !== '-s') return { world: context.world, lines: [line('sudo: only sudo -s is available in this simulation', 'warning')] };
    if (!hasSekAgent(context.world) || !context.world.evidence.includes('root-sek-agent')) return { world: context.world, lines: [line('sudo: Permission denied (simulated node14 root evidence required)', 'danger')] };
    return { world: asRoot(context.world), lines: [line('simulated root shell activated', 'success')] };
  },
};

const su: CommandHandler = {
  name: 'su', aliases: [], usage: 'su root', summary: 'Switch to the simulated root account after escalation.',
  execute: (args, context) => {
    if (args.length !== 1 || args[0] !== 'root') return { world: context.world, lines: [line('su: only su root is available in this simulation', 'warning')] };
    if (!hasSekAgent(context.world) || !context.world.evidence.includes('root-sek-agent')) return { world: context.world, lines: [line('su: Permission denied (simulated node14 root evidence required)', 'danger')] };
    return { world: asRoot(context.world), lines: [line('simulated root shell activated', 'success')] };
  },
};

const exploit: CommandHandler = {
  name: 'exploit', aliases: [], usage: 'exploit <simulated-service>', summary: 'Apply an audited literal simulated service escalation.',
  execute: (args, context) => {
    const service = args[0];
    if (args.length !== 1 || service !== 'sek-agent' || !hasSekAgent(context.world)) return { world: context.world, lines: [serviceFailure('exploit', service)] };
    if (!context.world.evidence.includes('audit-sek-agent')) return { world: context.world, lines: [line('exploit: audit evidence required for sek-agent', 'danger')] };
    const world = context.world.evidence.includes('root-sek-agent')
      ? context.world
      : { ...context.world, evidence: [...context.world.evidence, 'root-sek-agent'] };
    return { world, lines: [line('exploit: simulated sek-agent root capability recorded', 'success')] };
  },
};

export const privilegeCommands: CommandHandler[] = [services, systemctl, sudo, su, exploit];
