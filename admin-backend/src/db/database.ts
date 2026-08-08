import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { AppConfig, DatabasePort } from '../types.js';
import { schemaSql } from './schema.js';

export const initializeDatabase = (config: AppConfig, filename?: string): DatabasePort => {
  mkdirSync(config.dataDir, { recursive: true });
  const db = new DatabaseSync(filename ?? path.join(config.dataDir, 'sek-admin.sqlite'));
  db.exec(schemaSql);
  let closed = false;
  return { raw: db, close: () => { if (!closed) { closed = true; db.close(); } } };
};

export const createTestDatabase = (config: Partial<AppConfig> = {}): DatabasePort => initializeDatabase({
  host: '127.0.0.1', port: 8080, dataDir: process.cwd(), uploadDir: process.cwd(), sessionTtlHours: 24,
  maxImageBytes: 5 * 1024 * 1024, adminUsername: 'admin', adminPassword: 'admin-secret',
  seedViewerUsername: 'test', seedViewerPassword: '123', nodeEnv: 'test', secureCookies: false, ...config,
}, ':memory:');
