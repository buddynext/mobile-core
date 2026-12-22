/** Pure rules for StarRating. */
export const MAX_STARS = 5;

/** How full star `index` (0-based) is for an average, from 0 to 1. A missing or odd value is empty. */
export function starFill(value: number, index: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value - index)) : 0;
}

/** "4.5", "4": one decimal, none when whole. */
export function ratingText(value: number): string {
  const safe = Number.isFinite(value) ? Math.min(MAX_STARS, Math.max(0, value)) : 0;
  return String(Math.round(safe * 10) / 10);
}
