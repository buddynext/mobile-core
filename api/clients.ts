/**
 * The namespace client registry — one Authorization source, N base URLs.
 *
 * ARCHITECTURE.md "Networking". Every REST namespace the app talks to
 * (`buddynext/v1`, `buddynext-pro/v1`, `mvs/v1`, `mvs-pro/v1`, `jetonomy/v1`, ...) gets
 * its own axios instance with its own base URL, but they all read the SAME credential,
 * and they read it at REQUEST time.
 *
 * WHY REQUEST-TIME AUTH IS THE WHOLE POINT. If the Authorization header were baked into
 * the instance at construction, a sign-in (or a site switch, or a credential refresh)
 * mid-session would apply only to clients built afterwards — every already-created client
 * would keep sending the old header, or none. Reading the credential inside a request
 * interceptor means the NEXT call on every existing instance picks up the new credential
 * with nothing rebuilt. The shipped apps that baked it in had to tear down and recreate
 * their client on every auth change; this does not.
 *
 * THE SITE. With `siteUrl` the base URL is fixed for the registry's life, so a site switch
 * gets a fresh registry. With `getSiteUrl` (1.7.0) the site is read late too, like the
 * credential, so one registry built at import time follows the site picker.
 */

import axios, { type AxiosInstance } from 'axios';

import { getCredentialSiteUrl as storeCredentialSiteUrl } from '../session/sessionStore';
import { createUnauthorizedLatch, attachUnauthorizedHandler } from '../session/unauthorized';
import { normalizeSiteUrl } from './siteKey';

/**
 * Reads the current Application Password header, or null when signed out.
 *
 * Returns the FULL header value — `Basic base64(user:app_password)` — not the raw
 * credential. Assembling it is the auth layer's job (it owns the base64 and the
 * space-to-plus decoding); this registry only decides whether and when to attach it, and
 * never sees the password itself.
 */
export type AuthHeaderSource = () => string | null;

export interface ClientRegistry {
  /** The axios instance for `namespace`, memoised. Same namespace -> same instance. */
  getClient(namespace: string): AxiosInstance;
  /** The site this registry talks to, normalised. */
  readonly siteUrl: string;
}

export interface ClientRegistryOptions {
  /** The site, fixed for the registry's life. Give this or `getSiteUrl`. */
  siteUrl?: string;
  /**
   * Read the site at REQUEST time (1.7.0), like the credential, so one registry follows a
   * site switch. When given it wins over `siteUrl`.
   */
  getSiteUrl?: () => string;
  /**
   * Called once per credential when a request that carried it comes back 401 (1.7.0): clear
   * the credential and go to sign-in. Requests with `skipUnauthorized: true` are ignored.
   */
  onUnauthorized?: () => void | Promise<void>;
  /** Read at REQUEST time on every call. Never captured at build time. */
  getAuthHeader: AuthHeaderSource;
  /**
   * The site the credential was issued for (1.7.0), read at request time. The header is sent
   * only when it equals the request's site, so a credential never reaches another site.
   * Defaults to the session store's `credentialSiteUrl` when `getSiteUrl` is given; with a
   * fixed `siteUrl` and no source, the header is sent as in 1.6.
   */
  getCredentialSiteUrl?: () => string | null;
  /**
   * Per-request timeout in ms. A mobile network stalls; a request with no ceiling hangs a
   * screen's loading state forever. Defaults to 20s.
   */
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 20_000;

/** `${site}/wp-json/${namespace}` with exactly one slash at each seam. */
function baseUrlFor(normalizedSite: string, namespace: string): string {
  const ns = namespace.replace(/^\/+|\/+$/g, '');
  return `${normalizedSite}/wp-json/${ns}`;
}

/** False when the request names an absolute URL on another origin, or a baseURL off the site. */
function targetsSite(config: { url?: string; baseURL?: string }, site: string): boolean {
  const target = /^[a-z][a-z0-9+.-]*:\/\//i.test(config.url ?? '') ? config.url ?? '' : config.baseURL ?? '';
  return target === site || target.startsWith(`${site}/`);
}

export function createClientRegistry({
  siteUrl = '',
  getSiteUrl,
  getAuthHeader,
  getCredentialSiteUrl = getSiteUrl ? storeCredentialSiteUrl : undefined,
  onUnauthorized,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: ClientRegistryOptions): ClientRegistry {
  const normalizedSite = normalizeSiteUrl(siteUrl);
  const cache = new Map<string, AxiosInstance>();
  const latch = onUnauthorized ? createUnauthorizedLatch({ onUnauthorized }) : null;

  const build = (namespace: string): AxiosInstance => {
    const instance = axios.create({
      baseURL: baseUrlFor(normalizedSite, namespace),
      timeout: timeoutMs,
      headers: { Accept: 'application/json' },
    });

    instance.interceptors.request.use((config) => {
      const site = getSiteUrl ? normalizeSiteUrl(getSiteUrl()) : normalizedSite;
      if (getSiteUrl) {
        config.baseURL = baseUrlFor(site, namespace);
      }
      // The late read. Evaluated now, on this request, not when the instance was made.
      // A credential goes only to the site it was issued for.
      const credentialSite = getCredentialSiteUrl ? getCredentialSiteUrl() : site;
      const sameSite = credentialSite !== null && normalizeSiteUrl(credentialSite) === site && targetsSite(config, site);
      const header = sameSite ? getAuthHeader() : null;
      if (header) {
        config.headers.set('Authorization', header);
      } else {
        // Signed out, or a public call. Make sure a header left over from a prior
        // interceptor pass cannot linger — every request re-decides from scratch.
        config.headers.delete('Authorization');
      }
      return config;
    });

    if (latch) {
      attachUnauthorizedHandler(instance, latch);
    }

    return instance;
  };

  return {
    get siteUrl() {
      return getSiteUrl ? normalizeSiteUrl(getSiteUrl()) : normalizedSite;
    },
    getClient(namespace: string): AxiosInstance {
      const existing = cache.get(namespace);
      if (existing) {
        return existing;
      }
      const created = build(namespace);
      cache.set(namespace, created);
      return created;
    },
  };
}
