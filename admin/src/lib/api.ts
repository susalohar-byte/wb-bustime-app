/**
 * Tiny typed client for the WB BusTime Cloudflare Worker REST API.
 *
 * Base URL: `VITE_API_URL` (optional). Defaults to same-origin (''), so the build served by the
 * Worker calls `/api/...` directly, and `npm run dev` goes through the Vite proxy (see vite.config.ts).
 */

export const API_BASE = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '');

const TOKEN_KEY = 'wb-bustime-admin-token';

/** Error thrown for any failed request; `message` is the server's `error` text when available. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable (private mode etc.) — session lasts until reload */
  }
  memToken = token;
}

// In-memory fallback for when localStorage is unavailable.
let memToken: string | null = null;
const currentToken = () => getToken() ?? memToken;

let unauthorizedHandler: (() => void) | null = null;

/** Called whenever an authenticated request comes back 401 (token missing/expired). */
export function onUnauthorized(fn: (() => void) | null): void {
  unauthorizedHandler = fn;
}

type Query = Record<string, string | number | boolean | null | undefined>;

/** Build `?a=1&b=2`, skipping empty values. */
export function qs(params: Query): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : '';
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = currentToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'Network error — could not reach the API. Check your connection (and VITE_API_URL if set).');
  }

  const text = await res.text();
  let data: unknown = null;
  let isJson = false;
  if (text) {
    try {
      data = JSON.parse(text);
      isJson = true;
    } catch {
      /* not JSON */
    }
  }

  if (!res.ok) {
    const msg = (isJson && (data as { error?: unknown } | null)?.error) || `Request failed (HTTP ${res.status})`;
    if (res.status === 401 && !path.startsWith('/api/admin/login')) {
      setToken(null);
      unauthorizedHandler?.();
    }
    throw new ApiError(res.status, String(msg));
  }
  if (text && !isJson) throw new ApiError(res.status, 'Unexpected (non-JSON) response from the API — check VITE_API_URL.');
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  del: <T = { ok: boolean }>(path: string) => request<T>('DELETE', path),
};
