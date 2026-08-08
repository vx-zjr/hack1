import { createCommandRegistry } from '../engine/commandRegistry';
import type { CommandHandler } from '../types';
import { fileCommands } from './files';
import { forensicsCommands } from './forensics';
import { missionCommands } from './missions';
import { networkCommands } from './network';
import { privilegeCommands } from './privilege';
import { shellCommands } from './shell';
import { sshCommands } from './ssh';

const logsCommand = forensicsCommands.find((handler) => handler.name === 'logs');
if (!logsCommand) throw new Error('logs command required for show compatibility');

const showCommand: CommandHandler = {
  name: 'show',
  aliases: [],
  usage: 'show logs',
  summary: 'Show approved simulated log output.',
  execute: (args, context) => args.length === 1 && args[0] === 'logs'
    ? logsCommand.execute([], context)
    : { world: context.world, lines: [{ text: 'usage: show logs', tone: 'danger' }] },
};

export const commandRegistry = createCommandRegistry([
  ...shellCommands,
  ...fileCommands,
  ...networkCommands,
  ...sshCommands,
  ...forensicsCommands,
  showCommand,
  ...privilegeCommands,
  ...missionCommands,
]);
