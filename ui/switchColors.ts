/** The kit Switch's colours (pure, node-tested). */
import type { Colors } from '../theme';
import { parseHex, relativeLuminance } from '../theme/primitives';

export interface SwitchColors {
  trackOn: string;
  trackOff: string;
  /** A near-white thumb in both schemes, as on iOS. Set explicitly: web's default is teal. */
  thumb: string;
}

export function switchColors(colors: Colors): SwitchColors {
  const dark = relativeLuminance(parseHex(colors.bg) ?? { r: 255, g: 255, b: 255 }) < 0.18;
  return {
    trackOn: colors.accent,
    // lineStrong, not line: the off track is a boundary that has to read (3:1).
    trackOff: colors.lineStrong,
    thumb: dark ? colors.ink : colors.surface,
  };
}
