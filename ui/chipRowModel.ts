/** Where to scroll a sideways row so the chosen pill sits in the middle, never past either end. */
export function centredOffset(item: { x: number; width: number }, viewport: number, content: number): number {
  const wanted = item.x + item.width / 2 - viewport / 2;
  return Math.max(0, Math.min(wanted, content - viewport));
}
