import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { DatabaseSync } from 'node:sqlite';
import type { AppConfig } from '../types.js';
import { writeAudit } from '../audit/auditLog.js';
import { assertSameOrigin, currentUser, SESSION_COOKIE } from '../auth/guards.js';
import { setSessionCookie } from '../auth/authPlugin.js';
import { createSession, revokeSession } from '../security/sessions.js';
import { verifyPassword } from '../security/passwords.js';

type LoginBody = { username?: string; password?: string };
const failures = new Map<string, { count: number; resetAt: number }>();
const clientKey = (request: FastifyRequest, username: string) => `${request.ip}:${username.toLowerCase()}`;

const canAttempt = (key: string, now: number): boolean => {
  const entry = failures.get(key);
  if (!entry || entry.resetAt <= now) return true;
  return entry.count < 5;
};

const recordFailure = (key: string, now: number): void => {
  const current = failures.get(key);
  if (!current || current.resetAt <= now) failures.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
  else current.count += 1;
};

export const registerAuthRoutes = (app: FastifyInstance, db: DatabaseSync, config: AppConfig): void => {
  app.post<{ Body: LoginBody }>('/api/auth/login', async (request, reply) => {
    const username = request.body?.username?.trim() ?? '';
    const password = request.body?.password ?? '';
    const now = Date.now();
    const key = clientKey(request, username);
    if (!canAttempt(key, now)) {
      await reply.code(429).send({ error: { code: 'LOGIN_RATE_LIMITED', message: 'Too many login attempts' } });
      return;
    }
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as
      | { id: string; username: string; role: 'admin' | 'viewer'; password_hash: string; enabled: number }
      | undefined;
    if (!user || user.enabled !== 1 || !verifyPassword(password, user.password_hash)) {
      recordFailure(key, now);
      writeAudit(db, { action: 'login_rejected', metadata: { username }, ip: request.ip, now });
      await reply.code(401).send({ error: { code: 'INVALID_CREDENTIALS', message: 'Username or password is incorrect' } });
      return;
    }
    failures.delete(key);
    const session = createSession(db, user.id, config.sessionTtlHours, now);
    db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').run(now, now, user.id);
    setSessionCookie(reply, session.token, config.nodeEnv === 'production');
    writeAudit(db, { userId: user.id, action: 'login_success', ip: request.ip, now });
    await reply.send({ user: { id: user.id, username: user.username, role: user.role, enabled: true } });
  });

  app.post('/api/auth/logout', async (request, reply) => {
    if (!await assertSameOrigin(request, reply)) return;
    const user = currentUser(request, db);
    const token = request.cookies[SESSION_COOKIE];
    if (token) revokeSession(db, token);
    if (user) writeAudit(db, { userId: user.id, action: 'logout', ip: request.ip });
    reply.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'strict', secure: config.nodeEnv === 'production', path: '/' });
    await reply.send({ ok: true });
  });

  app.get('/api/auth/me', async (request, reply) => {
    const user = currentUser(request, db);
    if (!user) {
      await reply.code(401).send({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } });
      return;
    }
    await reply.send({ user });
  });
};
