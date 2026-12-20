/**
 * The reaction picker's pure side (1.10.0): which reactions to show and how they wrap.
 *
 * The set always comes from the caller, read from the plugin's `/app/config` (for example
 * MediaVerse `reaction_types`); the kit never ships a reaction list of its own. Rows run in
 * reading order; React Native's `flexDirection: 'row'` mirrors them under RTL, so the model
 * never reverses them itself (that would flip them twice).
 */

import type { ReactNode } from 'react';

export interface ReactionOption {
  /** The value the plugin stores, e.g. `like`, `love`. */
  key: string;
  /** What VoiceOver and TalkBack read, e.g. "Love". Falls back to the key. */
  label: string;
  /** The glyph to draw when no `icon` is given, e.g. "❤️". */
  emoji?: string;
  /** Optional custom drawing (an SVG or image), sized by the picker. */
  icon?: (props: { size: number }) => ReactNode;
}

/** Most reactions on one row; 6 fits a 320 pt phone at 44 pt targets. */
export const REACTIONS_PER_ROW = 6;

/** Drop entries with no key, keep the first of a repeated key, and label every entry. */
export function normalizeReactions(input: readonly Partial<ReactionOption>[] | null | undefined): ReactionOption[] {
  const seen = new Set<string>();
  const out: ReactionOption[] = [];
  for (const item of input ?? []) {
    const key = typeof item?.key === 'string' ? item.key.trim() : '';
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    const label = typeof item.label === 'string' && item.label.trim() ? item.label.trim() : key;
    out.push({ ...item, key, label } as ReactionOption);
  }
  return out;
}

/** Split into rows of at most `perRow`, in reading order. */
export function reactionRows(reactions: readonly ReactionOption[], perRow = REACTIONS_PER_ROW): ReactionOption[][] {
  const size = Math.max(1, Math.floor(perRow));
  const rows: ReactionOption[][] = [];
  for (let i = 0; i < reactions.length; i += size) {
    rows.push(reactions.slice(i, i + size));
  }
  return rows;
}

/**
 * Where the panel sits: above the trigger when there is room, else below; kept inside the
 * screen edges. All values in window points.
 */
export function placePicker(
  trigger: { x: number; y: number; width: number; height: number },
  panel: { width: number; height: number },
  screen: { width: number; height: number; top: number; bottom: number },
  gap = 8
): { left: number; top: number } {
  const centered = trigger.x + trigger.width / 2 - panel.width / 2;
  const left = Math.min(Math.max(gap, centered), Math.max(gap, screen.width - panel.width - gap));
  const above = trigger.y - panel.height - gap;
  const top =
    above >= screen.top + gap
      ? above
      : Math.min(trigger.y + trigger.height + gap, screen.height - screen.bottom - panel.height - gap);
  return { left, top };
}
