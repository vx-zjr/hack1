import { describe, expect, it } from 'vitest';
import type { CommandHandler } from '../types';
import { createCommandRegistry } from './commandRegistry';

const scan: CommandHandler = {
  name: 'scan',
  aliases: ['nmap'],
  usage: 'scan <host>',
  summary: 'Discover services.',
  execute: (_args, context) => ({ world: context.world, lines: [] }),
};

describe('createCommandRegistry', () => {
  it('resolves command aliases and suggests nearby names', () => {
    const registry = createCommandRegistry([scan]);

    expect(registry.resolve('scan')).toBe(scan);
    expect(registry.resolve('nmap')).toBe(scan);
    expect(registry.suggest('scna')).toEqual(['scan']);
  });

  it('rejects duplicate command names and aliases', () => {
    expect(() => createCommandRegistry([scan, { ...scan, name: 'nmap' }])).toThrow('duplicate command name or alias: nmap');
  });
});
