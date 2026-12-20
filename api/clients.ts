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

import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';

import { getCredentialSiteUrl as storeCredentialSiteUrl } from '../session/sessionStore';
import { createUnauthorizedLatch, attachUnauthorizedHandler, type UnauthorizedContext } from '../session/unauthorized';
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
  onUnauthorized?: (context: UnauthorizedContext) => void | Promise<void>;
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

declare module 'axios' {
  interface AxiosRequestConfig {
    /**
     * Send this request only with exactly this Authorization header (1.8.0). When the live
     * credential differs (sign-out, another member or site), the request is cancelled
     * before it leaves. The outbox sets it through `SendContext.request`.
     */
    bindCredential?: string | null;
  }
}

const DEFAULT_TIMEOUT_MS = 20_000;

/** `${site}/wp-json/${namespace}` with exactly one slash at each seam. */
function baseUrlFor(normalizedSite: string, namespace: string): string {
  const ns = namespace.replace(/^\/+|\/+$/g, '');
  return `${normalizedSite}/wp-json/${ns}`;
}

/**
 * True when the request resolves to the site: same protocol and host, and inside the
 * site's path (a subfolder install). Resolved the way axios resolves it, so `//host`,
 * backslashes and absolute URLs are judged by where the request really goes.
 */
function targetsSite(config: InternalAxiosRequestConfig, site: string): boolean {
  let base: URL;
  let target: URL;
  try {
    base = new URL(`${site}/`);
    target = new URL(axios.getUri(config), base.href);
  } catch {
    return false;
  }
  return target.protocol === base.protocol && target.host === base.host && target.pathname.startsWith(base.pathname);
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
      // Every call stays under the namespace's base URL; an absolute URL is not followed.
      allowAbsoluteUrls: false,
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
      // A request bound to a credential (1.8.0, the outbox) goes only with that credential.
      if (config.bindCredential !== undefined && header !== config.bindCredential) {
        throw new axios.CanceledError('The session changed; not sent.', config);
      }
      if (header) {
        config.headers.set('Authorization', header);
        // Bind a later 401 to this credential's site (1.8.0), not whatever is active by then.
        config.credentialSiteUrl = site;
      } else {
        // Signed out, or a public call. Make sure a header left over from a prior
        // interceptor pass cannot linger — every request re-decides from scratch.
        config.headers.delete('Authorization');
        delete config.credentialSiteUrl;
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
