/**
 * The async states — the visual side of selectAsyncState.
 *
 * Every async surface renders exactly one of these. Skeleton is shaped like real content
 * (never a centred spinner — UX.md §9). Error and Offline are DIFFERENT: offline has its
 * own copy and no retry (it recovers on reconnect), because a "Try again" button that
 * cannot work while the radio is off is the shipped bug this split exists to kill.
 */

import { Button } from './Button';
import { useUiStrings } from './uiStrings';
import { useNetworkState } from '../net/useNetworkState';
import { useColors } from '../theme/ThemeProvider';
import { radius, space, type } from '../theme/tokens';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

export function Skeleton({ height = 72, count = 6 }: { height?: number; count?: number }) {
  const colors = useColors();
  const strings = useUiStrings();
  return (
    <View style={styles.pad} accessibilityLabel={strings.loading} accessibilityRole="progressbar">
      {Array.from({ length: count }).map((_, i) => (
        <View
          key={i}
          style={[styles.skelRow, { height, backgroundColor: colors.surfaceSunken }]}
        />
      ))}
    </View>
  );
}

export interface EmptyStateProps {
  title: string;
  /** Optional since 1.8.1: some empty states need only a title. */
  message?: string;
  /** Optional icon above the title (1.8.1), drawn in the muted ink colour. */
  icon?: (props: { color: string; size: number }) => ReactNode;
  /** REQUIRED by AsyncBoundary's type — an empty screen must answer "what next?". */
  action?: { label: string; onPress: () => void };
}

export function EmptyState({ title, message, icon, action }: EmptyStateProps) {
  const colors = useColors();
  return (
    <View style={styles.center}>
      {icon ? <View style={styles.icon}>{icon({ color: colors.ink3, size: 40 })}</View> : null}
      <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
      {message ? <Text style={[styles.body, { color: colors.ink3 }]}>{message}</Text> : null}
      {action ? (
        <View style={styles.action}>
          <Button label={action.label} variant="primary" onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}

export interface ErrorStateProps {
  /** Retry handler. Omit it for errors a retry cannot fix (403, 404): no button is drawn. */
  onRetry?: () => void;
  /** Overrides the generic title, e.g. "This space is private". */
  title?: string;
  /** Overrides the generic body. */
  message?: string;
}

export function ErrorState({ onRetry, title, message }: ErrorStateProps) {
  const colors = useColors();
  const strings = useUiStrings();
  return (
    <View style={styles.center}>
      <Text style={[styles.title, { color: colors.ink }]}>{title || strings.somethingWrong}</Text>
      <Text style={[styles.body, { color: colors.ink3 }]}>{message || strings.couldNotLoad}</Text>
      {onRetry ? (
        <View style={styles.action}>
          {/* Retry text is the button's accentInk by construction — never invisible (F3). */}
          <Button label={strings.retry} variant="primary" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

export function OfflineState() {
  const colors = useColors();
  const strings = useUiStrings();
  return (
    <View style={styles.center}>
      <Text style={[styles.title, { color: colors.ink }]}>{strings.offlineTitle}</Text>
      <Text style={[styles.body, { color: colors.ink3 }]}>{strings.offlineMessage}</Text>
      {/* No retry — reconnecting recovers it. */}
    </View>
  );
}

/** The bar shown above cached content while offline (the 'stale' state). */
/**
 * Shown above cached content while offline. Since 1.8.1 it reads useNetworkState(): when
 * expo-network says the device is online it draws nothing; without expo-network it trusts
 * the caller that rendered it.
 */
export function OfflineBar() {
  const colors = useColors();
  const strings = useUiStrings();
  const network = useNetworkState();
  if (network.known && network.online) {
    return null;
  }
  return (
    <View style={[styles.bar, { backgroundColor: colors.warningBg }]}>
      <Text style={[styles.barText, { color: colors.warning }]}>{strings.offlineBar}</Text>
    </View>
  );
}

export function InlineSpinner() {
  const colors = useColors();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.accentInk} />
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { padding: space.lg, gap: space.md },
  skelRow: { borderRadius: radius.md },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl, gap: space.sm },
  title: { fontSize: type.headline.fontSize, fontWeight: '700', textAlign: 'center' },
  body: { ...type.body, textAlign: 'center', maxWidth: 320 },
  action: { marginTop: space.lg },
  icon: { marginBottom: space.xs },
  bar: { paddingVertical: space.sm, paddingHorizontal: space.lg, alignItems: 'center' },
  barText: { fontSize: type.footnote.fontSize, fontWeight: '600' },
});
