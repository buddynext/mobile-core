/**
 * SegmentedControl — switch between a few views of one screen (Posts / Albums / Saved,
 * Followers / Following, All / Requests). Not navigation: the screen stays, its content swaps.
 * Each segment is a 44pt tab with its selected state announced to screen readers.
 */
import { isLargeText, SEGMENT_LABEL_MAX_SCALE } from './largeText';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '../theme/ThemeProvider';

export interface Segment<K extends string> {
  key: K;
  label: string;
  /** Optional leading icon (any element, e.g. a lucide icon). */
  icon?: ReactNode;
  /** Optional count shown after the label. */
  count?: number;
}

export interface SegmentedControlProps<K extends string> {
  segments: Segment<K>[];
  value: K;
  onChange: (key: K) => void;
  /** 'pill' (default): filled selected segment. 'underline': tab bar with an accent rule. */
  variant?: 'pill' | 'underline';
}

export function SegmentedControl<K extends string>({ segments, value, onChange, variant = 'pill' }: SegmentedControlProps<K>) {
  const colors = useColors();
  const underline = variant === 'underline';
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.row,
        underline
          ? { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }
          : { backgroundColor: colors.surfaceSunken, borderRadius: 12, padding: 3 },
      ]}
    >
      {segments.map((s) => {
        const on = s.key === value;
        const color = on ? (underline ? colors.accentInk : colors.ink) : colors.ink3;
        return (
          <Pressable
            key={s.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={s.count != null ? `${s.label}, ${s.count}` : s.label}
            onPress={() => !on && onChange(s.key)}
            style={[
              styles.segment,
              underline
                ? { borderBottomWidth: 2, borderBottomColor: on ? colors.accentBorder : 'transparent' }
                : on && { backgroundColor: colors.surface, borderRadius: 9 },
            ]}
          >
            {s.icon}
            <Text style={[styles.label, { color, fontWeight: on ? '700' : '500' }]} numberOfLines={isLargeText() ? undefined : 1} maxFontSizeMultiplier={SEGMENT_LABEL_MAX_SCALE}>
              {s.label}
              {s.count != null ? ` ${s.count}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  segment: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
  label: { fontSize: 14 },
});
