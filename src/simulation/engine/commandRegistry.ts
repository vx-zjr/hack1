import type { CommandHandler } from '../types';

export type CommandRegistry = {
  resolve: (name: string) => CommandHandler | undefined;
  suggest: (name: string) => string[];
  list: () => CommandHandler[];
};

const normalize = (name: string) => name.toLowerCase();

const levenshteinDistance = (left: string, right: string): number => {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    let diagonal = previous[0];
    previous[0] = leftIndex;
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const above = previous[rightIndex];
      previous[rightIndex] = Math.min(
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + 1,
        diagonal + Number(left[leftIndex - 1] !== right[rightIndex - 1]),
      );
      diagonal = above;
    }
  }

  return previous[right.length];
};

export const createCommandRegistry = (handlers: CommandHandler[]): CommandRegistry => {
  const commands = new Map<string, CommandHandler>();
  const registeredHandlers = [...handlers];

  for (const handler of registeredHandlers) {
    for (const commandName of [handler.name, ...handler.aliases]) {
      const normalizedName = normalize(commandName);
      if (commands.has(normalizedName)) {
        throw new Error(`duplicate command name or alias: ${normalizedName}`);
      }
      commands.set(normalizedName, handler);
    }
  }

  return {
    resolve: (name) => commands.get(normalize(name)),
    suggest: (name) => {
      const normalizedName = normalize(name);
      const maximumDistance = Math.max(2, Math.floor(normalizedName.length / 3));
      const matches = new Map<string, number>();

      for (const [candidate, handler] of commands) {
        const distance = levenshteinDistance(normalizedName, candidate);
        if (distance <= maximumDistance) {
          const current = matches.get(handler.name);
          if (current === undefined || distance < current) {
            matches.set(handler.name, distance);
          }
        }
      }

      return [...matches]
        .sort(([leftName, leftDistance], [rightName, rightDistance]) =>
          leftDistance - rightDistance || leftName.localeCompare(rightName),
        )
        .slice(0, 3)
        .map(([commandName]) => commandName);
    },
    list: () => [...registeredHandlers],
  };
};
