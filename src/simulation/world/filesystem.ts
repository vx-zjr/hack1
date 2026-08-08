import type { SimHost, SimSession, SimulationWorld, VirtualEntry } from '../types';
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

type PathPermission = 'read' | 'write' | 'execute';

export type VirtualPathAccess = {
  path: string;
  status: 'ok' | 'missing' | 'denied';
  entry?: VirtualEntry;
  session?: SimSession;
  host?: SimHost;
};

const ancestorPaths = (path: string): string[] => {
  if (path === '/') return [];
  const segments = path.split('/').filter(Boolean);
  const ancestors = ['/'];
  let current = '';
  for (const segment of segments.slice(0, -1)) {
    current += `/${segment}`;
    ancestors.push(current);
  }
  return ancestors;
};

/** Resolves one path through an authorized session and enforces traversal plus target permissions. */
export const accessPath = (
  world: SimulationWorld,
  sessionId: string,
  suppliedPath: string,
  permissions: PathPermission[] = [],
): VirtualPathAccess => {
  const session = getSession(world, sessionId);
  const host = getHostForSession(world, sessionId);
  const path = resolvePath(session?.cwd || '/', suppliedPath);
  if (!session || !host) return { path, status: 'denied' };

  const entry = host.filesystem[path];
  if (!entry) return { path, status: 'missing', session, host };
  for (const ancestorPath of ancestorPaths(path)) {
    const ancestor = host.filesystem[ancestorPath];
    if (!ancestor || ancestor.kind !== 'directory') return { path, status: 'missing', entry, session, host };
    if (!canExecute(ancestor, session)) return { path, status: 'denied', entry, session, host };
  }

  const allowed = permissions.every((permission) => {
    if (permission === 'read') return canRead(entry, session);
    if (permission === 'write') return canWrite(entry, session);
    return canExecute(entry, session);
  });
  return { path, status: allowed ? 'ok' : 'denied', entry, session, host };
};

/** Checks execute permission for every virtual directory between / and a path. */
export const canTraversePath = (world: SimulationWorld, sessionId: string, path: string): boolean => {
  return accessPath(world, sessionId, path).status === 'ok';
};
