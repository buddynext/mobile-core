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
}

export type SignOutCleanup = (context: CleanupContext) => Promise<void> | void;

const cleanups = new Map<string, SignOutCleanup>();

/** Register (or replace) a named cleanup. Returns a function that unregisters it. */
export function registerSignOutCleanup(name: string, fn: SignOutCleanup): () => void {
  cleanups.set(name, fn);
  return () => {
    if (cleanups.get(name) === fn) {
      cleanups.delete(name);
    }
  };
}

/** The registered cleanups, in registration order. */
export function signOutCleanups(): [string, SignOutCleanup][] {
  return [...cleanups.entries()];
}
