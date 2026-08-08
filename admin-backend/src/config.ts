import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { AppConfig } from './types.js';

const numberFrom = (value: string | undefined, fallback: number, name: string): number => {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) throw new Error(`${name} must be a positive number`);
  return parsed;
};

const booleanFrom = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined || value === '') return fallback;
  if (['1', 'true', 'yes', 'on'].includes(value.toLowerCase())) return true;
  if (['0', 'false', 'no', 'off'].includes(value.toLowerCase())) return false;
  throw new Error('SECURE_COOKIES must be a boolean');
};

export const loadConfig = (env: NodeJS.ProcessEnv = process.env): AppConfig => {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const adminUsername = env.ADMIN_USERNAME ?? 'admin';
  const adminPassword = env.ADMIN_PASSWORD ?? '';
  if (!adminPassword && nodeEnv !== 'test') {
    throw new Error('ADMIN_PASSWORD must be set before starting the admin API');
  }
  const dataDir = path.resolve(env.DATA_DIR ?? path.join(process.cwd(), 'data'));
  const uploadDir = path.resolve(env.UPLOAD_DIR ?? path.join(dataDir, 'uploads'));
  mkdirSync(uploadDir, { recursive: true });
  return {
    host: env.HOST ?? '0.0.0.0',
    port: numberFrom(env.PORT, 8080, 'PORT'),
    dataDir,
    uploadDir,
    sessionTtlHours: numberFrom(env.SESSION_TTL_HOURS, 24, 'SESSION_TTL_HOURS'),
    maxImageBytes: numberFrom(env.MAX_IMAGE_BYTES, 5 * 1024 * 1024, 'MAX_IMAGE_BYTES'),
    adminUsername,
    adminPassword,
    seedViewerUsername: env.SEED_VIEWER_USERNAME ?? 'test',
    seedViewerPassword: env.SEED_VIEWER_PASSWORD ?? '123',
    nodeEnv,
    secureCookies: booleanFrom(env.SECURE_COOKIES, nodeEnv === 'production'),
  };
};
