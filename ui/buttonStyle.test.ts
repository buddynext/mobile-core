/**
 * resolveButtonTreatment — the F2 regression, pinned.
 *
 * The load-bearing test is "a pale accent that cannot carry a fill renders OUTLINED, not a
 * filled invisible shape". That is F2. If Button ever stops reading accentMeetsAA, this
 * goes red — which a screenshot on a normal accent would not.
 */

import { buildTheme } from '../theme';
import { resolveButtonTreatment } from './buttonStyle';
import { contrastRatio, parseHex, relativeLuminance } from '../theme/primitives';

// #7C3AED carries a fill fine; a near-black brand on the dark page does not (a pale light-scheme
// brand is darkened for its white label, so it always has a shape now).
const okAccent = buildTheme('#7C3AED', 'light').colors;
const paleAccent = buildTheme('#0B1120', 'dark').colors;

describe('primary — the F2 fix', () => {
  it('fills with the accent when the accent can carry a fill', () => {
    expect(okAccent.accentMeetsAA).toBe(true);
    const t = resolveButtonTreatment('primary', okAccent);

    expect(t.backgroundColor).toBe(okAccent.accent);
    expect(t.color).toBe(okAccent.accentFg);
    expect(t.borderWidth).toBe(0);
  });

  it('renders OUTLINED when the accent cannot — never a filled invisible shape', () => {
    expect(paleAccent.accentMeetsAA).toBe(false);
    const t = resolveButtonTreatment('primary', paleAccent);

    expect(t.backgroundColor).toBe('transparent');
    expect(t.color).toBe(paleAccent.accentInk);
    expect(t.borderColor).toBe(paleAccent.accentBorder);
    expect(t.borderWidth).toBeGreaterThan(0);
  });

  it('never uses the raw accent as text (that is the F3 invisible-ink bug)', () => {
    // Outlined primary text must be accentInk (contrast-corrected), not accent.
    const t = resolveButtonTreatment('primary', paleAccent);
    expect(t.color).not.toBe(paleAccent.accent);
  });
});

describe('secondary', () => {
  it('is a neutral outline in both accent cases', () => {
    for (const colors of [okAccent, paleAccent]) {
      const t = resolveButtonTreatment('secondary', colors);
      expect(t.backgroundColor).toBe('transparent');
      expect(t.color).toBe(colors.ink);
      expect(t.borderColor).toBe(colors.lineStrong);
    }
  });
});

describe('ghost', () => {
  it('is text-only in accentInk, never raw accent', () => {
    const t = resolveButtonTreatment('ghost', paleAccent);
    expect(t.backgroundColor).toBe('transparent');
    expect(t.borderWidth).toBe(0);
    expect(t.color).toBe(paleAccent.accentInk);
    expect(t.color).not.toBe(paleAccent.accent);
  });
});

describe('danger', () => {
  it('is an outline in danger ink — never a fill (no AA-safe fill exists in both schemes)', () => {
    for (const colors of [okAccent, paleAccent]) {
      const t = resolveButtonTreatment('danger', colors);
      expect(t.backgroundColor).toBe('transparent');
      expect(t.color).toBe(colors.danger);
      expect(t.borderColor).toBe(colors.danger);
      expect(t.borderWidth).toBeGreaterThan(0);
    }
  });
});

describe('disabled — solid fades, never dark text on a dark-mode fill', () => {
  const ACCENTS = ['#7C3AED', '#FDE047', '#0B1120', '#FF0000', '#808080', '#39FF14', '#000000', '#FFFFFF'];
  const VARIANTS = ['primary', 'secondary', 'ghost', 'danger'] as const;
  const hex = (s: string) => parseHex(s)!;

  it.each(['light', 'dark'] as const)('every disabled label still clears 3:1 in %s', (scheme) => {
    for (const accent of ACCENTS) {
      const colors = buildTheme(accent, scheme).colors;
      for (const v of VARIANTS) {
        const t = resolveButtonTreatment(v, colors, true);
        const under = t.backgroundColor === 'transparent' ? colors.bg : t.backgroundColor;
        expect(contrastRatio(hex(t.color), hex(under))).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('a filled dark-mode label stays a dimmed white, lighter than its fill', () => {
    for (const accent of ACCENTS) {
      const colors = buildTheme(accent, 'dark').colors;
      const t = resolveButtonTreatment('primary', colors, true);
      if (t.backgroundColor === 'transparent') continue;
      expect(colors.accentFg).toBe('#FFFFFF');
      expect(relativeLuminance(hex(t.color))).toBeGreaterThan(relativeLuminance(hex(t.backgroundColor)));
      expect(t.color).not.toBe('#FFFFFF');
    }
  });

  it('is visibly quieter than the enabled button', () => {
    const colors = buildTheme('#7C3AED', 'dark').colors;
    expect(resolveButtonTreatment('primary', colors, true).backgroundColor).not.toBe(colors.accent);
    expect(resolveButtonTreatment('primary', colors, false)).toEqual(resolveButtonTreatment('primary', colors));
  });
});
