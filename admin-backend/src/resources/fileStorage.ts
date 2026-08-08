import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { ImageValidation } from './resourceValidation.js';

export interface StoredImage { path: string; relativePath: string; mime: string; size: number; sha256: string; }

export class FileStore {
  constructor(private readonly uploadDir: string) { mkdirSync(uploadDir, { recursive: true }); }

  saveImage(buffer: Buffer, image: ImageValidation): StoredImage {
    if (!image.ok || !image.extension || !image.mime || !image.sha256 || !image.bytes) throw new Error('Cannot store an invalid image');
    const relativePath = `${randomUUID()}.${image.extension}`;
    const filePath = path.resolve(this.uploadDir, relativePath);
    if (!filePath.startsWith(`${path.resolve(this.uploadDir)}${path.sep}`)) throw new Error('Invalid upload path');
    writeFileSync(filePath, buffer, { flag: 'wx' });
    return { path: filePath, relativePath, mime: image.mime, size: image.bytes, sha256: image.sha256 };
  }

  read(relativePath: string): Buffer {
    const root = path.resolve(this.uploadDir);
    const filePath = path.resolve(root, relativePath);
    if (!filePath.startsWith(`${root}${path.sep}`)) throw new Error('Invalid upload path');
    return readFileSync(filePath);
  }

  remove(relativePath: string | null): void {
    if (!relativePath) return;
    const root = path.resolve(this.uploadDir);
    const filePath = path.resolve(root, relativePath);
    if (filePath.startsWith(`${root}${path.sep}`)) { try { unlinkSync(filePath); } catch { /* already removed */ } }
  }
}
