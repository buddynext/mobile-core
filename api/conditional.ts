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

import type { AxiosInstance } from 'axios';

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
