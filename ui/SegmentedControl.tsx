/**
 * SegmentedControl — switch between a few views of one screen (Posts / Albums / Saved,
 * Followers / Following, All / Requests). Not navigation: the screen stays, its content swaps.
 * Each segment is a 44pt tab with its selected state announced to screen readers.
 */
import { centredOffset } from './chipRowModel';
import { useIsRTL } from './useIsRTL';
import { isLargeText, SEGMENT_LABEL_MAX_SCALE } from './largeText';
import { useCallback, useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
  /** For more tabs than fit side by side: each takes the width of its words and the bar scrolls sideways. */
  scroll?: boolean;
}

export function SegmentedControl<K extends string>({ segments, value, onChange, variant = 'pill', scroll }: SegmentedControlProps<K>) {
  const colors = useColors();
  const underline = variant === 'underline';
  const isRTL = useIsRTL();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const boxes = useRef(new Map<string, { x: number; width: number }>());
  const viewport = useRef(0);
  const content = useRef(0);
  // The chosen tab is brought into view: chosen at the edge it would stay half off the screen.
  const reveal = useCallback(
    (animated: boolean) => {
      const box = boxes.current.get(value);
      // Browsers count a right-to-left scroll from the other end, so the bar stays where it is there.
      if (!scroll || !box || !viewport.current || !content.current || (isRTL && Platform.OS === 'web')) return;
      scroller.current?.scrollTo({ x: centredOffset(box, viewport.current, content.current), animated });
    },
    [scroll, value, isRTL]
  );
  useEffect(() => reveal(true), [reveal]);
  const bar = (
    <View
      accessibilityRole="tablist"
      style={[
        styles.row,
        scroll && styles.grow,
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
            onLayout={scroll ? ({ nativeEvent: { layout } }) => void boxes.current.set(s.key, layout) : undefined}
            style={[
              styles.segment,
              scroll && styles.ownWidth,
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
  return scroll ? (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.grow}
      onLayout={(e) => {
        viewport.current = e.nativeEvent.layout.width;
        reveal(false);
      }}
      onContentSizeChange={(width) => {
        content.current = width;
        reveal(false);
      }}
    >
      {bar}
    </ScrollView>
  ) : (
    bar
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  segment: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
  // Spare width is shared, so a short bar still fills the screen.
  grow: { flexGrow: 1 },
  ownWidth: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: 16 },
  label: { fontSize: 14 },
});
