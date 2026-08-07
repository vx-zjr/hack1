import type { CommandResult, SimulationWorld, TerminalLine } from '../types';

const HISTORY_LIMIT = 500;
const TRANSCRIPT_LIMIT = 2_000;

type OutputLine = CommandResult['lines'][number];

const isSafeOrdinal = (value: number): boolean => Number.isSafeInteger(value) && value > 0;

const highestSafeLineOrdinal = (ids: Iterable<string>): number => {
  let highest = 0;
  for (const id of ids) {
    const matched = /^line-(\d+)$/.exec(id);
    const ordinal = matched === null ? NaN : Number(matched[1]);
    if (isSafeOrdinal(ordinal)) highest = Math.max(highest, ordinal);
  }
  return highest;
};

const firstAvailableLineOrdinal = (reservedIds: Set<string>): number => {
  let ordinal = 1;
  while (reservedIds.has(`line-${ordinal}`)) ordinal += 1;
  return ordinal;
};

export const appendBoundedOutput = (
  world: SimulationWorld,
  input: string,
  lines: OutputLine[],
  now: number,
): SimulationWorld => {
  const reservedIds = new Set(world.transcript.map((line) => line.id));
  const canAllocateSequentially = isSafeOrdinal(world.nextLineSequence)
    && world.nextLineSequence < Number.MAX_SAFE_INTEGER
    && world.nextLineSequence + lines.length <= Number.MAX_SAFE_INTEGER
    && lines.every((_, index) => !reservedIds.has(`line-${world.nextLineSequence + index}`));
  let nextLineSequence = world.nextLineSequence;
  const appendedLines: TerminalLine[] = lines.map((line) => {
    const ordinal = canAllocateSequentially ? nextLineSequence : firstAvailableLineOrdinal(reservedIds);
    const terminalLine: TerminalLine = {
      id: `line-${ordinal}`,
      text: line.text,
      tone: line.tone,
      timestamp: now,
    };
    reservedIds.add(terminalLine.id);
    if (canAllocateSequentially) nextLineSequence += 1;
    return terminalLine;
  });

  if (!canAllocateSequentially) {
    const highest = highestSafeLineOrdinal(reservedIds);
    nextLineSequence = isSafeOrdinal(world.nextLineSequence) && world.nextLineSequence > highest
      ? world.nextLineSequence
      : highest < Number.MAX_SAFE_INTEGER ? highest + 1 : Number.MAX_SAFE_INTEGER;
  }

  return {
    ...world,
    history: [...world.history, input].slice(-HISTORY_LIMIT),
    transcript: [...world.transcript, ...appendedLines].slice(-TRANSCRIPT_LIMIT),
    nextLineSequence,
  };
};
