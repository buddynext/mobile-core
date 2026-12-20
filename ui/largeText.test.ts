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

it('headingMaxScale: ceiling over font size, 48pt by default', async () => {
  const { headingMaxScale } = await import('./largeText');
  expect(headingMaxScale(24)).toBe(2);
  expect(headingMaxScale(30)).toBeCloseTo(1.6);
  expect(headingMaxScale(20, 40)).toBe(2);
});
