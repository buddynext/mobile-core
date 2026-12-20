/** The reaction picker model: the caller's set, cleaned, wrapped into rows, and placed on screen. */
import { normalizeReactions, placePicker, reactionRows, type ReactionOption } from './reactionPickerModel';

const make = (n: number): ReactionOption[] =>
  Array.from({ length: n }, (_, i) => ({ key: `r${i}`, label: `Reaction ${i}`, emoji: '*' }));

it('1, 6 and 12 reactions wrap into 1, 1 and 2 rows in reading order', () => {
  expect(reactionRows(make(1)).map((row) => row.length)).toEqual([1]);
  expect(reactionRows(make(6)).map((row) => row.length)).toEqual([6]);
  const twelve = reactionRows(make(12));
  expect(twelve.map((row) => row.length)).toEqual([6, 6]);
  // Never reversed for RTL: flexDirection 'row' mirrors it on the device.
  expect(twelve.flat().map((r) => r.key)).toEqual(make(12).map((r) => r.key));
});

it('no reactions means no rows', () => {
  expect(reactionRows(normalizeReactions(undefined))).toEqual([]);
});

it('drops keyless entries, keeps the first of a repeat, and labels by key when unlabelled', () => {
  const out = normalizeReactions([
    { key: 'like', label: 'Like', emoji: '👍' },
    { key: '', label: 'Blank' },
    { label: 'No key' },
    { key: 'like', label: 'Duplicate' },
    { key: ' love ', emoji: '❤️' },
  ]);
  expect(out.map((r) => [r.key, r.label])).toEqual([
    ['like', 'Like'],
    ['love', 'love'],
  ]);
});

describe('placePicker', () => {
  const screen = { width: 390, height: 844, top: 47, bottom: 34 };
  const panel = { width: 300, height: 56 };

  it('sits above the trigger, centred on it', () => {
    expect(placePicker({ x: 170, y: 400, width: 50, height: 44 }, panel, screen)).toEqual({ left: 45, top: 336 });
  });

  it('drops below the trigger near the top of the screen', () => {
    expect(placePicker({ x: 170, y: 60, width: 50, height: 44 }, panel, screen).top).toBe(112);
  });

  it('stays inside both screen edges', () => {
    expect(placePicker({ x: 0, y: 400, width: 44, height: 44 }, panel, screen).left).toBe(8);
    expect(placePicker({ x: 350, y: 400, width: 40, height: 44 }, panel, screen).left).toBe(82);
  });
});
