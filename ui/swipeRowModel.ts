/**
 * SwipeRow's pure decisions (no react-native, so node jest tests them). Offsets here are
 * LOGICAL: positive reveals the leading (start-side) actions, negative the trailing ones, in
 * both directions. `toPhysical` turns one into the screen translateX, so RTL mirrors in one place.
 */

import type { ReactNode } from 'react';
import type { Colors } from '../theme/semantic';

export interface SwipeAction {
  /** Unique within the row; also the screen-reader action name. */
  key: string;
  /** Shown under the icon and read by screen readers. */
  label: string;
  onPress: () => void;
  icon?: (props: { color: string; size: number }) => ReactNode;
  /** 'accent' (default), 'neutral' or 'destructive'. A destructive action still needs a confirm or an undo from the caller. */
  tone?: 'accent' | 'neutral' | 'destructive';
}

/** Each action button's width: a full-height 80pt target, well past 44x44. */
export const SWIPE_ACTION_WIDTH = 80;

/** Physical dx (or vx) -> logical, and back: the same flip both ways. */
export function toPhysical(value: number, isRTL: boolean): number {
  return isRTL ? -value : value;
}

/** Take the gesture only for a clear horizontal drag, so vertical list scrolling is never stolen. */
export function shouldCaptureSwipe(dx: number, dy: number): boolean {
  return Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5;
}

export function clampOffset(offset: number, leadingWidth: number, trailingWidth: number): number {
  // `|| 0` turns -0 (a side with no actions) into 0.
  return Math.min(leadingWidth, Math.max(-trailingWidth, offset)) || 0;
}

/** Where a released row rests: open past half the actions' width (or on a flick that way), else closed. */
export function settleOffset(offset: number, velocity: number, leadingWidth: number, trailingWidth: number): number {
  if (leadingWidth > 0 && offset > 0 && (offset > leadingWidth / 2 || velocity > 0.5)) return leadingWidth;
  if (trailingWidth > 0 && offset < 0 && (offset < -trailingWidth / 2 || velocity < -0.5)) return -trailingWidth;
  return 0;
}

const A11Y_PREFIX = 'swipe:';

/** The same actions as screen-reader custom actions, so nobody needs the gesture. */
export function swipeA11yActions(actions: SwipeAction[]): { name: string; label: string }[] {
  return actions.map((a) => ({ name: A11Y_PREFIX + a.key, label: a.label }));
}

export function findSwipeAction(actions: SwipeAction[], name: string): SwipeAction | undefined {
  return actions.find((a) => A11Y_PREFIX + a.key === name);
}

/** Fill and label colours per tone, from tokens: readable in light and dark. */
export function swipeActionColors(tone: SwipeAction['tone'], c: Colors): { bg: string; fg: string } {
  if (tone === 'destructive') return { bg: c.dangerBg, fg: c.danger };
  if (tone === 'neutral') return { bg: c.surfaceSunken, fg: c.ink };
  return { bg: c.accent, fg: c.accentFg };
}
