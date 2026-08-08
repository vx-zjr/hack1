import { createHash, randomUUID, randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { SessionUser } from '../types.js';

export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export const createSession = (db: DatabaseSync, userId: string, ttlHours: number, now = Date.now()) => {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = now + ttlHours * 60 * 60 * 1000;
  db.prepare('INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(randomUUID(), userId, hashToken(token), expiresAt, now, now);
  return { token, expiresAt };
};

export const readSession = (db: DatabaseSync, token: string, now = Date.now()): SessionUser | null => {
  const row = db.prepare(`SELECT u.id, u.username, u.role, u.enabled, s.expires_at, s.revoked_at
    FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`).get(hashToken(token)) as
    | { id: string; username: string; role: 'admin' | 'viewer'; enabled: number; expires_at: number; revoked_at: number | null }
    | undefined;
  if (!row || row.enabled !== 1 || row.revoked_at !== null || row.expires_at <= now) return null;
  db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?').run(now, hashToken(token));
  return { id: row.id, username: row.username, role: row.role, enabled: true };
};

export const revokeSession = (db: DatabaseSync, token: string, now = Date.now()): void => {
  db.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ?').run(now, hashToken(token));
};
