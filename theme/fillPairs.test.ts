/**
 * Every filled surface and the label it carries, measured in both schemes (sim pass, 2026-12-21:
 * the selected chip filled with `accentInk` and drew white on #9262FF, 3.88:1). A fill takes a
 * FILL token: `accent` under `accentFg`, `dangerFill` under white. `accentInk` and `danger` are
 * ink (text and icons on a surface) and are never a fill; the source scan below holds that.
 * Owner 2026-12-21: every fill label is WHITE in both schemes (black on a mid blue read as
 * unreadable on iPhone), so a fill that cannot hold white is darkened, hue kept.
 */
import fs from 'fs';
import path from 'path';

import { buildTheme, DEFAULT_ACCENT, type Colors } from './index';
import { contrastRatio, parseHex, rgbToOklch } from './primitives';

const ACCENTS = ['', '#7C3AED', '#2283E2', '#3B82F6', '#16A34A', '#F59E0B', '#60A5FA', '#FDE047', '#E11D48', '#000000', '#FFFFFF', '#9262FF'];
const PAIRS: [fill: keyof Colors, label: (c: Colors) => string][] = [
  ['accent', (c) => c.accentFg],
  ['dangerFill', () => '#FFFFFF'],
];

const ratio = (a: string, b: string) => contrastRatio(parseHex(a)!, parseHex(b)!);

// [fill token, the brand colour it came from]: a darkened fill must stay the same hue.
const SOURCES: [fill: keyof Colors, source: (accent: string, c: Colors) => string][] = [
  ['accent', (accent) => (accent === '(default)' ? DEFAULT_ACCENT : accent)],
  ['dangerFill', (_, c) => c.danger],
];

describe.each(['light', 'dark'] as const)('fill pairs in %s', (scheme) => {
  const theme = (accent: string) => buildTheme(accent === '(default)' ? '' : accent, scheme).colors;
  const named = ACCENTS.map((a) => a || '(default)');

  it.each(named.flatMap((accent) => PAIRS.map(([fill, label]) => [accent, fill, label] as const)))(
    '%s: %s carries a white label at AA',
    (accent, fill, label) => {
      const colors = theme(accent);
      expect(label(colors).toUpperCase()).toBe('#FFFFFF');
      expect(ratio(label(colors), colors[fill] as string)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(named.flatMap((accent) => SOURCES.map(([fill, source]) => [accent, fill, source] as const)))(
    '%s: %s keeps its hue',
    (accent, fill, source) => {
      const colors = theme(accent);
      const from = rgbToOklch(parseHex(source(accent, colors))!);
      const to = rgbToOklch(parseHex(colors[fill] as string)!);
      if (from.c < 0.03) return; // a neutral has no hue to keep
      const dh = Math.abs(((to.h - from.h + 540) % 360) - 180);
      expect(dh).toBeLessThan(6);
    },
  );
});

it('light: links, icons, borders and rings keep the brand where it already reads (only the fill moves)', () => {
  const colors = buildTheme('#3B82F6', 'light').colors;
  expect(colors.accent).not.toBe('#3B82F6');
  expect(colors.accentBorder).toBe('#3B82F6');
  for (const bg of [colors.bg, colors.surface, colors.surfaceSunken]) {
    expect(ratio(colors.accentInk, bg)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(colors.focusRing, bg)).toBeGreaterThanOrEqual(3);
  }
});

it('dark accentInk is not a fill: white on it fails AA for the default violet (why the scan exists)', () => {
  const colors = buildTheme('', 'dark').colors;
  expect(ratio('#FFFFFF', colors.accentInk)).toBeLessThan(4.5);
});

const ROOT = path.resolve(__dirname, '..');
const sources = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : sources(p);
    return /\.tsx$/.test(e.name) ? [p] : [];
  });

it('no kit component fills with an ink token (accentInk / danger as a backgroundColor)', () => {
  const hits = ['ui', 'login', 'gate']
    .flatMap((d) => sources(path.join(ROOT, d)))
    .filter((f) => /backgroundColor:[^,}\n]*colors\.(accentInk|danger)\b/.test(fs.readFileSync(f, 'utf8')))
    .map((f) => path.relative(ROOT, f));
  expect(hits).toEqual([]);
});
