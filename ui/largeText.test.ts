/** isLargeText(): the clamp-drop threshold is a font scale strictly above 1.35. */

let scale = 1;
jest.mock('react-native', () => ({ PixelRatio: { getFontScale: () => scale } }));

import { isLargeText } from './largeText';

it.each([
  [1, false],
  [1.35, false],
  [1.36, true],
  [2.5, true],
])('font scale %s -> %s', (value, expected) => {
  scale = value;
  expect(isLargeText()).toBe(expected);
});
