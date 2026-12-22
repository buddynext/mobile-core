/** Space kept between the field and the edge of the body. */
const GAP = 16;

/**
 * Where to scroll so the focused field is in view, or null when it already is. All values are
 * window coordinates, `offset` is the current scroll position. A field taller than the body
 * shows its top.
 */
export function scrollToShow(at: { offset: number; top: number; height: number; fieldTop: number; fieldHeight: number }): number | null {
  const above = at.fieldTop - at.top;
  const below = above + at.fieldHeight - at.height;
  if (above >= 0 && below <= 0) return null;
  const move = above < 0 ? above - GAP : Math.min(below + GAP, above);
  return Math.max(0, at.offset + move);
}
