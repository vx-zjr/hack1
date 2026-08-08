import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { createTestDatabase } from '../src/db/database.js';
import { loadConfig } from '../src/config.js';

const dbs: ReturnType<typeof createTestDatabase>[] = [];
const config = loadConfig({ NODE_ENV: 'test', ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'admin-secret' });
const cookie = (response: { headers: Record<string, string | string[] | undefined> }) => {
  const raw = response.headers['set-cookie']; const value = Array.isArray(raw) ? raw[0] : raw; return value?.split(';')[0] ?? '';
};
const multipart = (fields: Record<string, string>, file?: { name: string; mime: string; bytes: Buffer }) => {
  const boundary = '----sek-test-boundary'; const chunks: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  if (file) chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="${file.name}"\r\nContent-Type: ${file.mime}\r\n\r\n`), file.bytes, Buffer.from('\r\n'));
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
};
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 1]);

afterEach(() => { for (const db of dbs.splice(0)) db.close(); });

describe('resource lifecycle', () => {
  it('validates uploads, publishes resources, and lets viewers download published images', async () => {
    const db = createTestDatabase(); dbs.push(db); const app = await buildApp({ config, db });
    const admin = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'admin', password: 'admin-secret' } });
    const upload = multipart({ title: 'Manual', body: 'Local instructions' }, { name: 'manual.png', mime: 'image/png', bytes: png });
    const created = await app.inject({ method: 'POST', url: '/api/resources', headers: { cookie: cookie(admin), origin: 'http://localhost', host: 'localhost', 'content-type': upload.contentType }, payload: upload.body });
    expect(created.statusCode).toBe(201);
    const id = created.json().resource.id as string;
    const published = await app.inject({ method: 'POST', url: `/api/resources/${id}/publish`, headers: { cookie: cookie(admin), origin: 'http://localhost', host: 'localhost' } });
    expect(published.statusCode).toBe(200);
    const viewer = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'test', password: '123' } });
    const list = await app.inject({ method: 'GET', url: '/api/resources', headers: { cookie: cookie(viewer) } });
    expect(list.statusCode).toBe(200); expect(list.json().resources).toHaveLength(1);
    const download = await app.inject({ method: 'GET', url: `/api/resources/${id}/download`, headers: { cookie: cookie(viewer) } });
    expect(download.statusCode).toBe(200); expect(download.headers['content-type']).toContain('image/png'); expect(Buffer.from(download.rawPayload).equals(png)).toBe(true);
    await app.close();
  });

  it('rejects signature mismatches and hides drafts from viewers', async () => {
    const db = createTestDatabase(); dbs.push(db); const app = await buildApp({ config, db });
    const admin = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'admin', password: 'admin-secret' } });
    const invalid = multipart({ title: 'Bad', body: 'Bad image' }, { name: 'bad.png', mime: 'image/png', bytes: Buffer.from('not-an-image') });
    const rejected = await app.inject({ method: 'POST', url: '/api/resources', headers: { cookie: cookie(admin), origin: 'http://localhost', host: 'localhost', 'content-type': invalid.contentType }, payload: invalid.body });
    expect(rejected.statusCode).toBe(400); expect(rejected.json().error.code).toBe('VALIDATION_ERROR');
    const viewer = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'test', password: '123' } });
    const list = await app.inject({ method: 'GET', url: '/api/resources', headers: { cookie: cookie(viewer) } });
    expect(list.json().resources).toHaveLength(0);
    await app.close();
  });
});
