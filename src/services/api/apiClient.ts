import {
  clearSessionTokens,
  loadSessionTokens,
  saveSessionTokens,
} from './tokenStorage';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly payload?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return 'http://localhost:3001/api/v1';
}

export function isBackendApiEnabled(): boolean {
  return process.env.EXPO_PUBLIC_USE_BACKEND_API === 'true';
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  idempotencyKey?: string;
  signal?: AbortSignal;
  skipAuth?: boolean;
}

export class TransportError extends Error {}

async function requestWithDeadline(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const original = init.signal;
  if (original?.aborted) cancel();
  original?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, 25000);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (original?.aborted) throw error;
    throw new TransportError('Server unreachable. Check the company network.');
  } finally {
    clearTimeout(timer);
    original?.removeEventListener('abort', cancel);
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function attemptTokenRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const tokens = await loadSessionTokens();
      if (!tokens?.refreshToken) return null;
      const res = await requestWithDeadline(`${getApiBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
      });
      if ((await loadSessionTokens())?.refreshToken !== tokens.refreshToken) return null;
      if (!res.ok) {
        if (![400, 401, 403].includes(res.status)) throw new ApiError(res.status, 'Session refresh unavailable.');
        await clearSessionTokens();
        return null;
      }
      const data = (await res.json()) as {
        accessToken: string;
        refreshToken: string;
      };
      await saveSessionTokens({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      });
      return data.accessToken;
    } catch (error) {
      if (error instanceof TransportError || error instanceof ApiError) throw error;
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const url = `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  if (!options.skipAuth) {
    const tokens = await loadSessionTokens();
    if (tokens?.accessToken) {
      headers.Authorization = `Bearer ${tokens.accessToken}`;
    }
  }

  const doFetch = (reqHeaders: Record<string, string>) =>
    requestWithDeadline(url, {
      method: options.method ?? 'GET',
      headers: reqHeaders,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });

  let response = await doFetch(headers);

  if (response.status === 401 && !options.skipAuth) {
    const current = await loadSessionTokens();
    if (!current || headers.Authorization !== `Bearer ${current.accessToken}`) {
      throw new ApiError(401, 'Session changed. Please retry.');
    }
    const newAccessToken = await attemptTokenRefresh();
    if (newAccessToken) {
      headers.Authorization = `Bearer ${newAccessToken}`;
      response = await doFetch(headers);
    }
  }

  const text = await response.text();
  const parsed = text ? safeJsonParse(text) : null;

  if (!response.ok) {
    const msg =
      parsed && typeof parsed === 'object' && 'message' in parsed
        ? String((parsed as { message: unknown }).message)
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, msg, parsed);
  }

  return parsed as T;
}

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
