import { PixelRatio } from 'react-native';

/** True when the member's system text size is large enough that a one-line clamp would cut a label mid-word. */
export function isLargeText(): boolean {
  return PixelRatio.getFontScale() > 1.35;
}

/**
 * maxFontSizeMultiplier for a heading: lets it grow with the member's text size but never past
 * `ceilingPt` on screen. iOS cannot hyphenate, so an unbounded heading breaks mid-word. Body text keeps full scaling.
 */
export function headingMaxScale(fontSize: number, ceilingPt = 48): number {
  return ceilingPt / fontSize;
}

/** The line right under a page's title: at the largest sizes it stops before the title does (48pt), so it never outgrows it. Still over 2.5x. */
export const LEAD_MAX_SCALE = headingMaxScale(15, 40);

/** Row caps: a title may reach 34pt ("Announcements" beside a chevron), a one-line host or URL 28pt, so a site name wraps at word breaks and the host stays readable. */
export const ROW_TITLE_MAX_SCALE = headingMaxScale(16, 34);
export const ROW_HOST_MAX_SCALE = headingMaxScale(14, 28);

/**
 * Short-label caps (Chip, Button, SegmentedControl). iOS cannot hyphenate, so a word wider than its box splits mid-word.
 * A pill has ~190pt of text width: at 28pt "Following" (~140pt) and "Notifications" (~185pt) still fit whole. A segment gets
 * a third of 390pt (~110pt of text): at 20pt (still ~1.4x, above the large-text threshold) "Followers" (~100pt) fits.
 * Past the cap the label stops growing, so wrapping only ever happens between words.
 */
export const PILL_LABEL_MAX_SCALE = headingMaxScale(14, 28);
export const SEGMENT_LABEL_MAX_SCALE = headingMaxScale(14, 20);

/**
 * Labels under an avatar in a fixed-width rail tile (a story ring, a space or badge tile, ~64-76pt).
 * The tile cannot widen, and iOS cannot hyphenate, so an uncapped label splits mid-word ("Desig/n").
 * A 12pt label grows to 14pt, where "Your story" and an 8-letter word still fit whole; a longer
 * single word ends in an ellipsis. Cards on a rail are wide enough to grow taller instead.
 */
export const RAIL_LABEL_MAX_SCALE = headingMaxScale(12, 14);

/** The title and the word button of a compact bar: the title has ~190pt between the buttons, at 26pt "Notifications" still fits whole. */
export const BAR_TITLE_MAX_SCALE = headingMaxScale(17, 26);
