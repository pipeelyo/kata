import type { ApiError, CsrfResponse } from '@repo/contracts';

const BASE = (import.meta.env.VITE_API_URL as string | undefined) || '/api';
const SAFE = new Set(['GET', 'HEAD']);

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

let csrf: Promise<string> | null = null;
const csrfToken = (): Promise<string> => {
  csrf ??= fetch(`${BASE}/auth/csrf`, { credentials: 'include' })
    .then((r) => r.json() as Promise<CsrfResponse>)
    .then((b) => b.csrfToken)
    .catch((e: unknown) => {
      csrf = null; // no cachear un fallo
      throw e;
    });
  return csrf;
};

const send = async (method: string, path: string, body?: unknown): Promise<Response> => {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (!SAFE.has(method)) headers['X-CSRF-Token'] = await csrfToken();
  return fetch(`${BASE}${path}`, {
    method,
    headers,
    credentials: 'include', // las cookies de sesión son httpOnly: el JS nunca ve los tokens
    body: body === undefined ? undefined : JSON.stringify(body),
  });
};

/** Llamada a la API. Renueva la sesión una vez ante un 401 y reintenta un 403 por CSRF caducado. */
export const api = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
  let res = await send(method, path, body);
  if (res.status === 403 && !SAFE.has(method)) {
    csrf = null;
    res = await send(method, path, body);
  }
  if (res.status === 401 && !path.startsWith('/auth/')) {
    if ((await send('POST', '/auth/refresh')).ok) res = await send(method, path, body);
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as Partial<ApiError>;
    throw new ApiRequestError(res.status, err.message ?? res.statusText, err.code);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
};

/** Solo para tests: olvida el token CSRF cacheado. */
export const resetCsrfForTests = (): void => {
  csrf = null;
};
