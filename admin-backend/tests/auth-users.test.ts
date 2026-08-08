import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { createTestDatabase } from '../src/db/database.js';
import { loadConfig } from '../src/config.js';

const dbs: ReturnType<typeof createTestDatabase>[] = [];
const config = loadConfig({ NODE_ENV: 'test', ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'admin-secret' });
const getCookie = (response: { headers: Record<string, string | string[] | undefined> }) => {
  const raw = response.headers['set-cookie'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value?.split(';')[0] ?? '';
};

afterEach(() => { for (const db of dbs.splice(0)) db.close(); });

const setup = async () => {
  const db = createTestDatabase(); dbs.push(db);
  const app = await buildApp({ config, db });
  return { app, viewer: (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'test', password: '123' } })), admin: (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'admin', password: 'admin-secret' } })) };
};

describe('authentication and user management', () => {
  it('returns a stable error for invalid credentials and authenticates the seeded accounts', async () => {
    const { app, viewer, admin } = await setup();
    const rejected = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'test', password: 'wrong' } });
    expect(rejected.statusCode).toBe(401);
    expect(rejected.json()).toEqual({ error: { code: 'INVALID_CREDENTIALS', message: 'Username or password is incorrect' } });
    expect(viewer.statusCode).toBe(200);
    expect(admin.statusCode).toBe(200);
    await app.close();
  });

  it('allows an admin to list/create users but rejects viewer access', async () => {
    const { app, viewer, admin } = await setup();
    const viewerUsers = await app.inject({ method: 'GET', url: '/api/users', headers: { cookie: getCookie(viewer) } });
    expect(viewerUsers.statusCode).toBe(403);
    const users = await app.inject({ method: 'GET', url: '/api/users', headers: { cookie: getCookie(admin) } });
    expect(users.statusCode).toBe(200);
    expect(users.json().users).toHaveLength(2);
    const created = await app.inject({ method: 'POST', url: '/api/users', headers: { cookie: getCookie(admin), origin: 'http://localhost', host: 'localhost' }, payload: { username: 'alice', password: 'password-123', role: 'viewer' } });
    expect(created.statusCode).toBe(201);
    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie: getCookie(viewer) } });
    expect(me.json().user).toMatchObject({ username: 'test', role: 'viewer' });
    await app.close();
  });

  it('revokes the session at logout and blocks a mismatched Origin', async () => {
    const { app, admin } = await setup();
    const blocked = await app.inject({ method: 'POST', url: '/api/users', headers: { cookie: getCookie(admin), origin: 'https://evil.example' }, payload: { username: 'bob', password: 'password-123', role: 'viewer' } });
    expect(blocked.statusCode).toBe(403);
    const logout = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie: getCookie(admin) } });
    expect(logout.statusCode).toBe(200);
    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie: getCookie(admin) } });
    expect(me.statusCode).toBe(401);
    await app.close();
  });
});
