export interface ApiErrorShape { error: { code: string; message: string; details?: Record<string, string> } }
export class ApiError extends Error {
  constructor(public readonly code: string, message: string, public readonly details?: Record<string, string>) { super(message); }
}

export interface User { id: string; username: string; role: 'admin' | 'viewer'; enabled: boolean; }
export interface Resource { id: string; title: string; body: string; imageMime: string | null; imageSize: number | null; publicationStatus: 'draft' | 'published' | 'archived'; }

export const apiFetch = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const response = await fetch(path, { ...init, credentials: 'include', headers: { ...(init.body instanceof FormData ? {} : { 'content-type': 'application/json' }), ...(init.headers ?? {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const failure = data as ApiErrorShape;
    throw new ApiError(failure.error?.code ?? 'REQUEST_FAILED', failure.error?.message ?? 'Request failed', failure.error?.details);
  }
  return data as T;
};
