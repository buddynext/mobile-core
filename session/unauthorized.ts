/**
 * The 401 reset (K7-3). When a request that carried the member's credential comes back 401,
 * the credential is no longer good (revoked in wp-admin, password changed, user deleted):
 * the app should clear it and go to sign-in, not show "Something went wrong".
 *
 * Runs `onUnauthorized` once per credential, however many parallel requests fail with it.
 * Requests sent without an Authorization header (public calls, the login call itself) and
 * requests marked `skipUnauthorized` never trigger it, and a 403 never does.
 */

import type { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';

import { normalizeSiteUrl } from '../api/siteKey';
import { getAuthHeader, sessionStore } from './sessionStore';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Do not run the 401 reset for this request (sign-in and sign-out calls). */
    skipUnauthorized?: boolean;
    /** Set by the client registry (1.8.0): the site whose credential this request carried. */
    credentialSiteUrl?: string;
  }
}

/** Which request's 401 this is (1.8.0): the header it carried and that credential's site. */
export interface UnauthorizedContext {
  header: string;
  /** The credential's site when the request was sent, normalised; null when not known. */
  siteUrl: string | null;
}

export interface UnauthorizedHandlerOptions {
  /** Gets the 401's context (1.8.0). Check `isCurrentCredential(context)` before ending a session. */
  onUnauthorized: (context: UnauthorizedContext) => void | Promise<void>;
}

/**
 * Is the credential a 401 came back for still the live one (1.8.0)? A late 401 from site A
 * that lands after the member switched to site B (or signed in again) must not end B's
 * session. Check this inside the app's serial queue, right before ending the session.
 */
export function isCurrentCredential(context: UnauthorizedContext): boolean {
  const { activeSiteUrl, credentialSiteUrl } = sessionStore.getState();
  if (getAuthHeader() !== context.header) {
    return false;
  }
  if (context.siteUrl === null) {
    return true;
  }
  const site = normalizeSiteUrl(context.siteUrl);
  return (
    credentialSiteUrl !== null &&
    normalizeSiteUrl(credentialSiteUrl) === site &&
    activeSiteUrl !== null &&
    normalizeSiteUrl(activeSiteUrl) === site
  );
}

/** Decide whether a failed request should reset the session. Pure, for tests. */
export function shouldResetOn401(
  status: number | undefined,
  config: Pick<InternalAxiosRequestConfig, 'headers' | 'skipUnauthorized'> | undefined
): string | null {
  if (status !== 401 || !config || config.skipUnauthorized) {
    return null;
  }
  const header = config.headers?.get?.('Authorization') ?? config.headers?.Authorization;
  return typeof header === 'string' && header !== '' ? header : null;
}

/**
 * One latch shared by every client it is attached to, so a 401 storm across namespaces
 * still signs out once. A new credential (a different header) arms it again.
 */
export function createUnauthorizedLatch({ onUnauthorized }: UnauthorizedHandlerOptions) {
  let handled: string | null = null;
  return (header: string, siteUrl: string | null = null): void => {
    if (handled === header) {
      return;
    }
    handled = header;
    void Promise.resolve()
      .then(() => onUnauthorized({ header, siteUrl }))
      .catch(() => undefined);
  };
}

/** Attach the 401 reset to one axios instance. Returns the interceptor id. */
export function attachUnauthorizedHandler(
  client: AxiosInstance,
  options: UnauthorizedHandlerOptions | ReturnType<typeof createUnauthorizedLatch>
): number {
  const fire = typeof options === 'function' ? options : createUnauthorizedLatch(options);
  return client.interceptors.response.use(undefined, (error: AxiosError) => {
    const header = shouldResetOn401(error.response?.status, error.config);
    if (header) {
      fire(header, error.config?.credentialSiteUrl ?? null);
    }
    return Promise.reject(error);
  });
}
