import type { SimSession, SimulationWorld, VirtualEntry } from '../types';
import { getHostForSession, getSession } from './worldQueries';

export const resolvePath = (cwd: string, input: string): string => {
  const parts = (input.startsWith('/') ? input : `${cwd}/${input}`).split('/');
  const normalized: string[] = [];

  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      normalized.pop();
    } else {
      normalized.push(part);
    }
  }

  return normalized.length ? `/${normalized.join('/')}` : '/';
};

export const readEntry = (world: SimulationWorld, sessionId: string, path: string): VirtualEntry | undefined => {
  const session = getSession(world, sessionId);
  const host = getHostForSession(world, sessionId);
  return session && host ? host.filesystem[resolvePath(session.cwd, path)] : undefined;
};

export const listDirectory = (world: SimulationWorld, sessionId: string, path: string): VirtualEntry[] => {
  const session = getSession(world, sessionId);
  const host = getHostForSession(world, sessionId);
  if (!session || !host) return [];

  const directory = resolvePath(session.cwd, path);
  const prefix = directory === '/' ? '/' : `${directory}/`;
  return Object.values(host.filesystem)
    .filter((entry) => entry.path.startsWith(prefix) && !entry.path.slice(prefix.length).includes('/'))
    .sort((left, right) => left.path.localeCompare(right.path));
};

const modeBit = (entry: VirtualEntry, session: SimSession, action: 'read' | 'write' | 'execute'): boolean => {
  // The all-dash mode is an explicit simulation lock used for protected clues.
  if (session.privilege === 'root' && entry.mode !== '----------') return true;
  const offset = session.username === entry.owner ? 1 : 7;
  const index = { read: 0, write: 1, execute: 2 }[action];
  return entry.mode[offset + index] !== '-';
};

export const canRead = (entry: VirtualEntry, session: SimSession): boolean => modeBit(entry, session, 'read');
export const canWrite = (entry: VirtualEntry, session: SimSession): boolean => modeBit(entry, session, 'write');
export const canExecute = (entry: VirtualEntry, session: SimSession): boolean => modeBit(entry, session, 'execute');

/** Checks execute permission for every existing virtual directory between / and a path. */
export const canTraversePath = (world: SimulationWorld, sessionId: string, path: string): boolean => {
  const session = getSession(world, sessionId);
  const host = getHostForSession(world, sessionId);
  if (!session || !host) return false;
  const segments = resolvePath(session.cwd, path).split('/').filter(Boolean);
  let current = '';
  for (const segment of segments.slice(0, -1)) {
    current += `/${segment}`;
    const entry = host.filesystem[current];
    if (entry && (entry.kind !== 'directory' || !canExecute(entry, session))) return false;
  }
  return true;
};
