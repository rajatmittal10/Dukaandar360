import type { AuthResponse } from '@ims/shared';
import { useAuth } from '@/features/auth/authStore';

const BASE = (import.meta.env.VITE_API_URL ?? '') + '/api';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string[] | undefined>,
  ) {
    super(message);
  }
}

// If 5 requests fail with 401 at once, we refresh ONCE and all 5 wait for it.
// Without this, 5 parallel refreshes would trip the server's token-reuse check.
let refreshing: Promise<boolean> | null = null;

export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include' });
      if (!res.ok) {
        useAuth.getState().clear();
        return false;
      }
      useAuth.getState().setSession((await res.json()) as AuthResponse);
      return true;
    } catch {
      useAuth.getState().clear();
      return false;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
}

export async function api<T>(path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
  const token = useAuth.getState().accessToken;
  const res = await fetch(`${BASE}${path}`, {
    method: opts.method ?? 'GET',
    credentials: 'include',
    headers: {
      ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  // Access token expired (every 15 min): get a new one silently and retry once.
  if (res.status === 401 && !retried && !path.startsWith('/auth/')) {
    if (await refreshSession()) return api<T>(path, opts, true);
  }

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(
      res.status,
      data?.error?.code ?? 'ERROR',
      data?.error?.message ?? 'Something went wrong',
      data?.error?.fields,
    );
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// Restore the session once when the app loads (cookie -> new access token).
let bootPromise: Promise<boolean> | null = null;
export function bootstrapAuth() {
  bootPromise ??= refreshSession();
  return bootPromise;
}

// ── Files (bill photos) ──
// Photos are private, so they are fetched with the login token like any API call,
// then shown from an in-memory "blob:" address. A plain <img src="/api/..."> could
// not send the token.

async function authedFetch(path: string, init: RequestInit, retried = false): Promise<Response> {
  const token = useAuth.getState().accessToken;
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (res.status === 401 && !retried && (await refreshSession())) return authedFetch(path, init, true);
  return res;
}

async function toApiError(res: Response): Promise<ApiError> {
  const data = await res.json().catch(() => null);
  return new ApiError(res.status, data?.error?.code ?? 'ERROR', data?.error?.message ?? 'Something went wrong', data?.error?.fields);
}

/** Uploads one file as multipart form data under the given field name. */
export async function uploadFile<T>(path: string, field: string, file: File): Promise<T> {
  const form = new FormData();
  form.append(field, file);
  const res = await authedFetch(path, { method: 'POST', body: form });
  if (!res.ok) throw await toApiError(res);
  return (await res.json()) as T;
}

/** Downloads a private file and returns a temporary local URL for <img>/<a>. Revoke it when done. */
export async function fetchFileUrl(path: string): Promise<{ url: string; type: string }> {
  const res = await authedFetch(path, { method: 'GET' });
  if (!res.ok) throw await toApiError(res);
  const blob = await res.blob();
  return { url: URL.createObjectURL(blob), type: blob.type };
}
