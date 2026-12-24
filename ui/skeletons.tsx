/**
 * Skeleton variants (1.10.0), each shaped like the content it stands in for so nothing
 * shifts when it loads: media card, grid tile, story ring, chat bubble, and the list row
 * (`Skeleton` in states.tsx). Blocks use `line`: `surfaceSunken` is almost the page's own
 * colour, so a loading page looked empty. One shimmer per skeleton pulses the whole shape; it
 * is still under Reduce Motion.
 */

import { shimmerPlan } from './shimmer';
import { useUiStrings } from './uiStrings';
import { useColors, useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

/** The pulsing wrapper every skeleton shares; announced once as "Loading". */
export function Shimmer({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { motionEnabled } = useTheme();
  const strings = useUiStrings();
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const plan = shimmerPlan(motionEnabled);
    if (!plan.animate) {
      opacity.setValue(plan.opacity);
      return;
    }
    const half = plan.durationMs;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: plan.to, duration: half, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: plan.from, duration: half, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [motionEnabled, opacity]);

  return (
    <Animated.View style={[style, { opacity }]} accessibilityLabel={strings.loading} accessibilityRole="progressbar">
      {children}
    </Animated.View>
  );
}

/** A list of ObjectCards while it loads. */
export function ObjectCardSkeleton({ count = 5 }: { count?: number }) {
  const colors = useColors();
  return (
    <Shimmer style={styles.stack}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={[styles.object, { backgroundColor: colors.surface }]}>
          <SkeletonBlock width={88} height={88} />
          <View style={styles.lines}>
            <SkeletonBlock width="80%" height={16} />
            <SkeletonBlock width="60%" height={12} />
            <SkeletonBlock width="40%" height={12} />
          </View>
        </View>
      ))}
    </Shimmer>
  );
}

/** A detail page while it loads: the Hero, then one card. */
export function DetailSkeleton({ cover = true }: { cover?: boolean }) {
  const colors = useColors();
  return (
    <Shimmer>
      <View style={{ backgroundColor: colors.surface }}>
        {cover ? <SkeletonBlock aspectRatio={16 / 9} style={styles.square} /> : null}
        <View style={styles.detail}>
          <SkeletonBlock width="75%" height={24} />
          <SkeletonBlock width="50%" height={14} />
        </View>
      </View>
      <View style={styles.stack}>
        <View style={[styles.card, styles.detail, { backgroundColor: colors.surface }]}>
          <SkeletonBlock width="70%" height={16} />
          <SkeletonBlock width="60%" height={16} />
          <SkeletonBlock width="65%" height={16} />
        </View>
      </View>
    </Shimmer>
  );
}

/** One grey shape: a fixed height, or an aspect ratio for media. */
export function SkeletonBlock({
  width = '100%',
  height,
  aspectRatio,
  round,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  aspectRatio?: number;
  round?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const corner = round && height ? height / 2 : radius.sm;
  return <View style={[{ width, height, aspectRatio, borderRadius: corner, backgroundColor: colors.line }, style]} />;
}

export interface MediaCardSkeletonProps {
  /** Width / height of the media, as the real card draws it. Default 1 (square). */
  aspectRatio?: number;
  count?: number;
}

/** Author row, media, action row: a feed card. */
export function MediaCardSkeleton({ aspectRatio = 1, count = 2 }: MediaCardSkeletonProps) {
  const colors = useColors();
  return (
    <Shimmer style={styles.stack}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={styles.author}>
            <SkeletonBlock width={36} height={36} round />
            <View style={styles.lines}>
              <SkeletonBlock width="45%" height={12} />
              <SkeletonBlock width="25%" height={10} />
            </View>
          </View>
          <SkeletonBlock aspectRatio={aspectRatio} style={styles.square} />
          <View style={styles.actions}>
            <SkeletonBlock width={56} height={20} />
            <SkeletonBlock width={56} height={20} />
          </View>
        </View>
      ))}
    </Shimmer>
  );
}

export interface GridTileSkeletonProps {
  /** Width / height of each tile. Default 1 (square). */
  aspectRatio?: number;
  columns?: number;
  count?: number;
}

/** A grid of media tiles. */
export function GridTileSkeleton({ aspectRatio = 1, columns = 3, count = 9 }: GridTileSkeletonProps) {
  const cols = Math.max(1, Math.floor(columns));
  return (
    <Shimmer style={styles.grid}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={{ width: `${100 / cols}%`, padding: 1 }}>
          <SkeletonBlock aspectRatio={aspectRatio} style={styles.square} />
        </View>
      ))}
    </Shimmer>
  );
}

/** A row of story rings with a name under each. */
export function StoryRingSkeleton({ count = 6, size = 64 }: { count?: number; size?: number }) {
  return (
    <Shimmer style={styles.stories}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={[styles.story, { width: size }]}>
          <SkeletonBlock width={size} height={size} round />
          <SkeletonBlock width={size * 0.75} height={10} />
        </View>
      ))}
    </Shimmer>
  );
}

/** A thread: bubbles alternating between the other member (start) and me (end). */
export function ChatBubbleSkeleton({ count = 6 }: { count?: number }) {
  const widths: DimensionValue[] = ['62%', '45%', '70%', '38%', '55%'];
  return (
    <Shimmer style={styles.stack}>
      {Array.from({ length: count }).map((_, i) => {
        const mine = i % 2 === 1;
        return (
          <View key={i} style={[styles.bubbleRow, { justifyContent: mine ? 'flex-end' : 'flex-start' }]}>
            {mine ? null : <SkeletonBlock width={28} height={28} round />}
            <SkeletonBlock width={widths[i % widths.length]} height={i % 3 === 0 ? 56 : 36} style={styles.bubble} />
          </View>
        );
      })}
    </Shimmer>
  );
}

const styles = StyleSheet.create({
  stack: { padding: space.lg, gap: space.md },
  card: { borderRadius: radius.md, overflow: 'hidden' },
  object: { flexDirection: 'row', gap: space.md, padding: space.md, borderRadius: radius.lg },
  detail: { padding: space.lg, gap: space.md },
  author: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  lines: { flex: 1, gap: space.sm },
  actions: { flexDirection: 'row', gap: space.md, padding: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  stories: { flexDirection: 'row', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  story: { alignItems: 'center', gap: space.xs },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  bubble: { borderRadius: radius.lg },
  square: { borderRadius: 0 },
});
