import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { commandRegistry } from '../simulation/commands';
import { executeCommand } from '../simulation/engine/executeCommand';
import { STORE_NAME, hydrateSimulation, serializeSimulation } from '../simulation/persistence/simulationStorage';
import type { SimulationSettings, SimulationWorld } from '../simulation/types';
import { createInitialWorld } from '../simulation/world/createInitialWorld';

export type PanelId = null | 'sessions' | 'missions' | 'settings';

export type SimulationStoreState = {
  world: SimulationWorld;
  activePanel: PanelId;
  submitCommand: (input: string) => void;
  selectSession: (sessionId: string) => void;
  setPanel: (panel: PanelId) => void;
  setSetting: <K extends keyof SimulationSettings>(key: K, value: SimulationSettings[K]) => void;
  resetWorld: (confirmation: string) => boolean;
  restoreWorld: () => void;
};

const warningWorld = (world: SimulationWorld, message: string): SimulationWorld => ({
  ...world,
  transcript: [...world.transcript, {
    id: `line-${world.nextLineSequence}`,
    text: `[WARN] ${message}`,
    tone: 'warning' as const,
    timestamp: Date.now(),
  }].slice(-2_000),
  nextLineSequence: world.nextLineSequence + 1,
});

export type SafeBrowserStorage = { storage: Storage | null; warning: string | null };

export const getSafeBrowserStorage = (
  browser: Pick<Window, 'localStorage'> | undefined = typeof window === 'undefined' ? undefined : window,
): SafeBrowserStorage => {
  if (browser === undefined) return { storage: null, warning: null };
  try {
    return { storage: browser.localStorage, warning: null };
  } catch {
    return { storage: null, warning: 'Simulation storage is unavailable; using memory only.' };
  }
};

export const createSimulationStore = (
  storage: Storage | null,
  storageWarning: string | null = null,
): StoreApi<SimulationStoreState> => {
  type ReadResult =
    | { kind: 'world'; world: SimulationWorld; backupRaw: string | null; warning: string | null }
    | { kind: 'read-error'; warning: string };

  const readWorld = (): ReadResult => {
    try {
      return { kind: 'world', ...hydrateSimulation(storage?.getItem(STORE_NAME) ?? null) };
    } catch {
      return { kind: 'read-error', warning: 'Simulation storage could not be read; using memory only.' };
    }
  };

  const storeBackup = (backupRaw: string): boolean => {
    if (storage === null) return false;
    try {
      const baseKey = `${STORE_NAME}-backup-${Date.now()}`;
      let backupKey = baseKey;
      let suffix = 1;
      while (storage.getItem(backupKey) !== null) {
        backupKey = `${baseKey}-${suffix}`;
        suffix += 1;
      }
      storage.setItem(backupKey, backupRaw);
      return true;
    } catch {
      return false;
    }
  };

  const flush = (world: SimulationWorld): SimulationWorld => {
    if (storage === null) return world;
    try {
      storage.setItem(STORE_NAME, serializeSimulation(world));
      return world;
    } catch {
      return warningWorld(world, 'Simulation storage could not be written; progress remains in memory.');
    }
  };

  const hydrateForUse = (result: ReadResult): SimulationWorld => {
    if (result.kind === 'read-error') return warningWorld(createInitialWorld(1337), result.warning);
    if (result.backupRaw === null) return result.warning === null
      ? result.world
      : warningWorld(result.world, result.warning);
    if (!storeBackup(result.backupRaw)) {
      return warningWorld(result.world, 'Simulation storage could not save a backup; using memory only.');
    }
    return flush(warningWorld(result.world, result.warning ?? 'Saved simulation data was reset.'));
  };

  const initialWorld = storageWarning === null
    ? hydrateForUse(readWorld())
    : warningWorld(createInitialWorld(1337), storageWarning);

  return createStore<SimulationStoreState>((set, get) => ({
    world: initialWorld,
    activePanel: null,
    submitCommand: (input) => {
      const execution = executeCommand(input, get().world, commandRegistry);
      set({ world: flush(execution.world) });
    },
    selectSession: (sessionId) => {
      const world = get().world;
      if (world.sessions[sessionId] === undefined) return;
      set({ world: flush({ ...world, activeSessionId: sessionId }) });
    },
    setPanel: (activePanel) => set({ activePanel }),
    setSetting: (key, value) => {
      const world = get().world;
      set({ world: flush({ ...world, settings: { ...world.settings, [key]: value } }) });
    },
    resetWorld: (confirmation) => {
      if (confirmation !== 'RESET') return false;
      set({ world: flush(createInitialWorld(1337)) });
      return true;
    },
    restoreWorld: () => {
      const restored = readWorld();
      if (restored.kind === 'read-error') {
        set({ world: warningWorld(get().world, restored.warning) });
        return;
      }
      set({ world: hydrateForUse(restored) });
    },
  }));
};

const safeBrowserStorage = getSafeBrowserStorage();
const defaultSimulationStore = createSimulationStore(safeBrowserStorage.storage, safeBrowserStorage.warning);

export const useSimulationStore = (): SimulationStoreState => useStore(defaultSimulationStore);
