import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { AuditEvent } from '../types.js';

export const writeAudit = (db: DatabaseSync, event: AuditEvent): void => {
  db.prepare(`INSERT INTO audit_logs (id, user_id, action, resource_id, metadata_json, ip, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    randomUUID(), event.userId ?? null, event.action, event.resourceId ?? null,
    JSON.stringify(event.metadata ?? {}), event.ip ?? null, event.now ?? Date.now(),
  );
};

export const listAuditLogs = (db: DatabaseSync, limit = 100) => db.prepare(`
  SELECT id, user_id, action, resource_id, metadata_json, ip, created_at
  FROM audit_logs ORDER BY created_at DESC LIMIT ?`).all(Math.min(Math.max(limit, 1), 500));
