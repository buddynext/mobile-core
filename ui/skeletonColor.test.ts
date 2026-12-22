/** A loading block must show on the page and on a card, in light and dark: it was 1.03:1 on the dark page. */
import type { ReactElement } from 'react';

let mockColors: Record<string, string>;
jest.mock('react-native', () => ({ Animated: {}, View: 'View', StyleSheet: { create: (s: unknown) => s } }));
jest.mock('./uiStrings', () => ({ useUiStrings: () => ({}) }));
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => mockColors, useTheme: () => ({}) }));

import { SkeletonBlock } from './skeletons';
import { buildTheme } from '../theme';
import { contrastRatio, parseHex } from '../theme/primitives';

it.each(['light', 'dark'] as const)('a block is visible in %s', (scheme) => {
  const { colors } = buildTheme('#7C3AED', scheme);
  mockColors = colors as unknown as Record<string, string>;
  const block = SkeletonBlock({ height: 10 }) as ReactElement<{ style: [{ backgroundColor: string }] }>;
  const fill = parseHex(block.props.style[0].backgroundColor)!;
  for (const behind of [colors.bg, colors.surface]) {
    expect(contrastRatio(fill, parseHex(behind)!)).toBeGreaterThan(1.12);
  }
});
