/**
 * The kit persister (1.8.0, K8-1): restore and keep writing one member's query cache for
 * one site, through the site storage, and stop cleanly. This is the wiring every app had
 * its own copy of; it applies all of the persistence policy in `persist.ts`:
 *   - key per site and member (`persistKey`), buster on app and contract version;
 *   - viewer-state never written, only content that loaded; it stays when a later refresh got
 *     no answer (offline, site down), and goes when the site refused it (403, 404);
 *   - infinite lists trimmed to page 1 and the whole blob kept under `capBytes`, on disk
 *     only (the live cache keeps every page);
 *   - writes go through a gated storage that `stop()` closes, so a throttled write cannot
 *     land after sign-out;
 *   - one live start per QueryClient (1.10.8): a newer start (site or member switch) tears
 *     down the older one's subscription, and an older restore that lands late never
 *     hydrates, so one site's rows cannot appear under another.
 * Needs `@tanstack/react-query-persist-client` and `@tanstack/query-async-storage-persister`
 * (app dependencies), so it is on `@buddynext/mobile-core/offline`, not the barrel.
 */

import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { DehydratedState, Query, QueryClient, QueryKey } from '@tanstack/react-query';
import {
  persistQueryClientRestore,
  persistQueryClientSubscribe,
  type PersistedClient,
  type Persister,
} from '@tanstack/react-query-persist-client';

import { shouldRetryQuery } from '../api/shouldRetryQuery';
import { createGatedStorage, type KeyValueStorage } from '../storage/keyValueStorage';
import { capPersistedBytes, capToFirstPage, DEFAULT_PERSIST_CAP_BYTES, persistKey, shouldPersistQuery as kitShouldPersist } from './persist';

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
  /**
   * Extra, app-side persistence filter (default: always true). A query is written to disk
   * only if the kit's own rule (`shouldPersistQuery`: loaded + not viewer-state) allows it
   * AND this returns true, so it can only make persistence stricter. Use it for personal
   * rows: the disk copy (MMKV) is encrypted at rest, but keep personal rows out anyway. See `excludeQueryRoots`.
   */
  shouldPersistQuery?: (queryKey: QueryKey) => boolean;
}

/**
 * A `shouldPersistQuery` callback that refuses every key matching one of `roots`.
 * Keys are module-first (`moduleKey(module, resource, ...)`), so `queryKey[0]` is the module.
 * An entry is either a string (the module, `queryKey[0]`) or an array prefix such as
 * `['core', 'notifications']`, matched element by element from the start of the key.
 * Matching is exact and case-sensitive, and never looks past the prefix length, so a string
 * entry does NOT match a resource at `queryKey[1]`; write `['core', 'notifications']` for that.
 */
export function excludeQueryRoots(roots: ReadonlyArray<string | readonly unknown[]>): (queryKey: QueryKey) => boolean {
  const prefixes = roots.map((r) => (typeof r === 'string' ? [r] : r));
  return (queryKey) => !prefixes.some((p) => p.length > 0 && p.every((seg, i) => queryKey[i] === seg));
}

export const DEFAULT_PERSIST_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Per QueryClient: the newest start's generation and its live `stop`. */
const starts = new WeakMap<QueryClient, { gen: number; stop?: () => void }>();

/** Loaded, and the last refresh did not get a refusal: React Query keeps the data but calls a failed refresh "error". */
function hasSavableData({ state }: Query): boolean {
  return state.status === 'success' || (state.status === 'error' && state.data !== undefined && shouldRetryQuery(0, state.error));
}

/** On disk a kept query is plain content: restored as "error" it would open on an error screen. */
function withoutErrors(state: DehydratedState): DehydratedState {
  return {
    ...state,
    queries: state.queries.map((q) =>
      q.state.status === 'error' ? { ...q, state: { ...q.state, status: 'success', error: null, fetchFailureCount: 0, fetchFailureReason: null } } : q
    ),
  };
}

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
  shouldPersistQuery = () => true,
}: SitePersistenceOptions): Promise<() => void> {
  const slot = starts.get(queryClient) ?? { gen: 0 };
  starts.set(queryClient, slot);
  const gen = ++slot.gen;
  slot.stop?.(); // retire the previous start; never awaited, so a hung restore cannot block this one or sign-out
  const isCurrent = () => slot.gen === gen;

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
      JSON.stringify({ ...client, clientState: capPersistedBytes(capToFirstPage(withoutErrors(client.clientState)), capBytes) }),
  });
  // TanStack hydrates right after `restoreClient` resolves: a stale start hands it nothing.
  let handed: PersistedClient | undefined;
  const guarded: Persister = {
    ...persister,
    restoreClient: async () => {
      const restored = await persister.restoreClient();
      // Saved writes come back without their mutationFn and block their scope for good; the app's outbox keeps writes.
      handed = isCurrent() && restored ? { ...restored, clientState: { ...restored.clientState, mutations: [] } } : undefined;
      return handed;
    },
  };
  await persistQueryClientRestore({ queryClient, persister: guarded, buster, maxAge });
  if (!isCurrent()) {
    // A newer start began between our check and TanStack's hydrate (one microtask): remove
    // exactly the rows this blob hydrated, never one the newer start wrote since.
    const cache = queryClient.getQueryCache();
    for (const q of handed?.clientState.queries ?? []) {
      const live = cache.get(q.queryHash);
      if (live && live.state.dataUpdatedAt === q.state.dataUpdatedAt) cache.remove(live);
    }
    gated.close();
    return () => {};
  }
  const unsubscribe = persistQueryClientSubscribe({
    queryClient,
    persister,
    buster,
    dehydrateOptions: {
      shouldDehydrateMutation: () => false,
      shouldDehydrateQuery: (query) => hasSavableData(query) && kitShouldPersist(query.queryKey) && shouldPersistQuery(query.queryKey),
    },
  });
  const stop = () => {
    unsubscribe();
    gated.close();
    if (slot.stop === stop) slot.stop = undefined;
  };
  slot.stop = stop;
  return stop;
}
