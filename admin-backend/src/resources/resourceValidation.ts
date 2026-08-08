import { createHash } from 'node:crypto';

export interface ValidationResult { ok: boolean; errors: Record<string, string>; }
export interface ImageValidation extends ValidationResult { mime?: 'image/png' | 'image/jpeg' | 'image/webp'; extension?: 'png' | 'jpg' | 'webp'; bytes?: number; sha256?: string; }

const MAX_TITLE = 120;
const MAX_BODY = 20_000;
const signatures: Array<{ mime: ImageValidation['mime']; extension: NonNullable<ImageValidation['extension']>; matches: (buffer: Buffer) => boolean }> = [
  { mime: 'image/png', extension: 'png', matches: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  { mime: 'image/jpeg', extension: 'jpg', matches: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/webp', extension: 'webp', matches: (b) => b.length >= 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
];

export const validateResourceText = (input: { title?: string; body?: string }): ValidationResult => {
  const title = input.title?.trim() ?? '';
  const body = input.body ?? '';
  const errors: Record<string, string> = {};
  if (!title) errors.title = 'Title is required';
  else if (title.length > MAX_TITLE) errors.title = `Title must be ${MAX_TITLE} characters or fewer`;
  if (body.length > MAX_BODY) errors.body = `Body must be ${MAX_BODY} characters or fewer`;
  return { ok: Object.keys(errors).length === 0, errors };
};

export const validateImage = (buffer: Buffer, declaredMime: string, filename: string, maxBytes: number): ImageValidation => {
  const errors: Record<string, string> = {};
  if (!buffer.length) errors.image = 'Image cannot be empty';
  if (buffer.length > maxBytes) errors.image = `Image must be ${maxBytes} bytes or fewer`;
  const match = signatures.find((candidate) => candidate.matches(buffer));
  const normalizedMime = declaredMime.toLowerCase();
  const extension = filename.toLowerCase().split('.').pop();
  if (!match) errors.image = 'Image signature is not PNG, JPEG, or WebP';
  else if (match.mime !== normalizedMime) errors.image = 'Image MIME does not match its file signature';
  else if (match.extension !== extension && !(match.extension === 'jpg' && extension === 'jpeg')) errors.image = 'Image extension does not match its file signature';
  return {
    ok: Object.keys(errors).length === 0, errors,
    ...(match && !Object.keys(errors).length ? { mime: match.mime, extension: match.extension, bytes: buffer.length, sha256: createHash('sha256').update(buffer).digest('hex') } : {}),
  };
};
