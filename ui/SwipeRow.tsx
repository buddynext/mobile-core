/**
 * SwipeRow — a list row with swipe actions on its leading and/or trailing side.
 *
 * Swipe toward the end edge to reveal `leadingActions`, toward the start edge for
 * `trailingActions`; both mirror under RTL. Built on PanResponder + Animated (no native
 * gesture dependency). Screen readers get every action as a custom action on the row, so the
 * gesture is never the only way in. A tap on an open row closes it; a tap on a closed row runs
 * `onPress`.
 *
 * Put the row's tap on SwipeRow (`onPress`) and pass non-pressable content (e.g. a ListRow
 * without onPress): a Pressable inside a Pressable swallows taps.
 *
 *   <SwipeRow
 *     accessibilityLabel={title}
 *     onPress={() => open(item)}
 *     trailingActions={[{ key: 'delete', label: t('delete'), tone: 'destructive', icon: (p) => <Trash2 {...p} />, onPress: () => confirmDelete(item) }]}
 *   >
 *     <ListRow title={title} subtitle={when} />
 *   </SwipeRow>
 */

import type { ReactNode } from 'react';
import { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useColors, useTheme } from '../theme/ThemeProvider';
import { space, type } from '../theme/tokens';
import { drawIcon } from './drawIcon';
import { PILL_LABEL_MAX_SCALE } from './largeText';
import {
  clampOffset,
  findSwipeAction,
  settleOffset,
  shouldCaptureSwipe,
  SWIPE_ACTION_WIDTH,
  swipeA11yActions,
  swipeActionColors,
  toPhysical,
  type SwipeAction,
} from './swipeRowModel';

export type { SwipeAction } from './swipeRowModel';

export interface SwipeRowProps {
  children: ReactNode;
  /** Revealed by swiping toward the end edge (right in LTR). First action sits at the start edge. */
  leadingActions?: SwipeAction[];
  /** Revealed by swiping toward the start edge (left in LTR). First action sits at the end edge. */
  trailingActions?: SwipeAction[];
  /** What the row does on a tap. */
  onPress?: () => void;
  /** What a long press does on a closed row (e.g. start multi-select); ignored while open. */
  onLongPress?: () => void;
  /** The row's screen-reader label (the row is one focus target carrying the actions). */
  accessibilityLabel: string;
  /** The row's own colour (an unread tint, or the page behind a flat list). Default `surface`. Solid only: the actions sit under the row. */
  background?: string;
}

const useNativeDriver = Platform.OS !== 'web';

export function SwipeRow({ children, leadingActions = [], trailingActions = [], onPress, onLongPress, accessibilityLabel, background }: SwipeRowProps) {
  const colors = useColors();
  const { isRTL, motionEnabled } = useTheme();
  const x = useRef(new Animated.Value(0)).current;
  const offset = useRef(0);
  const start = useRef(0);
  const [open, setOpen] = useState(false);
  const leadingWidth = leadingActions.length * SWIPE_ACTION_WIDTH;
  const trailingWidth = trailingActions.length * SWIPE_ACTION_WIDTH;

  const moveTo = (to: number) => {
    offset.current = to;
    setOpen(to !== 0);
    if (motionEnabled) {
      Animated.spring(x, { toValue: to, useNativeDriver, bounciness: 0, speed: 20 }).start();
    } else {
      x.setValue(to);
    }
  };
  const moveToRef = useRef(moveTo);
  moveToRef.current = moveTo;

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => shouldCaptureSwipe(g.dx, g.dy),
        onPanResponderGrant: () => {
          start.current = offset.current;
          // Continue from where a still-moving row actually is, not where it was heading.
          x.stopAnimation((value) => {
            offset.current = value;
            start.current = value;
          });
        },
        onPanResponderMove: (_e, g) => {
          offset.current = clampOffset(start.current + toPhysical(g.dx, isRTL), leadingWidth, trailingWidth);
          x.setValue(offset.current);
        },
        onPanResponderRelease: (_e, g) =>
          moveToRef.current(settleOffset(offset.current, toPhysical(g.vx, isRTL), leadingWidth, trailingWidth)),
        onPanResponderTerminate: () => moveToRef.current(settleOffset(offset.current, 0, leadingWidth, trailingWidth)),
        // Once a swipe has started, a parent list may not take it over mid-drag.
        onPanResponderTerminationRequest: () => false,
      }),
    [x, isRTL, leadingWidth, trailingWidth]
  );

  const translateX = useMemo(() => (isRTL ? Animated.multiply(x, -1) : x), [x, isRTL]);
  const all = [...leadingActions, ...trailingActions];
  const run = (action: SwipeAction) => {
    moveTo(0);
    action.onPress();
  };

  const renderAction = (action: SwipeAction) => {
    const { bg, fg } = swipeActionColors(action.tone, colors);
    return (
      <Pressable
        key={action.key}
        onPress={() => run(action)}
        accessibilityRole="button"
        accessibilityLabel={action.label}
        style={({ pressed }) => [styles.action, { backgroundColor: bg, opacity: pressed ? 0.85 : 1 }]}
      >
        {action.icon ? drawIcon(action.icon, { color: fg, size: 22 }) : null}
        <Text style={[styles.actionLabel, { color: fg }]} numberOfLines={2} maxFontSizeMultiplier={PILL_LABEL_MAX_SCALE}>
          {action.label}
        </Text>
      </Pressable>
    );
  };

  // The buttons under the row are for sighted touch only: screen readers use the row's actions.
  const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

  return (
    <View style={styles.wrap}>
      {leadingWidth > 0 ? (
        <View style={[styles.actions, styles.leading]} {...hidden}>
          {leadingActions.map(renderAction)}
        </View>
      ) : null}
      {trailingWidth > 0 ? (
        <View style={[styles.actions, styles.trailing]} {...hidden}>
          {[...trailingActions].reverse().map(renderAction)}
        </View>
      ) : null}
      <Animated.View
        {...responder.panHandlers}
        style={{ transform: [{ translateX }] }}
      >
        <Pressable
          onPress={() => (offset.current !== 0 ? moveTo(0) : onPress?.())}
          onLongPress={onLongPress ? () => offset.current === 0 && onLongPress() : undefined}
          accessibilityRole={onPress ? 'button' : undefined}
          accessibilityLabel={accessibilityLabel}
          accessibilityActions={swipeA11yActions(all)}
          onAccessibilityAction={(e) => {
            const action = findSwipeAction(all, e.nativeEvent.actionName);
            if (action) run(action);
          }}
          style={({ pressed }) => ({ backgroundColor: pressed && onPress && !open ? colors.surfaceSunken : (background ?? colors.surface) })}
        >
          {children}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
  actions: { position: 'absolute', top: 0, bottom: 0, flexDirection: 'row' },
  leading: { start: 0 },
  trailing: { end: 0 },
  action: { width: SWIPE_ACTION_WIDTH, alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingHorizontal: space.xs },
  actionLabel: { fontSize: type.caption.fontSize, lineHeight: type.caption.lineHeight, fontWeight: '600', textAlign: 'center' },
});
