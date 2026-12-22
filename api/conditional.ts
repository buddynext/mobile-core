/**
 * Conditional GET: revalidate a resource with its ETag instead of downloading it again.
 *
 * The kit's one ETag implementation (KIT-PLAN rule). 1.6.0 uses it for `/app/config`;
 * 1.8.0's list revalidation extends it rather than writing a second one.
 *
 * MEMORY ONLY, never disk. A 304 still means the server was asked and answered "unchanged"
 * this time, so a licence that lapsed changes the body, changes the ETag and comes back as
 * a 200. A body on disk would outlive the licence; a body in memory dies with the process.
 */

import { AxiosHeaders, type AxiosInstance, type AxiosResponse, type InternalAxiosRequestConfig, type RawAxiosHeaders } from 'axios';

import { getAuthHeader, getCredentialSiteUrl } from '../session/sessionStore';

interface Entry {
  etag: string;
  body: unknown;
}

/** Per-URL store of the last ETag and the body it named. */
export interface ConditionalCache {
  get(url: string): Entry | undefined;
  set(url: string, entry: Entry): void;
  delete(url: string): void;
  clear(): void;
}

export function createConditionalCache(): ConditionalCache {
  return new Map<string, Entry>();
}

/**
 * A throwaway query param that makes a request miss the OS/browser HTTP cache. Gate checks
 * (`/app/config` sends `max-age=3600`) must see the site's state now, not an hour ago. A
 * param, not a `Cache-Control` request header, so web builds avoid a CORS preflight.
 */
export function noCacheParams(): { _: number } {
  return { _: Date.now() };
}

export type ConditionalResult =
  /** The server answered. `status` is the real status, except a 304 reports 200 with the kept body. */
  | {
      ok: true;
      status: number;
      body: unknown;
      revalidated: boolean;
      /** The response's HTTP `Date` header as UTC ISO, or null. The server's clock on a 304 too. */
      date: string | null;
    }
  /** No usable answer: transport error, or a 304 for a body this process never saw. */
  | { ok: false };

