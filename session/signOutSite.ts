/**
 * Site-scoped sign-out and site switch (K7-4).
 *
 * Before 1.7.0 sign-out deleted only the SecureStore row. The query cache stayed in memory
 * and on disk under a per-site key, so the next member to sign in on the same site restored
 * the previous member's feed, inbox and messages. `signOutSite` closes that, in an order
 * that matters:
 *
 *   1. registered cleanups, with the member's header captured first;
 *   2. clear the credential, so no mounted query can refetch as the old member;
 *   3. stop the persister, so nothing is written to disk again;
 *   4. cancel and clear the in-memory query cache;
 *   5. remove every persisted cache of this site (each member's and the 1.6 per-site key);
 *   6. delete the stored credential.
 *
 * Every step runs even when one before it failed; failures are reported, not thrown.
 * Other sites' caches and credentials are never touched.
 */

import { isSiteCacheKey } from '../api/siteKey';
import type { KeyValueStorage } from '../storage/keyValueStorage';
import { signOutCleanups } from './cleanup';
import { getAuthHeader, sessionStore } from './sessionStore';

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
}

export interface SignOutReport {
  /** Step and cleanup names that ran without error, in order. */
  ran: string[];
  /** Step and cleanup names that threw, with the error. */
  failed: { name: string; error: unknown }[];
  /** Persisted cache keys removed. */
  removedKeys: string[];
}

async function step(report: SignOutReport, name: string, fn: () => unknown): Promise<void> {
  try {
    await fn();
    report.ran.push(name);
  } catch (error) {
    report.failed.push({ name, error });
  }
}

export async function signOutSite({
  siteUrl,
  queryClient,
  stopPersister,
  storage,
  deleteCredential,
}: SignOutOptions): Promise<SignOutReport> {
  const report: SignOutReport = { ran: [], failed: [], removedKeys: [] };
  const authHeader = getAuthHeader();

  for (const [name, cleanup] of signOutCleanups()) {
    await step(report, `cleanup:${name}`, () => cleanup({ siteUrl, authHeader }));
  }
  await step(report, 'credential', () => sessionStore.getState().clearCredential());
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
        if (isSiteCacheKey(key, siteUrl)) {
          await storage.removeItem(key);
          report.removedKeys.push(key);
        }
      }
    });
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
}

/**
 * Leave the current site for another without signing out of it. The persister is stopped
 * before the in-memory cache is cleared, so the clear is never written over the old site's
 * stored cache; that cache and credential stay for when the member comes back.
 */
export async function switchSite({ queryClient, stopPersister, activate }: SwitchSiteOptions): Promise<void> {
  stopPersister?.();
  if (queryClient) {
    await queryClient.cancelQueries();
    queryClient.clear();
  }
  await activate();
}
