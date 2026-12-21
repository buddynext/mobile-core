/** Sim pass 2026-12-21: chips were 34pt with a hitSlop, which web ignores. The tap box is real layout. */
import fs from 'fs';
import path from 'path';

const src = fs.readFileSync(path.join(__dirname, 'Badge.tsx'), 'utf8');
const chip = src.slice(src.indexOf('export function Chip'));

it('a tappable Chip is a 44pt tap box of real layout, not a hitSlop', () => {
  expect(src).toMatch(/chipTarget: \{ minHeight: 44\b/);
  expect(chip).toMatch(/style=\{\[onPress \? styles\.chipTarget : null/);
  expect(chip).not.toMatch(/hitSlop=/);
});
