import { describe, expect, it } from 'vitest';
import type { CommandHandler } from '../types';
import { createInitialWorld } from '../world/createInitialWorld';
import { createCommandRegistry } from './commandRegistry';
import { executeCommand } from './executeCommand';

describe('executeCommand', () => {
  it('rolls back the transaction after a handler exception', () => {
    const world = createInitialWorld();
    const handler: CommandHandler = {
      name: 'mutate',
      aliases: [],
      usage: 'mutate',
      summary: 'Mutates then throws.',
      execute: (_args, context) => {
        context.world.evidence.push('should be rolled back');
        throw new Error('failure');
      },
    };

    const execution = executeCommand('mutate', world, createCommandRegistry([handler]), 42);

    expect(world.evidence).toEqual([]);
    expect(execution.world.evidence).toEqual([]);
    expect(execution.lines).toContainEqual({
      text: '[ERR] internal simulation error; transaction rolled back',
      tone: 'danger',
    });
  });

  it('adds command history and stable transcript line IDs without mutating the input', () => {
    const world = createInitialWorld();
    const handler: CommandHandler = {
      name: 'echo',
      aliases: [],
      usage: 'echo <text>',
      summary: 'Writes text.',
      execute: (args, context) => ({
        world: { ...context.world, evidence: [...context.world.evidence, args.join(' ')] },
        lines: [{ text: args.join(' '), tone: 'success' }],
      }),
    };

    const execution = executeCommand('echo hello', world, createCommandRegistry([handler]), 99);

    expect(world.history).toEqual([]);
    expect(execution.world.history).toEqual(['echo hello']);
    expect(execution.world.transcript).toEqual([{ id: 'line-1', text: 'hello', tone: 'success', timestamp: 99 }]);
    expect(execution.world.nextLineSequence).toBe(2);
  });

  it('keeps only the newest bounded history and transcript entries', () => {
    const world = createInitialWorld();
    world.history = Array.from({ length: 500 }, (_, index) => `command-${index}`);
    world.transcript = Array.from({ length: 2_000 }, (_, index) => ({
      id: `old-${index}`,
      text: `old-${index}`,
      tone: 'normal' as const,
      timestamp: index,
    }));
    const handler: CommandHandler = {
      name: 'complete',
      aliases: [],
      usage: 'complete',
      summary: 'Writes completion output.',
      execute: (_args, context) => ({
        world: context.world,
        lines: [{ text: 'complete', tone: 'success' }],
      }),
    };

    const execution = executeCommand('complete', world, createCommandRegistry([handler]), 7);

    expect(world.history).toHaveLength(500);
    expect(execution.world.history).toHaveLength(500);
    expect(execution.world.history[0]).toBe('command-1');
    expect(execution.world.history.at(-1)).toBe('complete');
    expect(execution.world.transcript).toHaveLength(2_000);
    expect(execution.world.transcript[0].id).toBe('old-1');
    expect(execution.world.transcript.at(-1)).toEqual({ id: 'line-1', text: 'complete', tone: 'success', timestamp: 7 });
  });

  it('allocates collision-free safe line IDs for a multi-line command at the sequence boundary', () => {
    const world = createInitialWorld();
    world.nextLineSequence = Number.MAX_SAFE_INTEGER;
    world.transcript = [{ id: 'line-1', text: 'existing', tone: 'normal', timestamp: 1 }];
    const handler: CommandHandler = {
      name: 'two-lines', aliases: [], usage: 'two-lines', summary: 'Writes two output lines.',
      execute: (_args, context) => ({
        world: context.world,
        lines: [{ text: 'first', tone: 'success' }, { text: 'second', tone: 'success' }],
      }),
    };

    const execution = executeCommand('two-lines', world, createCommandRegistry([handler]), 9);
    const ids = execution.world.transcript.map((line) => line.id);
    const generated = execution.world.transcript.slice(-2).map((line) => line.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(generated).not.toContain('line-1');
    expect(generated.every((id) => {
      const ordinal = Number(id.slice('line-'.length));
      return Number.isSafeInteger(ordinal) && ordinal > 0;
    })).toBe(true);
    expect(execution.world.nextLineSequence).toBe(Number.MAX_SAFE_INTEGER);
  });
});
