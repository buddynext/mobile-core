/**
 * Site-scoped sign-out and site switch (K7-4).
 *
 * Before 1.7.0 sign-out deleted only the SecureStore row. The query cache stayed in memory
 * and on disk under a per-site key, so the next member to sign in on the same site restored
 * the previous member's feed, inbox and messages. `signOutSite` closes that, in an order
 * that matters:
 *
 *   1. stop every outbox and forget kept 304 bodies (1.8.0), then the registered cleanups,
 *      with the member's header captured first. Cleanups that only talk to the site (`remote`:
 *      the push device, then the app password) go on in the background, see `report.remote`;
 *   2. clear the credential, so no mounted query can refetch as the old member;
 *   3. stop the persister, so nothing is written to disk again;
 *   4. cancel and clear the in-memory query cache;
 *   5. remove every persisted cache, outbox and draft of this site (each member, and the 1.6 per-site key);
 *   6. delete the stored credential.
 *
 * Every step runs even when one before it failed; failures are reported, not thrown.
 * Other sites' caches and credentials are never touched. Signing out of a saved site that is
 * not the live session (1.9.0, removing it from the site list) runs the cleanups with the
 * `authHeader` given and leaves the live session, its outboxes and credential alone.
 */

import { clearConditionalCaches } from '../api/conditional';
import { isSiteCacheKey, scopedKey, siteKey } from '../api/siteKey';
import { isAdopted } from '../auth/revoke';
import { stopAllOutboxes } from '../outbox/outbox';
import type { KeyValueStorage } from '../storage/keyValueStorage';
import { signOutCleanups, type CleanupContext, type SignOutCleanup } from './cleanup';
import { getAuthHeader, getCredentialSiteUrl, sessionStore } from './sessionStore';

/** The two QueryClient methods sign-out needs, so the kit does not import React Query. */
export interface ClearableQueryClient {
  cancelQueries(): Promise<void>;
  clear(): void;
}

export interface SignOutOptions {
  siteUrl: string;
  queryClient?: ClearableQueryClient;
  /** Unsubscribes the persister and closes its storage (see `createGatedStorage`). */
  stopPersister?: () => void;
  /** Where the persisted caches live. Needs `getAllKeys` to find every member's key. */
  storage?: KeyValueStorage;
  /** Deletes the stored credential, e.g. `signOut(siteUrl)` from the auth runtime. */
  deleteCredential?: (siteUrl: string) => Promise<void>;
  /**
   * Empties the OS's own HTTP response cache (1.8.0), e.g. `clearHttpCache` from
   * `@buddynext/mobile-core/offline`, so no response of this member is left in NSURLCache.
   */
  clearHttpCache?: () => unknown;
  /**
   * The member's header for this site (1.9.0), for removing a saved site that is not the
   * signed-in one (e.g. from `authHeaderFor(siteUrl)`). Defaults to the session's header
   * when the session belongs to this site.
   */
  authHeader?: string | null;
}

export interface SignOutReport {
  /** Step and cleanup names that ran without error, in order. */
  ran: string[];
  /** Step and cleanup names that threw, with the error. */
  failed: { name: string; error: unknown }[];
  /** Persisted cache keys removed. */
  removedKeys: string[];
  /**
   * Settles when the `remote` cleanups are done, each then listed in `ran` or `failed`. Never
   * rejects. The phone is signed out before that; if the site never answers, or the app is closed
   * first, the app password stays on the site until the member removes it there.
   */
  remote: Promise<void>;
}

async function step(report: SignOutReport, name: string, fn: () => unknown): Promise<void> {
  try {
    await fn();
    report.ran.push(name);
  } catch (error) {
    report.failed.push({ name, error });
  }
}

/** An outbox or draft key of this site, any member (1.8.0). */
function isSiteMemberKey(key: string, siteUrl: string): boolean {
  return ['bn-outbox', 'bn-draft'].some((prefix) => key.startsWith(`${scopedKey(prefix, siteUrl)}-`));
}

export async function signOutSite({
  siteUrl,
  queryClient,
  stopPersister,
  storage,
  deleteCredential,
  clearHttpCache,
  authHeader: givenHeader,
}: SignOutOptions): Promise<SignOutReport> {
  const report: SignOutReport = { ran: [], failed: [], removedKeys: [], remote: Promise.resolve() };
  // Signing out of a saved site that is not the live session leaves the live one running.
  const credentialSite = getCredentialSiteUrl();
  const ownsSession = !credentialSite || siteKey(credentialSite) === siteKey(siteUrl);
  const authHeader = givenHeader !== undefined ? givenHeader : ownsSession ? getAuthHeader() : null;
  const ownsCredential = !!authHeader;
  if (ownsSession) {
    // Nothing queued may send once sign-out starts, and no kept 304 body may outlive it.
    stopAllOutboxes();
    clearConditionalCaches();
  }

  const cleanups = signOutCleanups();
  const remote = cleanups.filter(([, cleanup]) => cleanup.remote);
  // Read now: once the stored credential is gone, a pasted password would look like the app's own and be revoked.
  const adopted = remote.length > 0 && (await isAdopted(siteUrl));
  const run = async (list: [string, SignOutCleanup][], context: CleanupContext) => {
    for (const [name, cleanup] of list) {
      await step(report, `cleanup:${name}`, () => cleanup(context));
    }
  };
  const context = { siteUrl, authHeader, ownsCredential, adopted };
  await run(cleanups.filter(([, cleanup]) => !cleanup.remote), context);
  report.remote = run(remote, context);
  if (ownsSession) {
    await step(report, 'credential', () => sessionStore.getState().clearCredential());
  }
  if (stopPersister) {
    await step(report, 'persister', stopPersister);
  }
  if (queryClient) {
    await step(report, 'query-cache', async () => {
      await queryClient.cancelQueries();
      queryClient.clear();
    });
  }
  if (storage) {
    await step(report, 'persisted-cache', async () => {
      const keys = storage.getAllKeys ? await storage.getAllKeys() : [];
      for (const key of keys) {
        if (isSiteCacheKey(key, siteUrl) || isSiteMemberKey(key, siteUrl)) {
          await storage.removeItem(key);
          report.removedKeys.push(key);
        }
      }
    });
  }
  if (clearHttpCache) {
    await step(report, 'http-cache', clearHttpCache);
  }
  if (deleteCredential) {
    await step(report, 'stored-credential', () => deleteCredential(siteUrl));
  }
  return report;
}

export interface SwitchSiteOptions {
  queryClient?: ClearableQueryClient;
  stopPersister?: () => void;
  /** Points the app at the next site: set the session, start that site's persister. */
  activate: () => Promise<void> | void;
  /** Empties the OS's HTTP response cache before the next site starts (1.8.0). Best effort. */
  clearHttpCache?: () => unknown;
}

/**
 * Leave the current site for another without signing out of it. The persister is stopped
 * before the in-memory cache is cleared, so the clear is never written over the old site's
 * stored cache; that cache and credential stay for when the member comes back.
 */
export async function switchSite({ queryClient, stopPersister, activate, clearHttpCache }: SwitchSiteOptions): Promise<void> {
  stopPersister?.();
  stopAllOutboxes();
  clearConditionalCaches();
  if (queryClient) {
    await queryClient.cancelQueries();
    queryClient.clear();
  }
  try {
    await clearHttpCache?.();
  } catch {
    // Best effort: a cache that will not clear must not block the switch.
  }
  await activate();
}
