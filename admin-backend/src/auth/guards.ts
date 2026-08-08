import type { FastifyReply, FastifyRequest } from 'fastify';
import type { DatabaseSync } from 'node:sqlite';
import type { Role, SessionUser } from '../types.js';
import { readSession } from '../security/sessions.js';

export const SESSION_COOKIE = 'sek_admin_session';

declare module 'fastify' {
  interface FastifyRequest {
    authUser: SessionUser | null;
  }
}

export const currentUser = (request: FastifyRequest, db: DatabaseSync): SessionUser | null => {
  const token = request.cookies[SESSION_COOKIE];
  return token ? readSession(db, token) : null;
};

export const requireSession = (db: DatabaseSync) => async (request: FastifyRequest, reply: FastifyReply): Promise<SessionUser | undefined> => {
  const user = currentUser(request, db);
  request.authUser = user;
  if (!user) {
    await reply.code(401).send({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } });
    return undefined;
  }
  return user;
};

export const requireRole = (db: DatabaseSync, role: Role) => async (request: FastifyRequest, reply: FastifyReply): Promise<SessionUser | undefined> => {
  const user = await requireSession(db)(request, reply);
  if (!user) return undefined;
  if (user.role !== role) {
    await reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Administrator permission required' } });
    return undefined;
  }
  return user;
};

export const assertSameOrigin = async (request: FastifyRequest, reply: FastifyReply): Promise<boolean> => {
  const origin = request.headers.origin;
  if (!origin) return true;
  const protocol = (request.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0] ?? 'http';
  const expected = `${protocol}://${request.headers.host}`;
  if (origin !== expected) {
    await reply.code(403).send({ error: { code: 'BAD_ORIGIN', message: 'Request origin is not allowed' } });
    return false;
  }
  return true;
};

export const safeUser = (user: { id: string; username: string; role: Role; enabled: number; created_at: number; updated_at: number; last_login_at: number | null }) => ({
  id: user.id, username: user.username, role: user.role, enabled: user.enabled === 1,
  createdAt: user.created_at, updatedAt: user.updated_at, lastLoginAt: user.last_login_at,
});
