/**
 * Which of the async states to show — the pure decision behind AsyncBoundary.
 *
 * UX.md §9: every async surface handles SIX states — loading, loaded, empty, error,
 * offline, stale-while-offline. The shipped apps conflated offline with error (same red
 * screen, same "try again" that cannot succeed while the radio is off) and often skipped
 * empty entirely. Encoding the choice as one pure function means the boundary cannot
 * forget a state, and the precedence between them is decided once here rather than in a
 * tangle of ternaries per screen.
 */

import { isNotFound } from './describeApiError';

export type AsyncState =
  | 'loading' // first load, nothing to show yet
  | 'ready' // have data, render it
  | 'empty' // loaded successfully, but zero items
  | 'error' // failed, and we have nothing cached to fall back to
  | 'offline' // no connection, nothing cached — distinct copy, auto-recovers
  | 'stale'; // offline BUT we have cached data — show it with an offline bar

export interface AsyncInputs {
  /** React Query status. */
  status: 'pending' | 'success' | 'error';
  /** Do we have any data in hand (cached or fresh)? */
  hasData: boolean;
  /** Is the successfully-loaded data empty (zero items)? */
  isEmpty: boolean;
  /** Is the device offline right now? */
  isOffline: boolean;
  /**
   * React Query paused the fetch (`fetchStatus === 'paused'`): it is waiting for a connection.
   * With nothing cached that is offline, not loading, even when the app passes no `isOffline`.
   */
  isPaused?: boolean;
}

/**
 * Resolve the state to render.
 *
 * Precedence, and why:
 *   1. hasData + offline  -> STALE. Never hide content because we are offline. Showing the
 *      last-known feed under an offline bar beats a blank "no connection" screen.
 *   2. hasData            -> READY or EMPTY. We can render; empty only when truly zero.
 *   3. offline (no data)  -> OFFLINE, not error. Different copy, different icon, and it
 *      auto-recovers on reconnect rather than demanding a doomed retry.
 *   4. error              -> ERROR.
 *   5. otherwise          -> LOADING.
 */
export function selectAsyncState({ status, hasData, isEmpty, isOffline, isPaused = false }: AsyncInputs): AsyncState {
  // 1. Offline but we have something cached — show it. Content wins over connectivity.
  if (hasData && isOffline) {
    return 'stale';
  }

  // 2. We have data and we are online.
  if (hasData) {
    return status === 'success' && isEmpty ? 'empty' : 'ready';
  }

  // No data in hand from here on.

  // 3. Offline with nothing cached is NOT an error — it recovers on its own. A paused fetch
  //    is the same thing seen from the query: otherwise it would be a skeleton forever.
  if (isOffline || isPaused) {
    return 'offline';
  }

  // 4. A real failure with nothing to fall back to.
  if (status === 'error') {
    return 'error';
  }

  // 5. Still loading.
  return 'loading';
}

/**
 * What a failed read with nothing cached draws: 'empty' for a not-found on a list screen
 * (the list's owner or the list itself is gone, which reads as empty), else 'error'.
 * rest_no_route is never not-found (see isNotFound), so a missing route stays an error with Retry.
 */
export function errorView(error: unknown, onNotFound: 'empty' | 'error'): 'empty' | 'error' {
  return onNotFound === 'empty' && isNotFound(error) ? 'empty' : 'error';
}

/**
 * The site answered that this one item is gone (404), so the saved copy must go too: a removed
 * post or a job taken down keeps no buttons. Detail screens only; a list keeps its rows, because
 * a later page can answer 404 as well. rest_no_route (plugin switched off) is never gone.
 */
export function isGone(query: { status: string; error?: unknown }, onNotFound: 'empty' | 'error'): boolean {
  return onNotFound === 'error' && query.status === 'error' && isNotFound(query.error);
}

let staleBarDefault = true;

/**
 * Kit-level default for AsyncBoundary's own offline bar in the stale state. An app that draws
 * one OfflineBar at its root calls `setStaleBarDefault(false)` once at boot; the per-boundary
 * `staleBar` prop still wins. Default true: apps that never call this are unchanged.
 */
export function setStaleBarDefault(show: boolean): void {
  staleBarDefault = show;
}

/** Does this boundary draw its own offline bar? The prop beats the kit default. */
export function resolveStaleBar(prop: boolean | undefined): boolean {
  return prop ?? staleBarDefault;
}
