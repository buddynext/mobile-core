/**
 * useRefreshControl — pull-to-refresh with the accent tint, for any list.
 *
 *   const refreshControl = useRefreshControl(query);
 *   <FlatList refreshControl={refreshControl} ... />
 *
 * The spinner shows only while a refresh the member pulled is running: background
 * refetches (polling, focus) never flash it, which `isRefetching` alone would.
 *
 * 1.8.0: the list also refetches when the app comes back to the foreground, but only while
 * its screen is focused (React Navigation's `useIsFocused`, which expo-router uses), so a
 * screen deep in the stack never refetches. Pass `{ refetchOnResume: false }` to opt out.
 */

import { useColors } from '../theme/ThemeProvider';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, RefreshControl } from 'react-native';

import { createResumeRefetcher } from './appFocus';

// Picked once per process, so the hook order never changes between renders.
const useIsFocused: () => boolean = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return (require('@react-navigation/native') as { useIsFocused: () => boolean }).useIsFocused;
  } catch {
    return () => true;
  }
})();

export function useRefreshControl(
  query: { refetch: () => Promise<unknown> | unknown },
  { refetchOnResume = true }: { refetchOnResume?: boolean } = {}
) {
  const colors = useColors();
  const [pulling, setPulling] = useState(false);
  const { refetch } = query;
  const focused = useIsFocused();
  const focusedRef = useRef(focused);
  focusedRef.current = focused;
  const refetchRef = useRef(refetch);
  refetchRef.current = refetch;

  useEffect(() => {
    if (!refetchOnResume) {
      return undefined;
    }
    const onChange = createResumeRefetcher({
      isFocused: () => focusedRef.current,
      refetch: () => refetchRef.current(),
      initial: AppState.currentState,
    });
    const subscription = AppState.addEventListener('change', onChange);
    return () => subscription.remove();
  }, [refetchOnResume]);

  const onRefresh = useCallback(() => {
    setPulling(true);
    Promise.resolve(refetch()).finally(() => setPulling(false));
  }, [refetch]);
  return (
    <RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={colors.accentBorder} colors={[colors.accentBorder]} />
  );
}
