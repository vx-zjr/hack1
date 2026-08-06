import type { CommandResult, SimulationWorld, TerminalLine } from '../types';

const HISTORY_LIMIT = 500;
const TRANSCRIPT_LIMIT = 2_000;

type OutputLine = CommandResult['lines'][number];

export const appendBoundedOutput = (
  world: SimulationWorld,
  input: string,
  lines: OutputLine[],
  now: number,
): SimulationWorld => {
  let nextLineSequence = world.nextLineSequence;
  const appendedLines: TerminalLine[] = lines.map((line) => {
    const terminalLine: TerminalLine = {
      id: `line-${nextLineSequence}`,
      text: line.text,
      tone: line.tone,
      timestamp: now,
    };
    nextLineSequence += 1;
    return terminalLine;
  });

  return {
    ...world,
    history: [...world.history, input].slice(-HISTORY_LIMIT),
    transcript: [...world.transcript, ...appendedLines].slice(-TRANSCRIPT_LIMIT),
    nextLineSequence,
  };
};
