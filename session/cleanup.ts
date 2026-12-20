/**
 * Sign-out cleanups (K7-4). A later kit release (drafts and outbox in 1.8.0, the push token
 * in 1.9.0) or an app registers the work that must run while the member's credential is
 * still known; `signOutSite` runs every one, in registration order, before the credential
 * is cleared. One failing cleanup never stops the others.
 */

export interface CleanupContext {
  siteUrl: string;
  /** The member's Authorization header, captured before the credential was cleared. */
  authHeader: string | null;
  /**
   * True when `authHeader` is this site's own credential (1.9.0): the live session's, or one
   * passed to `signOutSite` for a saved site. Undefined from older callers.
   */
  ownsCredential?: boolean;
}

export type SignOutCleanup = (context: CleanupContext) => Promise<void> | void;

const cleanups = new Map<string, { fn: SignOutCleanup; order: number }>();

/**
 * Register (or replace) a named cleanup. Returns a function that unregisters it. `order`
 * (1.9.0, default 0) runs lower first, whatever the registration order: the push unregister
 * uses -1 so it runs while the app password it needs is still valid.
 */
export function registerSignOutCleanup(name: string, fn: SignOutCleanup, { order = 0 }: { order?: number } = {}): () => void {
  cleanups.set(name, { fn, order });
  return () => {
    if (cleanups.get(name)?.fn === fn) {
      cleanups.delete(name);
    }
  };
}

/** The registered cleanups, by `order`, then registration order. */
export function signOutCleanups(): [string, SignOutCleanup][] {
  return [...cleanups.entries()].sort((a, b) => a[1].order - b[1].order).map(([name, { fn }]) => [name, fn]);
}
