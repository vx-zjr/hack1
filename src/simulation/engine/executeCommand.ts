import type { CommandExecution, CommandResult, SimulationWorld } from '../types';
import { evaluateMissions } from '../missions/evaluateMissions';
import type { CommandRegistry } from './commandRegistry';
import { appendBoundedOutput } from './output';
import { tokenize } from './tokenize';

const rollbackLine: CommandResult['lines'][number] = {
  text: '[ERR] internal simulation error; transaction rolled back',
  tone: 'danger',
};

export const executeCommand = (
  input: string,
  world: SimulationWorld,
  registry: CommandRegistry,
  now = Date.now(),
): CommandExecution => {
  const submittedInput = input.trim();
  if (!submittedInput) {
    return { world, lines: [], commandName: null };
  }

  let tokens: string[];
  try {
    tokens = tokenize(submittedInput);
  } catch (error) {
    const lines: CommandResult['lines'] = [{
      text: `[WARN] ${error instanceof Error ? error.message : 'invalid command input'}`,
      tone: 'warning',
    }];
    return { world: appendBoundedOutput(world, submittedInput, lines, now), lines, commandName: null };
  }

  const [enteredName, ...args] = tokens;
  const commandName = enteredName.toLowerCase();
  const handler = registry.resolve(commandName);
  if (!handler) {
    const suggestions = registry.suggest(commandName);
    const lines: CommandResult['lines'] = [
      { text: `command not found: ${enteredName}`, tone: 'warning' },
      ...suggestions.map((suggestion) => ({ text: `did you mean: ${suggestion}`, tone: 'info' as const })),
    ];
    return { world: appendBoundedOutput(world, submittedInput, lines, now), lines, commandName };
  }

  const originalSnapshot = structuredClone(world);
  const workingWorld = structuredClone(world);
  try {
    const result = handler.execute(args, { world: workingWorld, now });
    const evaluation = evaluateMissions(originalSnapshot, result.world, handler.name);
    const lines = [...result.lines, ...evaluation.lines];
    return {
      world: appendBoundedOutput(evaluation.world, submittedInput, lines, now),
      lines,
      commandName: handler.name,
    };
  } catch {
    return {
      world: appendBoundedOutput(originalSnapshot, submittedInput, [rollbackLine], now),
      lines: [rollbackLine],
      commandName: handler.name,
    };
  }
};
