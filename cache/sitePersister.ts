/**
 * The kit persister (1.8.0, K8-1): restore and keep writing one member's query cache for
 * one site, through the site storage, and stop cleanly. This is the wiring every app had
 * its own copy of; it applies all of the persistence policy in `persist.ts`:
 *   - key per site and member (`persistKey`), buster on app and contract version;
 *   - viewer-state never written, only successful queries;
 *   - infinite lists trimmed to page 1 and the whole blob kept under `capBytes`, on disk
 *     only (the live cache keeps every page);
 *   - writes go through a gated storage that `stop()` closes, so a throttled write cannot
 *     land after sign-out.
 * Needs `@tanstack/react-query-persist-client` and `@tanstack/query-async-storage-persister`
 * (app dependencies), so it is on `@buddynext/mobile-core/offline`, not the barrel.
 */

import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { QueryClient } from '@tanstack/react-query';
import { persistQueryClientRestore, persistQueryClientSubscribe } from '@tanstack/react-query-persist-client';

import { createGatedStorage, type KeyValueStorage } from '../storage/keyValueStorage';
import { capPersistedBytes, capToFirstPage, DEFAULT_PERSIST_CAP_BYTES, persistKey, shouldPersistQuery } from './persist';

export interface SitePersistenceOptions {
  queryClient: QueryClient;
  storage: KeyValueStorage;
  siteUrl: string;
  memberId: string | number;
  /** `persistBuster(appVersion, contractVersion)`. */
  buster: string;
  capBytes?: number;
  /** Write at most this often (ms). TanStack's default is 1000. */
  throttleTime?: number;
  /**
   * How long a persisted cache stays restorable (ms); older blobs are dropped on restore.
   * Defaults to 7 days (`DEFAULT_PERSIST_MAX_AGE_MS`); TanStack's own default is 24 h.
   *
   * TanStack needs the QueryClient's `gcTime` >= `maxAge`, or restored queries are
   * garbage-collected right after restore. The kit does not create your QueryClient, so
   * this function raises its default `gcTime` to `maxAge` when it is lower (never lowers
   * it). Set `gcTime` yourself on a query that overrides the default.
   */
  maxAge?: number;
}

export const DEFAULT_PERSIST_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Restore, then keep persisting. Resolves to `stop`. */
export async function startSitePersistence({
  queryClient,
  storage,
  siteUrl,
  memberId,
  buster,
  capBytes = DEFAULT_PERSIST_CAP_BYTES,
  throttleTime,
  maxAge = DEFAULT_PERSIST_MAX_AGE_MS,
}: SitePersistenceOptions): Promise<() => void> {
  const defaults = queryClient.getDefaultOptions();
  const gcTime = defaults.queries?.gcTime;
  if (typeof gcTime !== 'number' || gcTime < maxAge) {
    queryClient.setDefaultOptions({ ...defaults, queries: { ...defaults.queries, gcTime: maxAge } });
  }
  const gated = createGatedStorage(storage);
  const persister = createAsyncStoragePersister({
    storage: gated,
    key: persistKey(siteUrl, memberId),
    throttleTime,
    serialize: (client) =>
      JSON.stringify({ ...client, clientState: capPersistedBytes(capToFirstPage(client.clientState), capBytes) }),
  });
  const options = { queryClient, persister, buster };
  await persistQueryClientRestore({ ...options, maxAge });
  const unsubscribe = persistQueryClientSubscribe({
    ...options,
    dehydrateOptions: {
      shouldDehydrateQuery: (query) => query.state.status === 'success' && shouldPersistQuery(query.queryKey),
    },
  });
  return () => {
    unsubscribe();
    gated.close();
  };
}
