/**
 * Prefetch (K8-1): fetch what the member is about to see, only when the connection is good
 * enough, and on a metered link only when the app allows it (`wifiOnly`). Pure decisions
 * over the smallest React Query shapes, so the kit does not import React Query.
 */

import type { NetworkState } from '../net/networkState';
import { isGoodConnection, isMetered, type ConnectionState } from '../net/quality';

export interface PrefetchPolicy {
  /** The kit's `useNetworkState()` value, or a NetInfo-shaped state. */
  connection: ConnectionState | NetworkState;
  /** Never prefetch on a metered link (cellular or the OS's expensive flag). */
  wifiOnly?: boolean;
}

// shortcut: a known, online, non-Wi-Fi NetworkState counts as cellular (it cannot tell it from
// anything else), so wifiOnly skips it; upgrade if NetworkState ever carries the link type.
function toConnection(c: ConnectionState | NetworkState): ConnectionState {
  if (!('known' in c)) {
    return c;
  }
  if (!c.online) {
    return { isConnected: false, type: 'none' };
  }
  if (c.wifi) {
    return { isConnected: true, type: 'wifi' };
  }
  return c.known
    ? { isConnected: true, type: 'cellular', details: { cellularGeneration: c.cellularGeneration } }
    : { isConnected: null, type: 'unknown' };
}

export function mayPrefetch({ connection, wifiOnly = false }: PrefetchPolicy): boolean {
  const state = toConnection(connection);
  return isGoodConnection(state) && !(wifiOnly && isMetered(state));
}

/** The slice of a `useInfiniteQuery` result this needs. */
export interface InfiniteLike {
  hasNextPage?: boolean;
  isFetching?: boolean;
  isFetchingNextPage?: boolean;
  fetchNextPage(): Promise<unknown>;
}

/** Load the next page ahead of the scroll, never during a refresh (it would cancel it). True when it started a fetch. */
export function prefetchNextPage(query: InfiniteLike, policy: PrefetchPolicy): boolean {
  if (!query.hasNextPage || query.isFetching || query.isFetchingNextPage || !mayPrefetch(policy)) {
    return false;
  }
  void query.fetchNextPage().catch(() => undefined);
  return true;
}

/** The slice of a QueryClient this needs. */
export interface PrefetchClient {
  prefetchQuery(options: { queryKey: readonly unknown[]; queryFn: () => Promise<unknown>; staleTime?: number }): Promise<void>;
}

export interface IdlePrefetchOptions extends PrefetchPolicy {
  /** Runs the work when the app is idle. Defaults to `requestIdleCallback`, else a 1 s timer. */
  schedule?: (work: () => void) => void;
}

/**
 * Warm the cache with queries the member is likely to open next, one after another when the
 * app is idle. Returns how many were scheduled (0 when the connection says no).
 */
export function idlePrefetch(
  client: PrefetchClient,
  queries: readonly { queryKey: readonly unknown[]; queryFn: () => Promise<unknown>; staleTime?: number }[],
  { schedule = defaultSchedule, ...policy }: IdlePrefetchOptions
): number {
  if (!mayPrefetch(policy) || queries.length === 0) {
    return 0;
  }
  schedule(() => {
    void queries.reduce<Promise<unknown>>(
      (chain, query) => chain.then(() => client.prefetchQuery(query)).catch(() => undefined),
      Promise.resolve()
    );
  });
  return queries.length;
}

function defaultSchedule(work: () => void): void {
  const idle = (globalThis as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
  if (idle) {
    idle(work);
  } else {
    setTimeout(work, 1_000);
  }
}
