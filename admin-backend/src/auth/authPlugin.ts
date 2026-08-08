import type { FastifyInstance } from 'fastify';
import type { DatabaseSync } from 'node:sqlite';
import { SESSION_COOKIE } from './guards.js';

export const registerAuthDecorations = (app: FastifyInstance, db: DatabaseSync): void => {
  app.decorateRequest('authUser', null);
  app.decorate('authDb', db);
};

declare module 'fastify' {
  interface FastifyInstance {
    authDb: DatabaseSync;
  }
}

export const setSessionCookie = (reply: { setCookie: (name: string, value: string, options: Record<string, unknown>) => unknown }, token: string, secure: boolean) => {
  reply.setCookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'strict', secure, path: '/', maxAge: 24 * 60 * 60 });
};
