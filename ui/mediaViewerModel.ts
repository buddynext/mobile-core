/** MediaViewer's pure decisions (no react-native import, so node jest can test them). */

export interface MediaViewerImage {
  uri: string;
  /** What a screen reader says for this image; falls back to "Image 2 of 5". */
  alt?: string;
}

/** The page to open on: the requested one, kept inside the list. */
export function clampIndex(index: number, count: number): number {
  if (count <= 0 || !Number.isFinite(index)) return 0;
  return Math.min(count - 1, Math.max(0, Math.floor(index)));
}

/** The "2 / 5" counter. Hidden (empty) for a single image. */
export function counterText(index: number, count: number): string {
  return count > 1 ? `${index + 1} / ${count}` : '';
}

/** Each image's screen-reader label: its alt text, then its position. */
export function imageLabel(image: MediaViewerImage, index: number, count: number, template: string): string {
  const position = template.replace('{index}', String(index + 1)).replace('{count}', String(count));
  const alt = image.alt?.trim();
  return alt ? `${alt}, ${position}` : position;
}

/** The page an adjustable swipe (VoiceOver up/down, TalkBack volume) moves to, or null at an end. */
export function stepIndex(index: number, count: number, action: string): number | null {
  const next = action === 'increment' ? index + 1 : action === 'decrement' ? index - 1 : index;
  return next === index || next < 0 || next >= count ? null : next;
}
