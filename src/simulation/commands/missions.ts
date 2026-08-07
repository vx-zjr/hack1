import type { CommandHandler, CommandResult, MissionId, SimulationWorld } from '../types';
import { missionDefinitions } from '../missions/definitions';
import { createInitialWorld } from '../world/createInitialWorld';

const missionIds = Object.keys(missionDefinitions) as MissionId[];
const line = (text: string, tone: CommandResult['lines'][number]['tone'] = 'normal') => ({ text, tone });
const usage = (handlerUsage: string, world: SimulationWorld): CommandResult => ({
  world,
  lines: [line(`usage: ${handlerUsage}`, 'danger')],
});

const missions: CommandHandler = {
  name: 'missions', aliases: [], usage: 'missions', summary: 'List campaign missions.',
  execute: (args, context) => args.length
    ? usage('missions', context.world)
    : {
      world: context.world,
      lines: missionIds.map((missionId) => {
        const definition = missionDefinitions[missionId];
        return line(`${missionId} [${context.world.missions[missionId].status}] ${definition.title}`);
      }),
    },
};

const use: CommandHandler = {
  name: 'use', aliases: [], usage: 'use <mission>', summary: 'Activate an available campaign mission.',
  execute: (args, context) => {
    if (args.length !== 1) return usage('use <mission>', context.world);
    const missionId = args[0] as MissionId;
    if (!missionIds.includes(missionId)) return { world: context.world, lines: [line(`use: unknown mission: ${args[0]}`, 'danger')] };
    const target = context.world.missions[missionId];
    if (target.status === 'locked') return { world: context.world, lines: [line(`use: ${missionId}: mission locked`, 'warning')] };
    if (target.status === 'complete') return { world: context.world, lines: [line(`use: ${missionId}: mission already complete`, 'info')] };
    if (context.world.activeMissionId === missionId && target.status === 'active') {
      return { world: context.world, lines: [line(`mission active · ${missionDefinitions[missionId].title}`, 'info')] };
    }

    const missionStates = { ...context.world.missions };
    const currentId = context.world.activeMissionId;
    if (currentId && missionStates[currentId].status === 'active') {
      missionStates[currentId] = { ...missionStates[currentId], status: 'available' };
    }
    missionStates[missionId] = { ...target, status: 'active' };
    return {
      world: { ...context.world, missions: missionStates, activeMissionId: missionId },
      lines: [line(`mission active · ${missionDefinitions[missionId].title}`, 'success')],
    };
  },
};

const objective: CommandHandler = {
  name: 'objective', aliases: [], usage: 'objective', summary: 'Show the active campaign objective.',
  execute: (args, context) => {
    if (args.length) return usage('objective', context.world);
    const missionId = context.world.activeMissionId;
    if (!missionId) return { world: context.world, lines: [line('objective: no active mission', 'warning')] };
    const state = context.world.missions[missionId];
    const activeObjective = missionDefinitions[missionId].objectives[state.objectiveIndex];
    return { world: context.world, lines: [line(activeObjective?.text || 'All objectives complete.', 'info')] };
  },
};

const status: CommandHandler = {
  name: 'status', aliases: [], usage: 'status', summary: 'Show campaign status.',
  execute: (args, context) => args.length
    ? usage('status', context.world)
    : {
      world: context.world,
      lines: missionIds.map((missionId) => {
        const state = context.world.missions[missionId];
        return line(`${missionId}: ${state.status} · ${state.completedObjectives.length}/${missionDefinitions[missionId].objectives.length}`);
      }),
    },
};

const hint: CommandHandler = {
  name: 'hint', aliases: [], usage: 'hint', summary: 'Show a hint for the active objective.',
  execute: (args, context) => {
    if (args.length) return usage('hint', context.world);
    const missionId = context.world.activeMissionId;
    if (!missionId) return { world: context.world, lines: [line('hint: activate a mission first', 'warning')] };
    const state = context.world.missions[missionId];
    const activeObjective = missionDefinitions[missionId].objectives[state.objectiveIndex];
    return { world: context.world, lines: [line(activeObjective?.hint || 'No further hint.', 'info')] };
  },
};

const inventory: CommandHandler = {
  name: 'inventory', aliases: [], usage: 'inventory', summary: 'List discovered simulated assets and evidence.',
  execute: (args, context) => {
    if (args.length) return usage('inventory', context.world);
    const credentials = Object.values(context.world.credentials).filter((credential) => credential.discovered);
    return {
      world: context.world,
      lines: [
        line(`routes: ${context.world.routes.join(', ') || 'none'}`),
        line(`credentials: ${credentials.map((credential) => credential.id).join(', ') || 'none'}`),
        line(`evidence: ${context.world.evidence.join(', ') || 'none'}`),
      ],
    };
  },
};

const save: CommandHandler = {
  name: 'save', aliases: [], usage: 'save', summary: 'Acknowledge automatic simulation persistence.',
  execute: (args, context) => args.length
    ? usage('save', context.world)
    : { world: context.world, lines: [line('simulation state flushed · schema v1', 'success')] },
};

const settingCommand = (
  name: 'sound' | 'reduced-motion',
  setting: 'sound' | 'reducedMotion',
): CommandHandler => ({
  name, aliases: [], usage: `${name} on|off`, summary: `Set simulated ${name}.`,
  execute: (args, context) => {
    if (args.length !== 1 || (args[0] !== 'on' && args[0] !== 'off')) return usage(`${name} on|off`, context.world);
    const enabled = args[0] === 'on';
    return {
      world: { ...context.world, settings: { ...context.world.settings, [setting]: enabled } },
      lines: [line(`${name} ${args[0]}`, 'success')],
    };
  },
});

const theme: CommandHandler = {
  name: 'theme', aliases: [], usage: 'theme phosphor', summary: 'Set the simulation color theme.',
  execute: (args, context) => args.length !== 1 || args[0] !== 'phosphor'
    ? usage('theme phosphor', context.world)
    : {
      world: { ...context.world, settings: { ...context.world.settings, theme: 'phosphor' } },
      lines: [line('theme phosphor', 'success')],
    },
};

const reset: CommandHandler = {
  name: 'reset', aliases: [], usage: 'reset --all', summary: 'Request a typed full simulation reset.',
  execute: (args, context) => args.length !== 1 || args[0] !== '--all'
    ? usage('reset --all', context.world)
    : {
      world: { ...context.world, pendingConfirmation: { kind: 'reset-all', token: 'RESET' } },
      lines: [line('reset requested · confirm RESET', 'warning')],
    },
};

const confirm: CommandHandler = {
  name: 'confirm', aliases: [], usage: 'confirm RESET', summary: 'Confirm a pending typed action.',
  execute: (args, context) => {
    const pending = context.world.pendingConfirmation;
    if (!pending || pending.kind !== 'reset-all') return { world: context.world, lines: [line('confirm: no pending reset', 'warning')] };
    if (args.length !== 1 || args[0] !== pending.token) {
      return { world: context.world, lines: [line('confirm: type RESET exactly', 'danger')] };
    }
    return { world: createInitialWorld(), lines: [line('simulation reset complete', 'success')] };
  },
};

export const missionCommands: CommandHandler[] = [
  missions,
  use,
  objective,
  status,
  hint,
  inventory,
  save,
  settingCommand('sound', 'sound'),
  settingCommand('reduced-motion', 'reducedMotion'),
  theme,
  reset,
  confirm,
];
