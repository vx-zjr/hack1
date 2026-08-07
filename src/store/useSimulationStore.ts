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

const browserStorage = (): Storage | null => typeof window === 'undefined' ? null : window.localStorage;

export const createSimulationStore = (storage: Storage | null): StoreApi<SimulationStoreState> => {
  const readWorld = (): { world: SimulationWorld; backupRaw: string | null; warning: string | null } => {
    try {
      return hydrateSimulation(storage?.getItem(STORE_NAME) ?? null);
    } catch {
      return {
        world: warningWorld(createInitialWorld(1337), 'Simulation storage could not be read; using memory only.'),
        backupRaw: null,
        warning: 'Simulation storage could not be read; using memory only.',
      };
    }
  };

  const storeBackup = (backupRaw: string | null): string | null => {
    if (backupRaw === null || storage === null) return null;
    try {
      storage.setItem(`${STORE_NAME}-backup-${Date.now()}`, backupRaw);
      return null;
    } catch {
      return 'Simulation storage could not save a backup; using memory only.';
    }
  };

  const initial = readWorld();
  const backupWarning = storeBackup(initial.backupRaw);
  const initialWarning = backupWarning ?? initial.warning;
  let initialWorld = initialWarning === null ? initial.world : warningWorld(initial.world, initialWarning);

  const flush = (world: SimulationWorld): SimulationWorld => {
    if (storage === null) return world;
    try {
      storage.setItem(STORE_NAME, serializeSimulation(world));
      return world;
    } catch {
      return warningWorld(world, 'Simulation storage could not be written; progress remains in memory.');
    }
  };

  if (initial.backupRaw !== null) initialWorld = flush(initialWorld);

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
      const backupWarning = storeBackup(restored.backupRaw);
      const warning = backupWarning ?? restored.warning;
      set({ world: warning === null ? restored.world : warningWorld(restored.world, warning) });
    },
  }));
};

const defaultSimulationStore = createSimulationStore(browserStorage());

export const useSimulationStore = (): SimulationStoreState => useStore(defaultSimulationStore);
