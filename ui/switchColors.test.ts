/** Switch colours: an explicit thumb (web draws teal otherwise), accent when on, a readable off track. */
import { buildTheme } from '../theme';
import { contrastRatio, parseHex, relativeLuminance } from '../theme/primitives';
import { switchColors } from './switchColors';

describe('switchColors', () => {
  it.each(['light', 'dark'] as const)('%s: accent on, a 3:1 off track, a near-white thumb', (scheme) => {
    const colors = buildTheme('#7C3AED', scheme).colors;
    const c = switchColors(colors);
    expect(c.trackOn).toBe(colors.accent);
    expect(contrastRatio(parseHex(c.trackOff)!, parseHex(colors.surface)!)).toBeGreaterThanOrEqual(3);
    expect(relativeLuminance(parseHex(c.thumb)!)).toBeGreaterThan(0.85);
  });
});
