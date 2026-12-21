/**
 * Every filled surface and the label it carries, measured in both schemes (sim pass, 2026-12-21:
 * the selected chip filled with `accentInk` and drew white on #9262FF, 3.88:1). A fill takes a
 * FILL token: `accent` under `accentFg`, `dangerFill` under white. `accentInk` and `danger` are
 * ink (text and icons on a surface) and are never a fill; the source scan below holds that.
 */
import fs from 'fs';
import path from 'path';

import { buildTheme, type Colors } from './index';
import { contrastRatio, parseHex } from './primitives';

const ACCENTS = ['', '#7C3AED', '#2283E2', '#16A34A', '#F59E0B', '#60A5FA', '#FDE047', '#E11D48', '#000000', '#FFFFFF', '#9262FF'];
const PAIRS: [fill: keyof Colors, label: (c: Colors) => string][] = [
  ['accent', (c) => c.accentFg],
  ['dangerFill', () => '#FFFFFF'],
];

const ratio = (a: string, b: string) => contrastRatio(parseHex(a)!, parseHex(b)!);

describe.each(['light', 'dark'] as const)('fill pairs in %s', (scheme) => {
  it.each(ACCENTS.flatMap((accent) => PAIRS.map(([fill, label]) => [accent || '(default)', fill, label] as const)))(
    '%s: %s carries its label at AA',
    (accent, fill, label) => {
      const colors = buildTheme(accent === '(default)' ? '' : accent, scheme).colors;
      expect(ratio(label(colors), colors[fill] as string)).toBeGreaterThanOrEqual(4.5);
    },
  );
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
