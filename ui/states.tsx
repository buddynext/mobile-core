/**
 * The async states — the visual side of selectAsyncState.
 *
 * Every async surface renders exactly one of these. Skeleton is shaped like real content
 * (never a centred spinner — UX.md §9). Error and Offline are DIFFERENT: offline has its
 * own copy ("Nothing saved here yet") and recovers on reconnect; its Retry is there because
 * the network status can lag the real connection, never as the only way out.
 */

import { drawIcon } from './drawIcon';
import { Button } from './Button';
import { headingMaxScale, LEAD_MAX_SCALE } from './largeText';
import { Shimmer, SkeletonBlock } from './skeletons';
import { useKeyboardVisible } from './useKeyboardVisible';
import { useUiStrings } from './uiStrings';
import { isNetworkOffline } from '../net/networkState';
import { useNetworkState } from '../net/useNetworkState';
import { useSiteReachable } from '../net/siteReachability';
import { openOnWebsite } from '../web/openOnWebsite';
import { resolveWebsiteUrl } from '../web/resolveWebsiteUrl';
import { useColors } from '../theme/ThemeProvider';
import { radius, space, type } from '../theme/tokens';
import { CircleAlert, WifiOff } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

export interface SkeletonProps {
  /**
   * 'block' (default): plain rounded blocks `height` tall. 'row': avatar circle and two text
   * lines (a member, space or conversation row). 'post': author row, two text lines and a
   * media block (a feed post).
   */
  shape?: 'block' | 'row' | 'post';
  /** Block height ('block' only). Default 72. */
  height?: number;
  /** How many to draw. Default 6 ('post': 2). */
  count?: number;
}

