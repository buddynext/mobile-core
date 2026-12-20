/** Pure Toast helpers, unit-tested in node. */

export const TOAST_MARGIN = 32;

/** Bottom offset: clear the home indicator or the open keyboard, whichever is taller, plus the margin. */
export function toastBottom(safeAreaBottom: number, keyboardHeight: number): number {
  return Math.max(safeAreaBottom, keyboardHeight) + TOAST_MARGIN;
}

/** How long a toast stays: ~60 ms a character, clamped to 3-8 s so a long refusal can be read. */
export function toastDuration(message: string): number {
  return Math.min(8000, Math.max(3000, message.length * 60));
}
