/**
 * Badge (a count pill) and Chip (a filter/label pill) — the small status vocabulary.
 *
 * Badge is for unread counts (caps at 99+); Chip is for filter strips and tags. A selected
 * chip is a FILL, so it takes the fill pair `accent` + `accentFg` (never `accentInk`, which is
 * the accent as text: light violet in dark, where white on it fails AA).
 */

import { drawIcon } from './drawIcon';
import { useColors } from '../theme/ThemeProvider';
import { isLargeText, PILL_LABEL_MAX_SCALE } from './largeText';
import type { ReactNode } from 'react';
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
  /** Leave out for a plain tag: it then has no button role and lets the tap through. */
  onPress?: () => void;
  /** Icon before the label; called with the label colour. */
  icon?: (props: { color: string; size: number }) => ReactNode;
  /** Longest the pill may grow; longer labels end in an ellipsis. Default 220. */
  maxWidth?: number;
}

/** The drawn pill, without a tap of its own: Chip and ChipRow put it inside theirs. */
export function ChipPill({ label, selected = false, count, icon }: { label: string; selected?: boolean; count?: number; icon?: (props: { color: string; size: number }) => ReactNode }) {
  const colors = useColors();
  const ink = selected ? colors.accentFg : colors.ink2;
  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: selected ? colors.accent : colors.surfaceSunken,
          borderColor: selected ? colors.accent : colors.line,
        },
      ]}
    >
      {icon ? drawIcon(icon, { color: ink, size: 16 }) : null}
      <Text numberOfLines={isLargeText() ? undefined : 1} maxFontSizeMultiplier={PILL_LABEL_MAX_SCALE} style={[styles.chipText, { color: ink }]}>
        {count === undefined ? label : `${label} ${count}`}
      </Text>
    </View>
  );
}

export function Chip({ label, selected = false, onPress, icon, maxWidth = 220 }: ChipProps) {
  const pill = <ChipPill label={label} selected={selected} icon={icon} />;
  // A static tag is not a button: as one it swallowed the tap meant for the card around it.
  if (!onPress) {
    return <View style={{ maxWidth }}>{pill}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      // The 34pt pill sits in a 44pt tap box made of real layout, not hitSlop (web ignores hitSlop);
      // the box grows with large text because the pill does.
      style={[styles.chipTarget, { maxWidth }]}
    >
      {pill}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  chipTarget: { minHeight: 44, justifyContent: 'center' },
  chip: { paddingHorizontal: 14, paddingVertical: 6, minHeight: 34, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  chipText: { flexShrink: 1, fontSize: 14, fontWeight: '600' },
});
