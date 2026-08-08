import { afterEach, describe, expect, it } from 'vitest';
import { createTestDatabase } from '../src/db/database.js';
import { hashPassword, verifyPassword } from '../src/security/passwords.js';
import { createSession, readSession, revokeSession } from '../src/security/sessions.js';
import { seedUsers } from '../src/db/seed.js';
import type { AppConfig } from '../src/types.js';

const dbs: ReturnType<typeof createTestDatabase>[] = [];
const config: AppConfig = { host: '127.0.0.1', port: 8080, dataDir: process.cwd(), uploadDir: process.cwd(), sessionTtlHours: 1,
  maxImageBytes: 5 * 1024 * 1024, adminUsername: 'admin', adminPassword: 'admin-secret', seedViewerUsername: 'test', seedViewerPassword: '123', nodeEnv: 'test', secureCookies: false };
afterEach(() => { for (const db of dbs.splice(0)) db.close(); });

describe('persistence and security primitives', () => {
  it('hashes and verifies passwords without accepting a wrong password', () => {
    const encoded = hashPassword('secret');
    expect(encoded.startsWith('scrypt$')).toBe(true);
    expect(verifyPassword('secret', encoded)).toBe(true);
    expect(verifyPassword('wrong', encoded)).toBe(false);
  });

  it('seeds admin and viewer idempotently', () => {
    const db = createTestDatabase(); dbs.push(db);
    seedUsers(db, config, 1); seedUsers(db, config, 2);
    expect((db.raw.prepare('SELECT count(*) AS count FROM users').get() as { count: number }).count).toBe(2);
    expect(db.raw.prepare('SELECT role FROM users WHERE username = ?').get('test')).toMatchObject({ role: 'viewer' });
  });

  it('stores only a token hash and rejects expired or revoked sessions', () => {
    const db = createTestDatabase(); dbs.push(db); seedUsers(db, config, 1);
    const user = db.raw.prepare('SELECT id FROM users WHERE username = ?').get('test') as { id: string };
    const session = createSession(db.raw, user.id, 1, 1000);
    const stored = db.raw.prepare('SELECT token_hash FROM sessions').get() as { token_hash: string };
    expect(stored.token_hash).not.toBe(session.token);
    expect(readSession(db.raw, session.token, 1001)).toMatchObject({ username: 'test', role: 'viewer' });
    expect(readSession(db.raw, session.token, session.expiresAt)).toBeNull();
    revokeSession(db.raw, session.token, 1002);
    expect(readSession(db.raw, session.token, 1003)).toBeNull();
  });
});
