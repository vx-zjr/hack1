import { describe, expect, it, vi } from 'vitest';
import { createInitialWorld } from '../simulation/world/createInitialWorld';
import { STORE_NAME } from '../simulation/persistence/simulationStorage';
import { createSimulationStore, getSafeBrowserStorage } from './useSimulationStore';

class MemoryStorage implements Storage {
  private readonly entries = new Map<string, string>();

  get length() { return this.entries.size; }
  clear() { this.entries.clear(); }
  getItem(key: string) { return this.entries.get(key) ?? null; }
  key(index: number) { return [...this.entries.keys()][index] ?? null; }
  removeItem(key: string) { this.entries.delete(key); }
  setItem(key: string, value: string) { this.entries.set(key, value); }
}

const warningCount = (store: ReturnType<typeof createSimulationStore>) =>
  store.getState().world.transcript.filter((line) => line.tone === 'warning').length;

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

  it('keeps the active world when restore cannot read storage', () => {
    const storage = new MemoryStorage();
    const store = createSimulationStore(storage);
    store.getState().submitCommand('scan');
    const before = store.getState().world;
    storage.getItem = () => { throw new Error('blocked'); };

    store.getState().restoreWorld();

    expect(store.getState().world.hosts.node14.discovered).toBe(true);
    expect(store.getState().world.history).toEqual(before.history);
    expect(warningCount(store)).toBe(1);
  });

  it('does not replace corrupt primary data when its backup cannot be written', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORE_NAME, '{corrupt');
    const setItem = storage.setItem.bind(storage);
    storage.setItem = (key, value) => {
      if (key.startsWith(`${STORE_NAME}-backup-`)) throw new Error('backup blocked');
      setItem(key, value);
    };

    const store = createSimulationStore(storage);

    expect(storage.getItem(STORE_NAME)).toBe('{corrupt');
    expect(store.getState().world).toMatchObject({ schemaVersion: 1, seed: 1337 });
    expect(warningCount(store)).toBe(1);
  });

  it('quarantines storage after an initial backup failure so later commands cannot overwrite corrupt data', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORE_NAME, '{corrupt');
    const setItem = storage.setItem.bind(storage);
    storage.setItem = (key, value) => {
      if (key.startsWith(`${STORE_NAME}-backup-`)) throw new Error('backup blocked');
      setItem(key, value);
    };
    const store = createSimulationStore(storage);

    store.getState().submitCommand('scan');

    expect(storage.getItem(STORE_NAME)).toBe('{corrupt');
    expect(store.getState().world.hosts.node14.discovered).toBe(true);
    expect(warningCount(store)).toBe(1);
  });

  it('replaces corrupt primary data after a successful runtime backup', () => {
    const storage = new MemoryStorage();
    const store = createSimulationStore(storage);
    storage.setItem(STORE_NAME, '{corrupt');

    store.getState().restoreWorld();

    expect(JSON.parse(storage.getItem(STORE_NAME) ?? '{}')).toMatchObject({ schemaVersion: 1, seed: 1337 });
    expect(store.getState().world.hosts.node14.discovered).toBe(false);
  });

  it('adds exactly one warning when initial storage reads throw', () => {
    const storage: Storage = {
      get length() { return 0; }, clear() {}, getItem() { throw new Error('blocked'); }, key() { return null; }, removeItem() {}, setItem() {},
    };

    const store = createSimulationStore(storage);

    expect(warningCount(store)).toBe(1);
    expect(store.getState().world.nextLineSequence).toBe(2);
  });

  it('falls back safely when the browser localStorage getter throws', () => {
    const result = getSafeBrowserStorage({
      get localStorage(): Storage { throw new Error('denied'); },
    });
    const store = createSimulationStore(result.storage, result.warning);

    expect(store.getState().world.schemaVersion).toBe(1);
    expect(warningCount(store)).toBe(1);
  });

  it('keeps an existing backup when two corrupt saves share the same timestamp', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORE_NAME, '{corrupt');
    storage.setItem(`${STORE_NAME}-backup-101`, 'earlier raw data');
    vi.spyOn(Date, 'now').mockReturnValue(101);

    createSimulationStore(storage);

    expect(storage.getItem(`${STORE_NAME}-backup-101`)).toBe('earlier raw data');
    expect(storage.getItem(`${STORE_NAME}-backup-101-1`)).toBe('{corrupt');
  });

  it('leaves an invalid session selection unchanged and persists a valid selection', () => {
    const storage = new MemoryStorage();
    const world = createInitialWorld();
    world.sessions.ops = { id: 'ops', hostId: 'node14', username: 'ops-alpha', cwd: '/', privilege: 'user', connectedAt: 1 };
    world.sessionOrder.push('ops');
    storage.setItem(STORE_NAME, JSON.stringify(world));
    const store = createSimulationStore(storage);

    store.getState().selectSession('missing');
    expect(store.getState().world.activeSessionId).toBe('local');
    store.getState().selectSession('ops');

    expect(store.getState().world.activeSessionId).toBe('ops');
    expect(JSON.parse(storage.getItem(STORE_NAME) ?? '{}').activeSessionId).toBe('ops');
  });

  it('restores a later valid world from storage', () => {
    const storage = new MemoryStorage();
    const store = createSimulationStore(storage);
    const restored = createInitialWorld(91);
    restored.settings.sound = false;
    storage.setItem(STORE_NAME, JSON.stringify(restored));

    store.getState().restoreWorld();

    expect(store.getState().world.seed).toBe(91);
    expect(store.getState().world.settings.sound).toBe(false);
  });

  it('keeps the active world when memory-only storage is restored', () => {
    const store = createSimulationStore(null);
    store.getState().submitCommand('scan');
    const previousSequence = store.getState().world.nextLineSequence;

    store.getState().restoreWorld();

    expect(store.getState().world.hosts.node14.discovered).toBe(true);
    expect(warningCount(store)).toBe(1);
    expect(store.getState().world.nextLineSequence).toBe(previousSequence + 1);
  });

  it('keeps the active world when runtime corrupt data cannot be backed up', () => {
    const storage = new MemoryStorage();
    const store = createSimulationStore(storage);
    store.getState().submitCommand('scan');
    storage.setItem(STORE_NAME, '{corrupt');
    const setItem = storage.setItem.bind(storage);
    storage.setItem = (key, value) => {
      if (key.startsWith(`${STORE_NAME}-backup-`)) throw new Error('backup blocked');
      setItem(key, value);
    };

    store.getState().restoreWorld();

    expect(store.getState().world.hosts.node14.discovered).toBe(true);
    expect(storage.getItem(STORE_NAME)).toBe('{corrupt');
    expect(warningCount(store)).toBe(1);
  });

  it('keeps the active world when runtime corrupt data cannot replace primary after backup', () => {
    const storage = new MemoryStorage();
    const store = createSimulationStore(storage);
    store.getState().submitCommand('scan');
    storage.setItem(STORE_NAME, '{corrupt');
    const setItem = storage.setItem.bind(storage);
    storage.setItem = (key, value) => {
      if (key === STORE_NAME) throw new Error('primary blocked');
      setItem(key, value);
    };

    store.getState().restoreWorld();

    expect(store.getState().world.hosts.node14.discovered).toBe(true);
    expect(storage.getItem(STORE_NAME)).toBe('{corrupt');
    expect(warningCount(store)).toBe(1);
  });
});
