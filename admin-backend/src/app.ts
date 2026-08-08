import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import type { AppConfig, DatabasePort } from './types.js';
import { seedUsers } from './db/seed.js';
import { registerAuthDecorations } from './auth/authPlugin.js';
import { registerAuthRoutes } from './routes/authRoutes.js';
import { registerUserRoutes } from './routes/userRoutes.js';
import { registerResourceRoutes } from './routes/resourceRoutes.js';

export interface AppDependencies {
  config: AppConfig;
  db: DatabasePort;
}

export const buildApp = async ({ config, db }: AppDependencies): Promise<FastifyInstance> => {
  const app = Fastify({ logger: config.nodeEnv !== 'test' });
  await app.register(cookie, { hook: 'onRequest' });
  await app.register(multipart, { limits: { fileSize: config.maxImageBytes, files: 1, fields: 4 } });
  seedUsers(db, config);
  registerAuthDecorations(app, db.raw);
  app.get('/health', async () => ({ status: 'ok', storage: 'ready' }));
  registerAuthRoutes(app, db.raw, config);
  registerUserRoutes(app, db.raw);
  registerResourceRoutes(app, db.raw, config);
  app.addHook('onClose', async () => db.close());
  return app;
};
