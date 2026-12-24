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

it('short-label caps: pill 28pt over 14, segment 20pt over 14', async () => {
  const { PILL_LABEL_MAX_SCALE, SEGMENT_LABEL_MAX_SCALE } = await import('./largeText');
  expect(PILL_LABEL_MAX_SCALE).toBe(2);
  expect(SEGMENT_LABEL_MAX_SCALE).toBeCloseTo(20 / 14);
});

it('row caps: title 34pt over 16, host 28pt over 14', async () => {
  const { ROW_TITLE_MAX_SCALE, ROW_HOST_MAX_SCALE } = await import('./largeText');
  expect(ROW_TITLE_MAX_SCALE).toBe(2.125);
  expect(ROW_HOST_MAX_SCALE).toBe(2);
});

it('rail tile labels: 14pt over 12', async () => {
  const { RAIL_LABEL_MAX_SCALE } = await import('./largeText');
  expect(RAIL_LABEL_MAX_SCALE).toBeCloseTo(14 / 12);
});

it('compact bar title: 26pt over 17', async () => {
  const { BAR_TITLE_MAX_SCALE } = await import('./largeText');
  expect(BAR_TITLE_MAX_SCALE).toBeCloseTo(26 / 17);
});
