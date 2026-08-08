import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { DatabaseSync } from 'node:sqlite';
import { hashPassword } from '../security/passwords.js';
import { assertSameOrigin, requireRole, safeUser } from '../auth/guards.js';
import { writeAudit, listAuditLogs } from '../audit/auditLog.js';

type UserBody = { username?: string; password?: string; role?: 'admin' | 'viewer'; enabled?: boolean };
const error = (code: string, message: string, details?: unknown) => ({ error: { code, message, ...(details ? { details } : {}) } });

export const registerUserRoutes = (app: FastifyInstance, db: DatabaseSync): void => {
  app.get('/api/users', { preHandler: requireRole(db, 'admin') }, async (request, reply) => {
    const rows = db.prepare('SELECT id, username, role, enabled, created_at, updated_at, last_login_at FROM users ORDER BY username').all();
    await reply.send({ users: rows.map((row) => safeUser(row as never)) });
  });

  app.post<{ Body: UserBody }>('/api/users', { preHandler: requireRole(db, 'admin') }, async (request, reply) => {
    if (!await assertSameOrigin(request, reply)) return;
    const username = request.body?.username?.trim() ?? '';
    const password = request.body?.password ?? '';
    const role = request.body?.role ?? 'viewer';
    if (!/^[a-zA-Z0-9._-]{2,64}$/.test(username) || password.length < 8 || !['admin', 'viewer'].includes(role)) {
      await reply.code(400).send(error('VALIDATION_ERROR', 'Username, password, and role are invalid'));
      return;
    }
    const now = Date.now();
    try {
      const id = randomUUID();
      db.prepare(`INSERT INTO users (id, username, role, password_hash, enabled, created_at, updated_at)
        VALUES (?, ?, ?, ?, 1, ?, ?)`).run(id, username, role, hashPassword(password), now, now);
      writeAudit(db, { userId: request.authUser?.id, action: 'user_created', metadata: { username, role }, ip: request.ip, now });
      await reply.code(201).send({ id, username, role, enabled: true });
    } catch (cause) {
      if (String(cause).includes('UNIQUE')) await reply.code(409).send(error('USERNAME_TAKEN', 'Username already exists'));
      else throw cause;
    }
  });

  app.patch<{ Params: { id: string }; Body: UserBody }>('/api/users/:id', { preHandler: requireRole(db, 'admin') }, async (request, reply) => {
    if (!await assertSameOrigin(request, reply)) return;
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(request.params.id) as { id: string; role: 'admin' | 'viewer'; enabled: number } | undefined;
    if (!target) { await reply.code(404).send(error('NOT_FOUND', 'User not found')); return; }
    const nextRole = request.body?.role ?? target.role;
    const nextEnabled = request.body?.enabled === undefined ? target.enabled : request.body.enabled ? 1 : 0;
    if (!['admin', 'viewer'].includes(nextRole)) { await reply.code(400).send(error('VALIDATION_ERROR', 'Role is invalid')); return; }
    if (target.role === 'admin' && (nextRole !== 'admin' || nextEnabled === 0)) {
      const count = (db.prepare('SELECT count(*) AS count FROM users WHERE role = ? AND enabled = 1').get('admin') as { count: number }).count;
      if (count <= 1) { await reply.code(409).send(error('LAST_ADMIN', 'At least one enabled administrator is required')); return; }
    }
    const now = Date.now();
    db.prepare('UPDATE users SET role = ?, enabled = ?, password_hash = COALESCE(?, password_hash), updated_at = ? WHERE id = ?')
      .run(nextRole, nextEnabled, request.body?.password ? hashPassword(request.body.password) : null, now, target.id);
    writeAudit(db, { userId: request.authUser?.id, action: 'user_updated', metadata: { targetUserId: target.id, role: nextRole, enabled: nextEnabled === 1 }, ip: request.ip, now });
    await reply.send({ ok: true });
  });

  app.get('/api/audit-logs', { preHandler: requireRole(db, 'admin') }, async (_request, reply) => {
    const rows = listAuditLogs(db);
    await reply.send({ logs: rows });
  });
};
