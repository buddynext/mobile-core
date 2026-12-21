/** Card 10625085059: a dark-mode danger badge drew white on #FDA29B (~1.9:1). The fill now darkens, hue kept. */
import { buildTheme } from './index';
import { contrastRatio, parseHex, rgbToOklch } from './primitives';

const WHITE = parseHex('#FFFFFF')!;

describe('dangerFill', () => {
  it.each(['light', 'dark'] as const)('carries a white label at AA in %s', (scheme) => {
    const { colors } = buildTheme('#7C3AED', scheme);
    expect(contrastRatio(WHITE, parseHex(colors.dangerFill)!)).toBeGreaterThanOrEqual(4.5);
  });

  it('is the danger ink itself in light, where white already reads', () => {
    const { colors } = buildTheme('#7C3AED', 'light');
    expect(colors.dangerFill).toBe(colors.danger);
  });

  it('darkens the dark-scheme danger and keeps its hue', () => {
    const { colors } = buildTheme('#7C3AED', 'dark');
    expect(colors.dangerFill).not.toBe(colors.danger);
    const before = rgbToOklch(parseHex(colors.danger)!);
    const after = rgbToOklch(parseHex(colors.dangerFill)!);
    expect(after.l).toBeLessThan(before.l);
    expect(Math.abs(after.h - before.h)).toBeLessThan(6);
  });

  it('leaves danger as ink readable on the dark page (it is still text)', () => {
    const { colors } = buildTheme('#7C3AED', 'dark');
    expect(contrastRatio(parseHex(colors.danger)!, parseHex(colors.bg)!)).toBeGreaterThanOrEqual(4.5);
  });
});