function headerValue(headers: unknown, name: string): string | null {
  if (!headers || typeof headers !== 'object') {
    return null;
  }
  // AxiosHeaders exposes get(); a plain object (test adapters, older axios) is lower-cased.
  const bag = headers as { get?: (n: string) => unknown } & Record<string, unknown>;
  const value = typeof bag.get === 'function' ? bag.get(name) : bag[name.toLowerCase()];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function httpDate(headers: unknown): string | null {
  const raw = headerValue(headers, 'date');
  const ms = raw ? Date.parse(raw) : NaN;
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/**
 * GET `url`, sending `If-None-Match` when this process has seen an ETag for it.
 *
 * Never throws. The client should not throw on status (`validateStatus: () => true`): a 4xx
 * is an answer the caller judges. Only 2xx bodies are remembered.
 */
export async function conditionalGet(
  http: AxiosInstance,
  url: string,
  cache: ConditionalCache
): Promise<ConditionalResult> {
  const known = cache.get(url);
  try {
    const response = await http.get(url, {
      headers: known ? { 'If-None-Match': known.etag } : undefined,
      params: noCacheParams(),
    });

    const date = httpDate(response.headers);
    if (response.status === 304) {
      return known ? { ok: true, status: 200, body: known.body, revalidated: true, date } : { ok: false };
    }

    const etag = headerValue(response.headers, 'etag');
    if (response.status >= 200 && response.status < 300 && etag) {
      cache.set(url, { etag, body: response.data });
    } else {
      cache.delete(url);
    }
    return { ok: true, status: response.status, body: response.data, revalidated: false, date };
  } catch {
    return { ok: false };
  }
}

// ── 1.8.0: conditional GET on any client (K8-4) ──────────────────────────────────


declare module 'axios' {
  interface AxiosRequestConfig {
    /** Set by `withConditional` on a request it made conditional. */
    conditionalKey?: string;
  }
}

interface Validated {
  etag: string | null;
  lastModified: string | null;
  body: unknown;
  headers: AxiosResponse['headers'];
}

export interface ConditionalHandle {
  /** Forget every validator and body (sign-out, site switch). */
  clear(): void;
  /** Remove the interceptors. */
  eject(): void;
  readonly size: number;
}

const attached = new WeakMap<AxiosInstance, ConditionalHandle>();
const live = new Set<ConditionalHandle>();

/** Forget every client's kept bodies. `signOutSite` and `switchSite` call it (1.8.0). */
export function clearConditionalCaches(): void {
  live.forEach((handle) => handle.clear());
}

/** Who is asking, read at request time from the session (not from the request's headers). */
function sessionIdentity(): string {
  return `${getCredentialSiteUrl() ?? ''}|${getAuthHeader() ?? ''}`;
}

function stableParams(params: unknown): string {
  if (!params || typeof params !== 'object') {
    return '';
  }
  return JSON.stringify(Object.keys(params as object).sort().map((k) => [k, (params as Record<string, unknown>)[k]]));
}

/**
 * Make an axios client revalidate its GETs (1.8.0). A GET whose last answer carried an ETag
 * or Last-Modified is sent with `If-None-Match` / `If-Modified-Since`; a 304 comes back to
 * the caller as a 200 with the kept body. A request is made conditional only when a body is
 * kept for it, so a 304 can always be answered.
 *
 * Kept in memory only (see the top of this file), in an LRU of `maxEntries`, and keyed by
 * method, full URL, params AND the Authorization header, so one member's kept body is never
 * handed to another. Attaching twice returns the first handle.
 */
export function withConditional(
  http: AxiosInstance,
  {
    maxEntries = 200,
    identity = sessionIdentity,
  }: {
    maxEntries?: number;
    /**
     * Who the request is for, read when it is sent. Interceptors added after the registry's
     * auth step run BEFORE it, so the request's own Authorization is not set yet; the
     * default reads the live session instead (credential site and header).
     */
    identity?: () => string;
  } = {}
): ConditionalHandle {
  const existing = attached.get(http);
  if (existing) {
    return existing;
  }
  const store = new Map<string, Validated>();

  const keyOf = (config: InternalAxiosRequestConfig): string => {
    const auth = config.headers?.get?.('Authorization') ?? '';
    return [http.getUri({ ...config, params: undefined }), stableParams(config.params), identity(), String(auth)].join('|');
  };

  const requestId = http.interceptors.request.use((config) => {
    if ((config.method ?? 'get').toLowerCase() !== 'get') {
      return config;
    }
    const key = keyOf(config);
    config.conditionalKey = key;
    const kept = store.get(key);
    if (kept) {
      if (kept.etag) {
        config.headers.set('If-None-Match', kept.etag);
      }
      if (kept.lastModified) {
        config.headers.set('If-Modified-Since', kept.lastModified);
      }
    }
    return config;
  });

  const remember = (response: AxiosResponse): AxiosResponse => {
    const key = response.config?.conditionalKey;
    if (!key) {
      return response;
    }
    if (response.status === 304) {
      const kept = store.get(key);
      if (kept) {
        store.delete(key);
        store.set(key, kept); // most recently used
        // A 304 carries few headers: totals and cursors come from the kept answer, the rest from this one.
        const headers = AxiosHeaders.concat(kept.headers as RawAxiosHeaders, response.headers as RawAxiosHeaders);
        return { ...response, status: 200, statusText: 'OK', headers, data: kept.body };
      }
      return response;
    }
    const etag = headerValue(response.headers, 'etag');
    const lastModified = headerValue(response.headers, 'last-modified');
    store.delete(key);
    if (response.status >= 200 && response.status < 300 && (etag || lastModified)) {
      store.set(key, { etag, lastModified, body: response.data, headers: response.headers });
      while (store.size > maxEntries) {
        store.delete(store.keys().next().value as string);
      }
    }
    return response;
  };

  const responseId = http.interceptors.response.use(remember, (error: { response?: AxiosResponse }) => {
    // Axios rejects a 304 by default (not 2xx): answer it from the kept body.
    if (error?.response?.status === 304 && error.response.config?.conditionalKey && store.has(error.response.config.conditionalKey)) {
      return remember(error.response);
    }
    return Promise.reject(error);
  });

  const handle: ConditionalHandle = {
    clear: () => store.clear(),
    eject: () => {
      http.interceptors.request.eject(requestId);
      http.interceptors.response.eject(responseId);
      attached.delete(http);
      live.delete(handle);
    },
    get size() {
      return store.size;
    },
  };
  attached.set(http, handle);
  live.add(handle);
  return handle;
}
