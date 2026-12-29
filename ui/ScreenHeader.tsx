/**
 * ScreenHeader — the one screen title bar.
 *
 * A large title (feed/list roots) or a compact back-header (detail screens). Core-owned so
 * a module never draws its own header or back button (UX.md §grammar). The back button is
 * a real 44pt target with a label for screen readers.
 */

import { useUiStrings } from './uiStrings';
import { useColors } from '../theme/ThemeProvider';
import { ChevronLeft, X } from 'lucide-react-native';
import { DirectionalIcon } from './DirectionalIcon';
import { BAR_TITLE_MAX_SCALE, headingMaxScale, isLargeText } from './largeText';
import { resolveButtonTreatment } from './buttonStyle';
import { SiteBrandTitle } from './SiteLogo';
import type { SiteBrand } from './siteLogoModel';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface ScreenHeaderProps {
  title: string;
  /** Show a back chevron and call this on press. Omit for a root screen. */
  onBack?: () => void;
  /** A presented modal: show a close ✕ instead of a back chevron (iOS modals never go "back"). */
  onClose?: () => void;
  /**
   * Large title (roots) vs compact centred title (detail). A root (no back, no close) draws one
   * row: large title at the start, `right` at the end (Instagram/Threads); no empty bar above it.
   */
  large?: boolean;
  /**
   * Trailing action(s), e.g. a compose or settings button. Laid out in a row; keep it to
   * 3 icons at most (that is what fits at 390pt) and put the rest in an ActionSheet.
   */
  right?: ReactNode;
  /**
   * Shown before the title: an Avatar in a conversation header (compact), or the
   * community's logo mark beside a large root title.
   */
  leading?: ReactNode;
  /** Compact only: a second line under the title, e.g. "Active now" or "3 members". */
  subtitle?: string;
  /** Compact only: makes the title block a button, e.g. open the other member's profile. */
  onTitlePress?: () => void;
  /**
   * The first tab of every app: the site's identity (its square icon and name, else its logo,
   * else its name) in place of `leading` and the large title. Read it with `siteBrandFrom`.
   */
  brand?: SiteBrand;
}

export function ScreenHeader({ title, onBack, onClose, large = false, right, leading, subtitle, onTitlePress, brand }: ScreenHeaderProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const strings = useUiStrings();
  const largeTitle = (
    <Text
      accessibilityRole="header"
      style={[styles.largeTitle, { color: colors.ink }]}
      maxFontSizeMultiplier={headingMaxScale(30)}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.7}
    >
      {title}
    </Text>
  );

  if (large && !onBack && !onClose) {
    return (
      <View style={[styles.wrap, { paddingTop: insets.top, backgroundColor: colors.bg, borderBottomColor: 'transparent' }]}>
        <View style={[styles.largeRow, styles.rootRow]}>
          {brand ? <SiteBrandTitle brand={brand} /> : leading}
          {brand ? null : largeTitle}
          <View style={styles.spacer} />
          {right ? <View style={styles.rightSlot}>{right}</View> : null}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.wrap, { paddingTop: insets.top, backgroundColor: large ? colors.bg : colors.surface, borderBottomColor: large ? 'transparent' : colors.line }]}>
      <View style={styles.row}>
        {onClose ? (
          <Pressable accessibilityRole="button" accessibilityLabel={strings.close} hitSlop={8} onPress={onClose} style={styles.back}>
            <X size={24} color={colors.ink} />
          </Pressable>
        ) : onBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel={strings.back} hitSlop={8} onPress={onBack} style={styles.back}>
            <DirectionalIcon>
              <ChevronLeft size={26} color={colors.ink} />
            </DirectionalIcon>
          </Pressable>
        ) : (
          <View style={styles.back} />
        )}
        {!large ? (
          <Pressable
            disabled={!onTitlePress}
            onPress={onTitlePress}
            accessibilityRole={onTitlePress ? 'button' : 'header'}
            accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
            style={styles.titleBlock}
          >
            {leading}
            <View style={styles.titleText}>
              <Text style={[styles.compactTitle, { color: colors.ink }]} maxFontSizeMultiplier={BAR_TITLE_MAX_SCALE} numberOfLines={isLargeText() ? undefined : 1}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={[styles.subtitle, { color: colors.ink2 }]} numberOfLines={isLargeText() ? undefined : 1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </Pressable>
        ) : (
          <View style={styles.spacer} />
        )}
        <View style={styles.rightSlot}>{right}</View>
      </View>
      {large ? (
        <View style={styles.largeRow}>
          {leading}
          {largeTitle}
        </View>
      ) : null}
    </View>
  );
}

export interface HeaderActionProps {
  /** A verb: "Save", "Post", "Done". */
  label: string;
  onPress: () => void;
  /** Nothing to save yet. The label fades (still readable) and the tap does nothing. */
  disabled?: boolean;
  /** The save is in flight: a spinner in the label's place, taps ignored. */
  busy?: boolean;
}

/**
 * The header's text action (Edit profile's Save): accent text inset from the edge, a 44pt
 * target, the kit's disabled fade. Pass it as ScreenHeader's `right`; never a filled block button
 * in the corner.
 */
export function HeaderAction({ label, onPress, disabled = false, busy = false }: HeaderActionProps) {
  const colors = useColors();
  const { color } = resolveButtonTreatment('ghost', colors, disabled);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      hitSlop={4}
      style={styles.action}
    >
      {({ pressed }) =>
        busy ? (
          <ActivityIndicator color={color} />
        ) : (
          <Text style={[styles.actionText, { color }, pressed && styles.actionPressed]} numberOfLines={1} maxFontSizeMultiplier={BAR_TITLE_MAX_SCALE}>
            {label}
          </Text>
        )
      }
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 17, fontWeight: '600' },
  actionPressed: { opacity: 0.6 },
  wrap: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 8 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  spacer: { flex: 1 },
  titleBlock: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44 },
  titleText: { flexShrink: 1, alignItems: 'center' },
  compactTitle: { fontSize: 17, fontWeight: '700', textAlign: 'center' },
  subtitle: { fontSize: 12, textAlign: 'center' },
  largeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  // The trailing icons are 44pt and end flush with the 8pt bar inset, like the compact row.
  rootRow: { minHeight: 52, paddingTop: 4, paddingBottom: 4, paddingEnd: 8 },
  largeTitle: { flexShrink: 1, fontSize: 30, fontWeight: '800' },
  rightSlot: { minWidth: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
});
