/**
 * AsyncBoundary — you cannot mount an async surface without answering every state.
 *
 * UX.md §9: "Enforcement by type signature, not lint." The props REQUIRE a skeleton and an
 * empty state (title + message + optional action); there is no way to render this component
 * without them, so a blank screen or a missing empty state is a type error, not a bug
 * someone finds in production. loading/error/offline/stale have sensible built-ins.
 *
 * The state CHOICE is the tested pure selectAsyncState; this only maps the choice to the
 * matching view and passes cached data through in the stale case.
 */

import { errorView, isGone, resolveStaleBar, selectAsyncState } from './asyncState';
import { describeApiError } from './describeApiError';
import { EmptyState, type EmptyStateProps, ErrorState, OfflineBar, OfflineState } from './states';
import { type ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';

export interface AsyncBoundaryProps<T> {
  /** The query-ish inputs. Shaped to accept a React Query result directly. */
  query: {
    status: 'pending' | 'success' | 'error';
    data: T | undefined;
    refetch: () => void;
    error?: unknown;
    /** React Query's fetchStatus; 'paused' with nothing cached draws the offline state, not a skeleton. */
    fetchStatus?: 'fetching' | 'paused' | 'idle';
  };
  /** Is the item set empty? Defaults to false; pass for list surfaces. */
  isEmpty?: (data: T) => boolean;
  /** Current connectivity. */
  isOffline?: boolean;
  /**
   * Draw this boundary's own offline bar above cached content while offline. Defaults to the
   * kit setting (setStaleBarDefault, true unless the app changed it). Pass false when the app
   * already draws an OfflineBar at its root.
   */
  staleBar?: boolean;
  /** REQUIRED — a skeleton shaped like the real layout. No blank screens. */
  skeleton: ReactNode;
  /** REQUIRED — an empty state that tells the member what to do next. */
  empty: { title: string; message: string; icon?: EmptyStateProps['icon']; action?: { label: string; onPress: () => void } };
  /**
   * Optional: turn an error into specific copy. Return `retry: false` for errors a retry
   * cannot fix (forbidden, not found) so no Retry button is drawn. Defaults to
   * describeApiError (401/403/404 copy without Retry, else the server message).
   */
  describeError?: (error: unknown) => { title?: string; message?: string; retry?: boolean } | undefined;
  /**
   * What a not-found (404, not rest_no_route) read draws. 'empty' (the default when `isEmpty`
   * is given, i.e. a list screen) shows the empty state, only with no data; 'error' (the default
   * for detail screens) shows the not-found state with no Retry, also over a saved copy. rest_no_route is always an error with Retry.
   */
  onNotFound?: 'empty' | 'error';
  /** Detail screens: a Back button on an error Retry cannot fix (missing, private). Pass `() => backOrHome(router)`. */
  onBack?: () => void;
  children: (data: T) => ReactNode;
}

export function AsyncBoundary<T>({
  query,
  isEmpty,
  isOffline = false,
  staleBar,
  skeleton,
  empty,
  describeError = describeApiError,
  onNotFound = isEmpty ? 'empty' : 'error',
  onBack,
  children,
}: AsyncBoundaryProps<T>) {
  const hasData = query.data !== undefined && !isGone(query, onNotFound);
  const state = selectAsyncState({
    status: query.status,
    hasData,
    isEmpty: hasData && !!isEmpty?.(query.data as T),
    isOffline,
    isPaused: query.fetchStatus === 'paused',
  });

  switch (state) {
    case 'loading':
      return <>{skeleton}</>;
    case 'error': {
      if (errorView(query.error, onNotFound) === 'empty') {
        return <EmptyState title={empty.title} message={empty.message} icon={empty.icon} action={empty.action} />;
      }
      const d = describeError(query.error);
      return <ErrorState title={d?.title} message={d?.message} onRetry={d?.retry === false ? undefined : query.refetch} onBack={onBack} />;
    }
    case 'offline':
      return <OfflineState onRetry={query.refetch} />;
    case 'empty':
      return <EmptyState title={empty.title} message={empty.message} icon={empty.icon} action={empty.action} />;
    case 'stale':
      return (
        <View style={styles.fill}>
          {resolveStaleBar(staleBar) ? <OfflineBar /> : null}
          {children(query.data as T)}
        </View>
      );
    case 'ready':
      return <>{children(query.data as T)}</>;
  }
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
