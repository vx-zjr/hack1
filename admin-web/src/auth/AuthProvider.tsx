import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiFetch, type User } from '../api/client';

interface AuthContextValue { user: User | null; loading: boolean; login(username: string, password: string): Promise<void>; logout(): Promise<void>; refresh(): Promise<void>; }
const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null); const [loading, setLoading] = useState(true);
  const refresh = async () => { try { setUser((await apiFetch<{ user: User }>('/api/auth/me')).user); } catch { setUser(null); } finally { setLoading(false); } };
  useEffect(() => { void refresh(); }, []);
  const value = useMemo<AuthContextValue>(() => ({
    user, loading, refresh,
    login: async (username, password) => { setUser((await apiFetch<{ user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) })).user); },
    logout: async () => { await apiFetch('/api/auth/logout', { method: 'POST', body: JSON.stringify({}) }); setUser(null); },
  }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => { const value = useContext(AuthContext); if (!value) throw new Error('useAuth must be inside AuthProvider'); return value; };
