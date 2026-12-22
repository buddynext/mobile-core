/** Where to scroll a sideways row so the chosen pill sits in the middle, never past either end. */
export function centredOffset(item: { x: number; width: number }, viewport: number, content: number): number {
  const wanted = item.x + item.width / 2 - viewport / 2;
  return Math.max(0, Math.min(wanted, content - viewport));
}

/** Where to scroll so a pill that is cut off, or under the faded end, is fully seen; null when it already is. */
export function shownOffset(box: { x: number; width: number }, offset: number, viewport: number, content: number, margin: number): number | null {
  const start = box.x - margin;
  const end = box.x + box.width + margin - viewport;
  const next = Math.max(0, Math.min(offset < end ? Math.min(end, start) : Math.min(offset, start), content - viewport));
  return Math.abs(next - offset) < 1 ? null : next;
}
