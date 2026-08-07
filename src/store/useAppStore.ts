import { create } from 'zustand';
import { INVALID_CREDENTIALS_MESSAGE, validateCredentials } from '../lib/auth';

export type AppPhase = 'boot' | 'login' | 'handshake' | 'deck';

export type AppState = {
  phase: AppPhase;
  authError: string | null;
  pendingAuth: { ok: boolean; message?: string } | null;
  setPhase: (phase: AppPhase) => void;
  authenticate: (username: string, password: string) => void;
  completeHandshake: () => void;
};

export const useAppStore = create<AppState>((set, get) => ({
  phase: 'boot',
  authError: null,
  pendingAuth: null,
  setPhase: (phase) => set({ phase }),
  authenticate: (username, password) => {
    const result = validateCredentials(username, password);
    set({
      phase: 'handshake',
      authError: null,
      pendingAuth: result.ok ? { ok: true } : { ok: false, message: result.message },
    });
  },
  completeHandshake: () => {
    const pendingAuth = get().pendingAuth;
    if (pendingAuth?.ok === true) {
      set({ phase: 'deck', authError: null, pendingAuth: null });
      return;
    }

    set({
      phase: 'login',
      authError: pendingAuth?.message ?? INVALID_CREDENTIALS_MESSAGE,
      pendingAuth: null,
    });
  },
}));
