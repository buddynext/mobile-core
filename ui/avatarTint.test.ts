/** Avatar initials meet WCAG AA on every tint the hue function can produce, light and dark. */
import { contrastRatio, parseHex } from '../theme/primitives';
import { avatarTint, hueFor, initials } from './avatarTint';

const ratio = (hue: number, dark: boolean) => {
  const t = avatarTint(hue, dark);
  return contrastRatio(parseHex(t.color)!, parseHex(t.backgroundColor)!);
};

it.each([false, true])('every one of the 360 hues clears 4.5:1 (dark=%s)', (dark) => {
  let worst = Infinity;
  for (let hue = 0; hue < 360; hue++) {
    worst = Math.min(worst, ratio(hue, dark));
  }
  expect(worst).toBeGreaterThanOrEqual(4.5);
});

it('hueFor only produces hues in 0..359', () => {
  for (const name of ['LO', 'EL', 'Ada Lovelace', '', 'ñandú', 'x'.repeat(500)]) {
    const h = hueFor(name);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(360);
  }
});

it('the two reported failures (LO, EL) now pass', () => {
  for (const name of ['LO', 'EL']) {
    expect(ratio(hueFor(name), false)).toBeGreaterThanOrEqual(4.5);
  }
});

it.each([
  ['Varun Dubey', 'VD'],
  ['madonna', 'MA'],
  ['[deleted]', 'DE'],
  ['Zoë "Zed" O\'Hara', 'ZO'],
  ['🌟 Ana 🌟', 'AN'],
  ['अमित शर्मा', 'अश'],
  ['  ', '?'],
  ['🌟', '?'],
])('initials of %s are %s', (name, want) => {
  expect(initials(name)).toBe(want);
});
