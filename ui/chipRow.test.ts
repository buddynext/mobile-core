/** Owner, 2026-12-22: pills on several lines waste the screen. Rows are one line, always. */
import fs from 'fs';
import path from 'path';
import { centredOffset, shownOffset } from './chipRowModel';
import { fitsAsPills } from './choiceFieldModel';
import { dateText, formatDate, parseDate } from './dateFieldModel';

const read = (file: string) => fs.readFileSync(path.join(__dirname, file), 'utf8');

describe('centredOffset', () => {
  it('puts a far pill in the middle and never scrolls past either end', () => {
    expect(centredOffset({ x: 500, width: 100 }, 390, 1200)).toBe(355);
    expect(centredOffset({ x: 16, width: 60 }, 390, 1200)).toBe(0);
    expect(centredOffset({ x: 1100, width: 80 }, 390, 1200)).toBe(810);
  });
  it('stays put when every pill fits', () => {
    expect(centredOffset({ x: 200, width: 80 }, 390, 300)).toBe(0);
  });
});

it('ChipRow scrolls sideways and never wraps', () => {
  const src = read('ChipRow.tsx');
  expect(src).toMatch(/<ScrollView[^>]*\n\s+horizontal\n/);
  expect(src).not.toMatch(/flexWrap/);
  expect(src).toMatch(/target: \{ minHeight: 44\b/);
});

it('ChipRow counts what `leading` draws before the pills when it brings the chosen one into view', () => {
  const src = read('ChipRow.tsx');
  expect(src).toMatch(/groupX\.current = e\.nativeEvent\.layout\.x/);
  expect(src).toMatch(/x: groupX\.current \+ box\.x/);
  // Read through boxOf only: a raw box is short by the edge and `leading`.
  expect(src.match(/boxes\.current\.get\(/g)).toHaveLength(1);
});

it('TagRow is one line tall and counts what it hides', () => {
  const src = read('TagRow.tsx');
  expect(src).toMatch(/maxHeight: lineHeight/);
  expect(src).toMatch(/overflow: 'hidden'/);
  expect(src).toMatch(/`\+\$\{hidden\}`/);
});

it('a question is pills only when they fit one line', () => {
  const of = (...labels: string[]) => labels.map((label) => ({ label }));
  expect(fitsAsPills(of('Yes', 'No'))).toBe(true);
  expect(fitsAsPills(of('Full time', 'Part time', 'Contract'))).toBe(true);
  expect(fitsAsPills(of('A', 'B', 'C', 'D', 'E'))).toBe(false);
  expect(fitsAsPills(of('I can start immediately', 'After a notice period'))).toBe(false);
});

it('dates are text: no shift by timezone, and no 31 February', () => {
  expect(parseDate('28/02/1990')).toBeNull();
  expect(formatDate(2026, 2, 31)).toBe('2026-02-28');
  expect(formatDate(2024, 2, 31)).toBe('2024-02-29');
  expect(dateText('2026-03-05', 'en-GB')).toBe('5 Mar 2026');
  expect(dateText('2026-03-05', 'not a locale!')).toMatch(/Mar/);
  expect(dateText('soon', 'en')).toBe('soon');
  expect(dateText('', 'en')).toBe('');
});
describe('shownOffset', () => {
  it('leaves a pill that is fully seen where it is', () => {
    expect(shownOffset({ x: 100, width: 80 }, 0, 390, 900, 32)).toBeNull();
  });
  it('scrolls just enough for a pill cut off at the end', () => {
    expect(shownOffset({ x: 340, width: 100 }, 0, 390, 900, 32)).toBe(82);
  });
  it('scrolls back for a pill cut off at the start', () => {
    expect(shownOffset({ x: 100, width: 80 }, 150, 390, 900, 32)).toBe(68);
  });
  it('stays inside the row', () => {
    expect(shownOffset({ x: 800, width: 90 }, 400, 390, 900, 32)).toBe(510);
    expect(shownOffset({ x: 16, width: 80 }, 40, 390, 900, 32)).toBe(0);
  });
});
