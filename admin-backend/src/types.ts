import type { DatabaseSync } from 'node:sqlite';

export type Role = 'admin' | 'viewer';
export type PublicationStatus = 'draft' | 'published' | 'archived';

export interface AppConfig {
  host: string;
  port: number;
  dataDir: string;
  uploadDir: string;
  sessionTtlHours: number;
  maxImageBytes: number;
  adminUsername: string;
  adminPassword: string;
  seedViewerUsername: string;
  seedViewerPassword: string;
  nodeEnv: string;
  secureCookies: boolean;
}

export interface UserRow {
  id: string;
  username: string;
  role: Role;
  password_hash: string;
  enabled: number;
  created_at: number;
  updated_at: number;
  last_login_at: number | null;
}

export interface SessionRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: number;
  created_at: number;
  last_seen_at: number;
  revoked_at: number | null;
}

export interface ResourceRow {
  id: string;
  title: string;
  body: string;
  image_path: string | null;
  image_mime: string | null;
  image_size: number | null;
  sha256: string | null;
  validation_status: 'pending' | 'valid' | 'invalid';
  publication_status: PublicationStatus;
  created_by: string;
  created_at: number;
  updated_at: number;
  published_at: number | null;
}

export interface AuditEvent {
  userId?: string | null;
  action: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  now?: number;
}

export interface SessionUser {
  id: string;
  username: string;
  role: Role;
  enabled: true;
}

export interface DatabasePort {
  raw: DatabaseSync;
  close(): void;
}
