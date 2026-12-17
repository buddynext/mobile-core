/**
 * useRefreshControl — pull-to-refresh with the accent tint, for any list.
 *
 *   const refreshControl = useRefreshControl(query);
 *   <FlatList refreshControl={refreshControl} ... />
 *
 * The spinner shows only while a refresh the member pulled is running: background
 * refetches (polling, focus) never flash it, which `isRefetching` alone would.
 */

import { useColors } from '../theme/ThemeProvider';
import { useCallback, useState } from 'react';
import { RefreshControl } from 'react-native';

export function useRefreshControl(query: { refetch: () => Promise<unknown> | unknown }) {
  const colors = useColors();
  const [pulling, setPulling] = useState(false);
  const { refetch } = query;
  const onRefresh = useCallback(() => {
    setPulling(true);
    Promise.resolve(refetch()).finally(() => setPulling(false));
  }, [refetch]);
  return (
    <RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={colors.accent} colors={[colors.accent]} />
  );
}
