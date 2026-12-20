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

/** Row caps: a title may reach 36pt, a one-line host or URL 28pt, so a site name wraps at word breaks and the host stays readable. */
export const ROW_TITLE_MAX_SCALE = headingMaxScale(16, 36);
export const ROW_HOST_MAX_SCALE = headingMaxScale(14, 28);
