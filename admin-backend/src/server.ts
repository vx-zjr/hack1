import { loadConfig } from './config.js';
import { initializeDatabase } from './db/database.js';
import { buildApp } from './app.js';

const config = loadConfig();
const db = initializeDatabase(config);
const app = await buildApp({ config, db });
await app.listen({ host: config.host, port: config.port });
