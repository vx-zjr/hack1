import { createCommandRegistry } from '../engine/commandRegistry';
import { fileCommands } from './files';
import { forensicsCommands } from './forensics';
import { missionCommands } from './missions';
import { networkCommands } from './network';
import { privilegeCommands } from './privilege';
import { shellCommands } from './shell';
import { sshCommands } from './ssh';

export const commandRegistry = createCommandRegistry([
  ...shellCommands,
  ...fileCommands,
  ...networkCommands,
  ...sshCommands,
  ...forensicsCommands,
  ...privilegeCommands,
  ...missionCommands,
]);
