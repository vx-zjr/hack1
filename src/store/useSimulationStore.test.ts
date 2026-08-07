import { describe, expect, it } from 'vitest';
import { STORE_NAME } from '../simulation/persistence/simulationStorage';
import { createSimulationStore } from './useSimulationStore';

class MemoryStorage implements Storage {
  private readonly entries = new Map<string, string>();

  get length() { return this.entries.size; }
  clear() { this.entries.clear(); }
  getItem(key: string) { return this.entries.get(key) ?? null; }
  key(index: number) { return [...this.entries.keys()][index] ?? null; }
  removeItem(key: string) { this.entries.delete(key); }
  setItem(key: string, value: string) { this.entries.set(key, value); }
}

describe('simulation store', () => {
  it('executes scan through the real command registry and persists the resulting world', () => {
    const storage = new MemoryStorage();
    const store = createSimulationStore(storage);

    store.getState().submitCommand('scan');

    expect(store.getState().world.hosts.node14.discovered).toBe(true);
    const saved = storage.getItem(STORE_NAME);
    expect(saved).not.toBeNull();
    expect(JSON.parse(saved ?? '{}').hosts.node14.discovered).toBe(true);
  });

  it('requires RESET before it clears saved simulation progress', () => {
    const storage = new MemoryStorage();
    const store = createSimulationStore(storage);
    store.getState().submitCommand('scan');

    expect(store.getState().resetWorld('wrong')).toBe(false);
    expect(store.getState().world.hosts.node14.discovered).toBe(true);
    expect(store.getState().resetWorld('RESET')).toBe(true);
    expect(store.getState().world.hosts.node14.discovered).toBe(false);
    expect(store.getState().world.history).toEqual([]);
    expect(JSON.parse(storage.getItem(STORE_NAME) ?? '{}').hosts.node14.discovered).toBe(false);
  });

  it('keeps panel selection ephemeral while persisting settings', () => {
    const storage = new MemoryStorage();
    const store = createSimulationStore(storage);

    store.getState().setPanel('settings');
    store.getState().setSetting('sound', false);
    const restored = createSimulationStore(storage);

    expect(store.getState().activePanel).toBe('settings');
    expect(restored.getState().activePanel).toBeNull();
    expect(restored.getState().world.settings.sound).toBe(false);
  });

  it('backs up corrupt stored data before replacing it with a fresh world', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORE_NAME, '{broken');

    const store = createSimulationStore(storage);

    expect(store.getState().world.hosts.node14.discovered).toBe(false);
    expect(JSON.parse(storage.getItem(STORE_NAME) ?? '{}').schemaVersion).toBe(1);
    const backupKey = Array.from({ length: storage.length }, (_, index) => storage.key(index))
      .find((key) => key?.startsWith(`${STORE_NAME}-backup-`));
    expect(backupKey).toBeDefined();
    expect(storage.getItem(backupKey ?? '')).toBe('{broken');
  });

  it('adds one warning line while retaining the in-memory world when persistence throws', () => {
    const storage: Storage = {
      get length() { return 0; }, clear() {}, getItem() { return null; }, key() { return null; }, removeItem() {},
      setItem() { throw new Error('quota exceeded'); },
    };
    const store = createSimulationStore(storage);

    store.getState().submitCommand('scan');

    expect(store.getState().world.hosts.node14.discovered).toBe(true);
    expect(store.getState().world.transcript.at(-1)).toMatchObject({ tone: 'warning', text: expect.stringMatching(/storage/i) });
  });
});
