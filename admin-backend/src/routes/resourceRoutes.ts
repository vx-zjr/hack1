import type { FastifyInstance } from 'fastify';
import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { FileStore } from '../resources/fileStorage.js';
import { validateImage, validateResourceText } from '../resources/resourceValidation.js';
import { assertSameOrigin, requireRole, requireSession } from '../auth/guards.js';
import { writeAudit } from '../audit/auditLog.js';
import type { AppConfig, ResourceRow } from '../types.js';

const error = (code: string, message: string, details?: unknown) => ({ error: { code, message, ...(details ? { details } : {}) } });
const publicResource = (row: ResourceRow) => ({ id: row.id, title: row.title, body: row.body, imageMime: row.image_mime, imageSize: row.image_size, publicationStatus: row.publication_status, createdAt: row.created_at, updatedAt: row.updated_at, publishedAt: row.published_at });

const readMultipart = async (request: { parts: () => AsyncIterable<any> }) => {
  const fields: Record<string, string> = {};
  let image: { buffer: Buffer; filename: string; mimetype: string } | undefined;
  for await (const part of request.parts()) {
    if (part.type === 'file') image = { buffer: await part.toBuffer(), filename: part.filename, mimetype: part.mimetype };
    else fields[part.fieldname] = String(part.value ?? '');
  }
  return { fields, image };
};

