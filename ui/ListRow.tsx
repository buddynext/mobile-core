/**
 * ListRow — the one row shape (UX.md §3: 1 row shape).
 *
 * Leading (avatar/icon) + title + optional subtitle + optional trailing (a button, a
 * chevron, a count). Used by members, spaces, notifications, conversations, settings — one
 * vocabulary so every list reads as one product. The whole row is one focus target with a
 * composed label; `trailing` sits beside it as a sibling, so a Follow or Join button there is
 * its own tap target and its own screen-reader element. Something that only shows (an icon, a
 * status, the words "Turn on") goes in `accessory`, inside the row's target, so a tap on it is a
 * tap on the row. Subtitles wrap to two lines. At large
 * text the trailing control moves under the text (iOS cells do the same), so the text keeps the
 * full width and a word never splits mid-word beside a button.
 */

import { useColors } from '../theme/ThemeProvider';
import { text } from '../theme/tokens';
import { ChevronRight } from 'lucide-react-native';
import { DirectionalIcon } from './DirectionalIcon';
import { isLargeText, ROW_HOST_MAX_SCALE, ROW_TITLE_MAX_SCALE } from './largeText';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  /** A control with its own tap (a button, a switch). It is outside the row's target. */
  trailing?: ReactNode;
  /** Something to look at, not a control: tapping it taps the row. Say it in `accessibilityLabel` when it carries meaning. */
  accessory?: ReactNode;
  /** Show a chevron (navigational row). Ignored when `trailing` is set. */
  chevron?: boolean;
  /**
   * Keep the subtitle on one line. `true` cuts in the middle (a host or URL keeps both ends);
   * `'tail'` cuts at the end (a sentence, e.g. why a member is suggested). Default wraps at large text.
   */
  subtitleSingleLine?: boolean | 'tail';
  onPress?: () => void;
  accessibilityLabel?: string;
  /** The chosen row, or the member's own (a leaderboard): tinted, and said to a screen reader. */
  selected?: boolean;
}

export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  accessory,
  chevron,
  subtitleSingleLine,
  onPress,
  accessibilityLabel,
  selected,
}: ListRowProps) {
  const colors = useColors();

  const stacked = !!trailing && isLargeText();
  const composedLabel = accessibilityLabel ?? (subtitle ? `${title}, ${subtitle}` : title);

  const content = (pressed: boolean) => (
    <View style={[styles.row, trailing ? styles.rowBeforeTrailing : null, (pressed || selected) && { backgroundColor: colors.surfaceSunken }]}>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.text}>
        <Text
          style={[styles.title, { color: colors.ink }]}
          numberOfLines={isLargeText() ? undefined : 2}
          maxFontSizeMultiplier={ROW_TITLE_MAX_SCALE}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[styles.subtitle, { color: colors.ink2 }]}
            numberOfLines={subtitleSingleLine ? 1 : isLargeText() ? undefined : 2}
            ellipsizeMode={subtitleSingleLine === 'tail' ? 'tail' : subtitleSingleLine ? 'middle' : undefined}
            maxFontSizeMultiplier={subtitleSingleLine ? ROW_HOST_MAX_SCALE : undefined}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {accessory}
      {!trailing && chevron ? (
        <DirectionalIcon>
          <ChevronRight size={20} color={colors.ink3} />
        </DirectionalIcon>
      ) : null}
    </View>
  );

  // A static row is still ONE focus target with the composed label (UX.md §3), it just isn't a button.
  const main = onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={composedLabel} accessibilityState={selected === undefined ? undefined : { selected }} onPress={onPress} style={trailing && !stacked ? styles.grow : null}>
      {/* Children function, not a style function: RN 0.88 drops layout from the latter. */}
      {({ pressed }) => content(pressed)}
    </Pressable>
  ) : (
    <View accessible accessibilityRole="text" accessibilityLabel={composedLabel} accessibilityState={selected === undefined ? undefined : { selected }} style={trailing && !stacked ? styles.grow : null}>
      {content(false)}
    </View>
  );

  if (!trailing) {
    return main;
  }
  // The trailing control (Follow, Join, a count) is a SIBLING of the row's target, never inside
  // it: a button in a button swallows taps, folds into the parent for VoiceOver, and is invalid DOM on web.
  return (
    <View style={stacked ? null : styles.line}>
      {main}
      <View style={stacked ? styles.trailingStacked : styles.trailing}>{trailing}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60, paddingVertical: 8 },
  leading: {},
  text: { flex: 1, minWidth: 0, justifyContent: 'center' },
  title: text.rowTitle,
  subtitle: text.rowSub,
  line: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1, minWidth: 0 },
  rowBeforeTrailing: { paddingEnd: 12 },
  trailing: { paddingEnd: 16 },
  trailingStacked: { alignItems: 'flex-start', paddingHorizontal: 16, paddingBottom: 12 },
});
