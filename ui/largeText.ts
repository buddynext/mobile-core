import { PixelRatio } from 'react-native';

/** True when the member's system text size is large enough that a one-line clamp would cut a label mid-word. */
export function isLargeText(): boolean {
  return PixelRatio.getFontScale() > 1.35;
}