export const registerResourceRoutes = (app: FastifyInstance, db: DatabaseSync, config: AppConfig): void => {
  const store = new FileStore(config.uploadDir);
  app.get<{ Querystring: { status?: string } }>('/api/resources', { preHandler: requireSession(db) }, async (request, reply) => {
    const isAdmin = request.authUser?.role === 'admin';
    const status = isAdmin && ['draft', 'published', 'archived'].includes(request.query.status ?? '') ? request.query.status : 'published';
    const rows = db.prepare('SELECT * FROM resources WHERE publication_status = ? ORDER BY updated_at DESC').all(status ?? 'published') as unknown as ResourceRow[];
    await reply.send({ resources: rows.map(publicResource) });
  });

  app.get<{ Params: { id: string } }>('/api/resources/:id', { preHandler: requireSession(db) }, async (request, reply) => {
    const row = db.prepare('SELECT * FROM resources WHERE id = ?').get(request.params.id) as ResourceRow | undefined;
    if (!row || (request.authUser?.role !== 'admin' && row.publication_status !== 'published')) { await reply.code(404).send(error('NOT_FOUND', 'Resource not found')); return; }
    await reply.send({ resource: publicResource(row) });
  });

  app.post('/api/resources', { preHandler: requireRole(db, 'admin') }, async (request, reply) => {
    if (!await assertSameOrigin(request, reply)) return;
    const { fields, image } = await readMultipart(request);
    const text = validateResourceText({ title: fields.title, body: fields.body });
    if (!text.ok && !image) { await reply.code(400).send(error('VALIDATION_ERROR', 'Resource fields are invalid', text.errors)); return; }
    let imageValidation = image ? validateImage(image.buffer, image.mimetype, image.filename, config.maxImageBytes) : null;
    if (imageValidation && !imageValidation.ok) { await reply.code(400).send(error('VALIDATION_ERROR', 'Image is invalid', imageValidation.errors)); return; }
    if (!text.ok) { await reply.code(400).send(error('VALIDATION_ERROR', 'Resource fields are invalid', text.errors)); return; }
    if (imageValidation?.sha256) {
      const duplicate = db.prepare('SELECT id FROM resources WHERE sha256 = ?').get(imageValidation.sha256);
      if (duplicate) { await reply.code(409).send(error('DUPLICATE_IMAGE', 'An image with this content already exists')); return; }
    }
    const now = Date.now(); const id = randomUUID(); let stored: ReturnType<FileStore['saveImage']> | undefined;
    try {
      if (image && imageValidation) stored = store.saveImage(image.buffer, imageValidation);
      db.exec('BEGIN');
      db.prepare(`INSERT INTO resources (id, title, body, image_path, image_mime, image_size, sha256, validation_status, publication_status, created_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`).run(id, fields.title?.trim() ?? '', fields.body ?? '', stored?.relativePath ?? null, stored?.mime ?? null, stored?.size ?? null, stored?.sha256 ?? null, image ? 'valid' : 'valid', request.authUser!.id, now, now);
      writeAudit(db, { userId: request.authUser?.id, action: 'resource_created', resourceId: id, ip: request.ip, now });
      db.exec('COMMIT');
    } catch (cause) {
      try { db.exec('ROLLBACK'); } catch { /* no active transaction */ }
      if (stored) store.remove(stored.relativePath);
      throw cause;
    }
    await reply.code(201).send({ resource: { id, publicationStatus: 'draft' } });
  });

  app.patch<{ Params: { id: string }; Body: { title?: string; body?: string } }>('/api/resources/:id', { preHandler: requireRole(db, 'admin') }, async (request, reply) => {
    if (!await assertSameOrigin(request, reply)) return;
    const row = db.prepare('SELECT * FROM resources WHERE id = ?').get(request.params.id) as ResourceRow | undefined;
    if (!row) { await reply.code(404).send(error('NOT_FOUND', 'Resource not found')); return; }
    const text = validateResourceText({ title: request.body?.title ?? row.title, body: request.body?.body ?? row.body });
    if (!text.ok) { await reply.code(400).send(error('VALIDATION_ERROR', 'Resource fields are invalid', text.errors)); return; }
    const now = Date.now();
    db.prepare('UPDATE resources SET title = ?, body = ?, updated_at = ?, validation_status = ? WHERE id = ?').run(request.body?.title?.trim() ?? row.title, request.body?.body ?? row.body, now, 'valid', row.id);
    writeAudit(db, { userId: request.authUser?.id, action: 'resource_updated', resourceId: row.id, ip: request.ip, now });
    await reply.send({ ok: true });
  });

  app.post<{ Params: { id: string } }>('/api/resources/:id/publish', { preHandler: requireRole(db, 'admin') }, async (request, reply) => {
    if (!await assertSameOrigin(request, reply)) return;
    const row = db.prepare('SELECT * FROM resources WHERE id = ?').get(request.params.id) as ResourceRow | undefined;
    if (!row) { await reply.code(404).send(error('NOT_FOUND', 'Resource not found')); return; }
    if (row.validation_status !== 'valid' || (!row.body.trim() && !row.image_path)) { await reply.code(400).send(error('NOT_READY', 'Resource must contain valid text or an image')); return; }
    const now = Date.now();
    db.prepare("UPDATE resources SET publication_status = 'published', published_at = ?, updated_at = ? WHERE id = ?").run(now, now, row.id);
    writeAudit(db, { userId: request.authUser?.id, action: 'resource_published', resourceId: row.id, ip: request.ip, now });
    await reply.send({ ok: true });
  });

  app.post<{ Params: { id: string } }>('/api/resources/:id/archive', { preHandler: requireRole(db, 'admin') }, async (request, reply) => {
    if (!await assertSameOrigin(request, reply)) return;
    const row = db.prepare('SELECT id FROM resources WHERE id = ?').get(request.params.id) as { id: string } | undefined;
    if (!row) { await reply.code(404).send(error('NOT_FOUND', 'Resource not found')); return; }
    const now = Date.now(); db.prepare("UPDATE resources SET publication_status = 'archived', updated_at = ? WHERE id = ?").run(now, row.id);
    writeAudit(db, { userId: request.authUser?.id, action: 'resource_archived', resourceId: row.id, ip: request.ip, now });
    await reply.send({ ok: true });
  });

  app.get<{ Params: { id: string } }>('/api/resources/:id/download', { preHandler: requireSession(db) }, async (request, reply) => {
    const row = db.prepare('SELECT * FROM resources WHERE id = ?').get(request.params.id) as ResourceRow | undefined;
    if (!row || (request.authUser?.role !== 'admin' && row.publication_status !== 'published')) { await reply.code(404).send(error('NOT_FOUND', 'Resource not found')); return; }
    if (!row.image_path || !row.image_mime) { await reply.code(404).send(error('NO_FILE', 'Resource has no downloadable image')); return; }
    let buffer: Buffer;
    try { buffer = store.read(row.image_path); } catch { await reply.code(404).send(error('FILE_MISSING', 'Stored file is unavailable')); return; }
    writeAudit(db, { userId: request.authUser?.id, action: 'resource_downloaded', resourceId: row.id, ip: request.ip });
    reply.header('content-disposition', `attachment; filename="${row.id}.${row.image_path.split('.').pop()}"`);
    await reply.type(row.image_mime).send(buffer);
  });
};