/** The loading skeleton, shaped like the content it stands in for; other shapes are in skeletons.tsx. */
export function Skeleton({ shape = 'block', height = 72, count }: SkeletonProps) {
  const colors = useColors();
  const n = count ?? (shape === 'post' ? 2 : 6);
  if (shape === 'row') {
    return (
      <Shimmer style={[styles.rows, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        {Array.from({ length: n }).map((_, i) => (
          <View key={i} style={styles.skelLine}>
            <SkeletonBlock width={44} height={44} round />
            <View style={styles.skelText}>
              <SkeletonBlock width="55%" height={14} />
              <SkeletonBlock width="35%" height={12} />
            </View>
          </View>
        ))}
      </Shimmer>
    );
  }
  if (shape === 'post') {
    return (
      <Shimmer style={styles.pad}>
        {Array.from({ length: n }).map((_, i) => (
          <View key={i} style={[styles.skelPost, { backgroundColor: colors.surface }]}>
            <View style={styles.skelLine}>
              <SkeletonBlock width={40} height={40} round />
              <View style={styles.skelText}>
                <SkeletonBlock width="45%" height={14} />
                <SkeletonBlock width="25%" height={12} />
              </View>
            </View>
            <SkeletonBlock width="85%" height={14} style={styles.skelInset} />
            <SkeletonBlock width="60%" height={14} style={styles.skelInset} />
            <SkeletonBlock aspectRatio={4 / 3} style={styles.skelMedia} />
          </View>
        ))}
      </Shimmer>
    );
  }
  return (
    <Shimmer style={styles.pad}>
      {Array.from({ length: n }).map((_, i) => (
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

/** Centred while it fits, scrolls when large text does not, and sits at the top clear of an open keyboard. */
function StateBody({ children }: { children: ReactNode }) {
  const typing = useKeyboardVisible();
  return (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={[styles.stateBody, typing && styles.top]}
      keyboardShouldPersistTaps="handled"
      // Large text can still reach under the keys: a drag closes them, even when the text itself would not scroll.
      keyboardDismissMode="on-drag"
      alwaysBounceVertical={typing}
    >
      {children}
    </ScrollView>
  );
}

export function EmptyState({ title, message, icon, action }: EmptyStateProps) {
  const colors = useColors();
  return (
    <StateBody>
      {icon ? <View style={[styles.icon, styles.disc, { backgroundColor: colors.surface, borderColor: colors.line }]}>{drawIcon(icon, { color: colors.accentInk, size: 28 })}</View> : null}
      <Text style={[styles.title, { color: colors.ink }]} maxFontSizeMultiplier={headingMaxScale(17)}>{title}</Text>
      {message ? <Text style={[styles.body, { color: colors.ink3 }]} maxFontSizeMultiplier={LEAD_MAX_SCALE}>{message}</Text> : null}
      {action ? (
        <View style={styles.action}>
          <Button label={action.label} variant="primary" onPress={action.onPress} />
        </View>
      ) : null}
    </StateBody>
  );
}

export interface ErrorStateProps {
  /** Retry handler. Omit it for errors a retry cannot fix (403, 404): no button is drawn. */
  onRetry?: () => void;
  /** Way out of a dead end: a Back button, drawn only when there is no Retry. Pass `() => backOrHome(router)`. */
  onBack?: () => void;
  /** Overrides the generic title, e.g. "This space is private". */
  title?: string;
  /** Overrides the generic body. */
  message?: string;
}

export function ErrorState({ onRetry, onBack, title, message }: ErrorStateProps) {
  const colors = useColors();
  const strings = useUiStrings();
  return (
    <StateBody>
      <View style={[styles.icon, styles.disc, { backgroundColor: colors.surface, borderColor: colors.line }]}><CircleAlert color={colors.ink2} size={28} /></View>
      <Text style={[styles.title, { color: colors.ink }]} maxFontSizeMultiplier={headingMaxScale(17)}>{title || strings.somethingWrong}</Text>
      <Text style={[styles.body, { color: colors.ink3 }]} maxFontSizeMultiplier={LEAD_MAX_SCALE}>{message || strings.couldNotLoad}</Text>
      {onRetry ? (
        <View style={styles.action}>
          {/* Retry text is the button's accentInk by construction — never invisible (F3). */}
          <Button label={strings.retry} variant="primary" onPress={onRetry} />
        </View>
      ) : onBack ? (
        <View style={styles.action}>
          <Button label={strings.back} variant="primary" onPress={onBack} />
        </View>
      ) : null}
    </StateBody>
  );
}

export interface OfflineStateProps {
  /**
   * Offline with nothing saved for this screen: says so ("Nothing saved here yet") and offers
   * Retry, because the network status can lag the real connection. AsyncBoundary passes its
   * refetch. Without it, the plain "You are offline" state that recovers on reconnect.
   */
  onRetry?: () => void;
}

export function OfflineState({ onRetry }: OfflineStateProps = {}) {
  const colors = useColors();
  const strings = useUiStrings();
  return (
    <StateBody>
      <View style={styles.icon}><WifiOff color={colors.ink3} size={40} /></View>
      <Text style={[styles.title, { color: colors.ink }]} maxFontSizeMultiplier={headingMaxScale(17)}>
        {onRetry ? strings.offlineEmptyTitle : strings.offlineTitle}
      </Text>
      <Text style={[styles.body, { color: colors.ink3 }]} maxFontSizeMultiplier={LEAD_MAX_SCALE}>{strings.offlineMessage}</Text>
      {onRetry ? (
        <View style={styles.action}>
          <Button label={strings.retry} variant="primary" onPress={onRetry} />
        </View>
      ) : null}
    </StateBody>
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

/** A page of the connected site, opened in the in-app browser (same check as WebsiteRow). */
export interface WebsiteTarget {
  siteUrl: string;
  /** Path on the site, e.g. "/members/me/media/". */
  path: string;
}

/**
 * The "Open on the website" action: the app's own handler, else the target when it stays on
 * the site, else none. The copy only mentions the website when this returns an action.
 */
function websiteAction(label: string, onOpenWebsite?: () => void, target?: WebsiteTarget): EmptyStateProps['action'] {
  if (onOpenWebsite) return { label, onPress: onOpenWebsite };
  if (target && resolveWebsiteUrl(target.siteUrl, target.path)) {
    return { label, onPress: () => void openOnWebsite(target.siteUrl, target.path) };
  }
  return undefined;
}

export interface ModuleMissingStateProps {
  /** The missing module's name as the site shows it, e.g. "MediaVerse". */
  moduleName: string;
  /** Offer the website (the feature may still work there) with the app's own handler. */
  onOpenWebsite?: () => void;
  /** Or: the page to open on the website; the kit opens it in the in-app browser. */
  openOnWebsite?: WebsiteTarget;
  icon?: EmptyStateProps['icon'];
}

/**
 * The site lacks a plugin or module this screen needs. Calm, no Retry: retrying cannot install
 * it. It never says "use the website" without the button that does it.
 */
export function ModuleMissingState({ moduleName, onOpenWebsite, openOnWebsite: target, icon }: ModuleMissingStateProps) {
  const strings = useUiStrings();
  const fill = (text: string) => text.split('{module}').join(moduleName);
  const action = websiteAction(strings.openOnWebsite, onOpenWebsite, target);
  return (
    <EmptyState
      title={fill(strings.moduleMissingTitle)}
      message={fill(action ? strings.moduleMissingMessage : strings.moduleMissingMessageNoWebsite)}
      icon={icon}
      action={action}
    />
  );
}

export interface AccessOnHoldStateProps {
  /** The server's own reason (the 403 body's message), shown instead of the generic copy. */
  message?: string;
  onOpenWebsite?: () => void;
  /** Or: the account page to open on the website (in-app browser). */
  openOnWebsite?: WebsiteTarget;
  icon?: EmptyStateProps['icon'];
}

/** A 403 that means the member's access is paused, not that the thing is private. No Retry. */
export function AccessOnHoldState({ message, onOpenWebsite, openOnWebsite: target, icon }: AccessOnHoldStateProps) {
  const strings = useUiStrings();
  const action = websiteAction(strings.openOnWebsite, onOpenWebsite, target);
  return (
    <EmptyState
      title={strings.accessOnHoldTitle}
      message={message || (action ? strings.accessOnHoldMessage : strings.accessOnHoldMessageNoWebsite)}
      icon={icon}
      action={action}
    />
  );
}

export function InlineSpinner() {
  const colors = useColors();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.accentBorder} />
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { padding: space.lg, gap: space.md },
  skelRow: { borderRadius: radius.md },
  // The white sheet the rows arrive on (`inSheet`).
  rows: { paddingVertical: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  skelLine: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 60, paddingVertical: space.sm },
  skelText: { flex: 1, gap: space.sm },
  skelInset: { marginHorizontal: space.lg },
  skelMedia: { borderRadius: 0, marginTop: space.xs },
  skelPost: { borderRadius: radius.md, paddingVertical: space.md, gap: space.sm, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl, gap: space.sm },
  fill: { flex: 1 },
  stateBody: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl, gap: space.sm },
  top: { justifyContent: 'flex-start' },
  title: { fontSize: type.headline.fontSize, fontWeight: '700', textAlign: 'center' },
  body: { ...type.body, textAlign: 'center', maxWidth: 320 },
  action: { marginTop: space.lg },
  disc: { borderWidth: StyleSheet.hairlineWidth },
  icon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  bar: { paddingVertical: space.sm, paddingHorizontal: space.lg, alignItems: 'center' },
  barText: { fontSize: type.footnote.fontSize, fontWeight: '600' },
});
