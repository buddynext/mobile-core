/**
 * The async states — the visual side of selectAsyncState.
 *
 * Every async surface renders exactly one of these. Skeleton is shaped like real content
 * (never a centred spinner — UX.md §9). Error and Offline are DIFFERENT: offline has its
 * own copy and no retry (it recovers on reconnect), because a "Try again" button that
 * cannot work while the radio is off is the shipped bug this split exists to kill.
 */

import { Button } from './Button';
import { headingMaxScale } from './largeText';
import { Shimmer, SkeletonBlock } from './skeletons';
import { useUiStrings } from './uiStrings';
import { isNetworkOffline } from '../net/networkState';
import { useNetworkState } from '../net/useNetworkState';
import { useSiteReachable } from '../net/siteReachability';
import { useColors } from '../theme/ThemeProvider';
import { radius, space, type } from '../theme/tokens';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

/** The list-row skeleton. Since 1.10.0 it shimmers (still under Reduce Motion); other shapes are in skeletons.tsx. */
export function Skeleton({ height = 72, count = 6 }: { height?: number; count?: number }) {
  return (
    <Shimmer style={styles.pad}>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonBlock key={i} height={height} style={styles.skelRow} />
      ))}
    </Shimmer>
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
      <Text style={[styles.title, { color: colors.ink }]} maxFontSizeMultiplier={headingMaxScale(17)}>{title}</Text>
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
      <Text style={[styles.title, { color: colors.ink }]} maxFontSizeMultiplier={headingMaxScale(17)}>{title || strings.somethingWrong}</Text>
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
      <Text style={[styles.title, { color: colors.ink }]} maxFontSizeMultiplier={headingMaxScale(17)}>{strings.offlineTitle}</Text>
      <Text style={[styles.body, { color: colors.ink3 }]}>{strings.offlineMessage}</Text>
      {/* No retry — reconnecting recovers it. */}
    </View>
  );
}

/**
 * Shown above cached content while offline, or while the active site does not answer
 * (setSiteReachable). Device offline wins; 'unknown' network with a reachable site draws nothing.
 */
export function OfflineBar() {
  const colors = useColors();
  const strings = useUiStrings();
  const network = useNetworkState();
  const siteReachable = useSiteReachable();
  const offline = isNetworkOffline(network);
  if (!offline && siteReachable) {
    return null;
  }
  return (
    <View style={[styles.bar, { backgroundColor: colors.warningBg }]} accessibilityRole="alert">
      <Text style={[styles.barText, { color: colors.warning }]}>{offline ? strings.offlineBar : strings.siteUnreachableBar}</Text>
    </View>
  );
}

export interface ModuleMissingStateProps {
  /** The missing module's name as the site shows it, e.g. "MediaVerse". */
  moduleName: string;
  /** Offer the website (the feature may still work there). */
  onOpenWebsite?: () => void;
  icon?: EmptyStateProps['icon'];
}

/** The site lacks a plugin or module this screen needs. Calm, no Retry: retrying cannot install it. */
export function ModuleMissingState({ moduleName, onOpenWebsite, icon }: ModuleMissingStateProps) {
  const strings = useUiStrings();
  const fill = (text: string) => text.split('{module}').join(moduleName);
  return (
    <EmptyState
      title={fill(strings.moduleMissingTitle)}
      message={fill(strings.moduleMissingMessage)}
      icon={icon}
      action={onOpenWebsite ? { label: strings.openOnWebsite, onPress: onOpenWebsite } : undefined}
    />
  );
}

export interface AccessOnHoldStateProps {
  /** The server's own reason (the 403 body's message), shown instead of the generic copy. */
  message?: string;
  onOpenWebsite?: () => void;
  icon?: EmptyStateProps['icon'];
}

/** A 403 that means the member's access is paused, not that the thing is private. No Retry. */
export function AccessOnHoldState({ message, onOpenWebsite, icon }: AccessOnHoldStateProps) {
  const strings = useUiStrings();
  return (
    <EmptyState
      title={strings.accessOnHoldTitle}
      message={message || strings.accessOnHoldMessage}
      icon={icon}
      action={onOpenWebsite ? { label: strings.openOnWebsite, onPress: onOpenWebsite } : undefined}
    />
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
