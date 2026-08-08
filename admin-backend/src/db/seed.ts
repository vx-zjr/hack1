import { randomUUID } from 'node:crypto';
import type { AppConfig, DatabasePort, Role } from '../types.js';
import { hashPassword } from '../security/passwords.js';

const ensureUser = (db: DatabasePort, username: string, password: string, role: Role, now: number): void => {
  const existing = db.raw.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: string } | undefined;
  if (existing) return;
  db.raw.prepare(`INSERT INTO users (id, username, role, password_hash, enabled, created_at, updated_at)
    VALUES (?, ?, ?, ?, 1, ?, ?)`).run(randomUUID(), username, role, hashPassword(password), now, now);
};

export const seedUsers = (db: DatabasePort, config: AppConfig, now = Date.now()): void => {
  ensureUser(db, config.adminUsername, config.adminPassword || 'test-admin-password', 'admin', now);
  ensureUser(db, config.seedViewerUsername, config.seedViewerPassword, 'viewer', now);
};
