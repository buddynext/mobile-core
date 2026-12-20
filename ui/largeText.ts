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
