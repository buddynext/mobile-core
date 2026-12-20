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

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Do not run the 401 reset for this request (sign-in and sign-out calls). */
    skipUnauthorized?: boolean;
  }
}

export interface UnauthorizedHandlerOptions {
  onUnauthorized: () => void | Promise<void>;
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
  return (header: string): void => {
    if (handled === header) {
      return;
    }
    handled = header;
    void Promise.resolve()
      .then(onUnauthorized)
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
      fire(header);
    }
    return Promise.reject(error);
  });
}
