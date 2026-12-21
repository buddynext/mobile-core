/**
 * Badge (a count pill) and Chip (a filter/label pill) — the small status vocabulary.
 *
 * Badge is for unread counts (caps at 99+); Chip is for filter strips and tags. A selected
 * chip is a FILL, so it takes the fill pair `accent` + `accentFg` (never `accentInk`, which is
 * the accent as text: light violet in dark, where white on it fails AA).
 */

import { useColors } from '../theme/ThemeProvider';
import { isLargeText, PILL_LABEL_MAX_SCALE } from './largeText';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export function Badge({ count }: { count: number }) {
  const colors = useColors();
  if (count <= 0) {
    return null;
  }
  return (
    <View style={[styles.badge, { backgroundColor: colors.dangerFill }]}>
      <Text style={styles.badgeText} maxFontSizeMultiplier={1}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** Longest the pill may grow; longer labels end in an ellipsis. Default 220. */
  maxWidth?: number;
}

export function Chip({ label, selected = false, onPress, maxWidth = 220 }: ChipProps) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      // The pill is 34pt at normal text and grows with large text (minHeight, never a fixed height); the slop makes the target 44pt.
      hitSlop={CHIP_HIT_SLOP}
      style={[
        styles.chip,
        {
          maxWidth,
          backgroundColor: selected ? colors.accent : colors.surfaceSunken,
          // A pale brand cannot hold a shape on its own (accentMeetsAA false): its 3:1 border does.
          borderColor: selected ? (colors.accentMeetsAA ? colors.accent : colors.accentBorder) : colors.line,
        },
      ]}
    >
      <Text numberOfLines={isLargeText() ? undefined : 1} maxFontSizeMultiplier={PILL_LABEL_MAX_SCALE} style={[styles.chipText, { color: selected ? colors.accentFg : colors.ink2 }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const CHIP_HIT_SLOP = { top: 5, bottom: 5, left: 0, right: 0 };

const styles = StyleSheet.create({
  badge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  chip: { paddingHorizontal: 14, paddingVertical: 6, minHeight: 34, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 14, fontWeight: '600' },
});
