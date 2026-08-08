import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { createTestDatabase } from '../src/db/database.js';
import { loadConfig } from '../src/config.js';

const dbs: ReturnType<typeof createTestDatabase>[] = [];
const testConfig = () => loadConfig({ NODE_ENV: 'test', ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'admin-secret' });

afterEach(() => { for (const db of dbs.splice(0)) db.close(); });

describe('admin API health', () => {
  it('requires an admin password outside test mode', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', ADMIN_USERNAME: 'admin' })).toThrow(/ADMIN_PASSWORD/);
  });

  it('serves a readiness response without listening on a port', async () => {
    const db = createTestDatabase(); dbs.push(db);
    const app = await buildApp({ config: testConfig(), db });
    const response = await app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', storage: 'ready' });
    await app.close();
  });
});
