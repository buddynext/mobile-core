/** The shared design parts: one card per list, one sheet per long list, one tap per card. */
import type { ReactElement, ReactNode } from 'react';

jest.mock('react-native', () => ({
  Text: 'Text',
  View: 'View',
  Pressable: 'Pressable',
  PixelRatio: { getFontScale: () => 1 },
  StyleSheet: { create: (s: unknown) => s, hairlineWidth: 0.5 },
}));
jest.mock('./CachedImage', () => ({ CachedImage: 'CachedImage' }));
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => new Proxy({}, { get: (_t, k) => String(k) }) }));

import { inCard, inSheet } from './ListSection';
import { ObjectCard } from './ObjectCard';
import { ProgressBar } from './ProgressBar';

type El = ReactElement<Record<string, unknown>>;
const draw = (el: El): El => (el.type as (p: unknown) => El)(el.props);
function find(node: ReactNode, type: string, out: El[] = []): El[] {
  if (Array.isArray(node)) node.forEach((n) => find(n, type, out));
  else if (node && typeof node === 'object') {
    const el = node as El;
    if (el.type === type) out.push(el);
    const kids = el.props.children;
    find((typeof kids === 'function' ? kids({ pressed: false }) : kids) as ReactNode, type, out);
  }
  return out;
}
const styleOf = (el: El) => Object.assign({}, ...(el.props.style as unknown[]).flat().filter(Boolean)) as Record<string, unknown>;
const row = () => 'row' as unknown as ReactElement;

it('a card rounds its first and last row only, per section', () => {
  const render = inCard(3, row);
  expect(styleOf(draw(render({ index: 0 }) as El))).toHaveProperty('borderTopStartRadius');
  expect(styleOf(draw(render({ index: 1 }) as El))).not.toHaveProperty('borderTopStartRadius');
  expect(styleOf(draw(render({ index: 2 }) as El))).toHaveProperty('borderBottomEndRadius');
  const info = { index: 0, section: { data: [1] } };
  expect(styleOf(draw(render(info) as El))).toHaveProperty('borderBottomEndRadius');
});

it('a sheet keeps the full row width', () => {
  const style = styleOf(draw(inSheet(row)({ index: 0 }) as El));
  expect(style).not.toHaveProperty('marginHorizontal');
  expect(style.backgroundColor).toBe('surface');
});

it('a card is one tap, its corner action is beside it, and empty lines are not drawn', () => {
  const action = { type: 'Pressable', props: {} } as El;
  const card = ObjectCard({ title: 'Job', meta: [{ text: '' }, { text: 'Leeds' }], end: { text: 'Free' }, action, onPress: () => undefined }) as El;
  const [main] = find(card, 'Pressable');
  expect(main.props.accessibilityLabel).toBe('Job, Leeds, Free');
  expect(find((main.props.children as (s: unknown) => ReactNode)({ pressed: false }), 'Pressable')).toHaveLength(0);
  expect(find(card, 'Pressable')).toHaveLength(2);
});

it('a card with nothing to open keeps its footer buttons outside the item a screen reader groups', () => {
  const footer = { type: 'Pressable', props: {} } as El;
  const card = ObjectCard({ title: 'Certificate', meta: [{ text: 'Issued Dec 24' }], footer }) as El;
  const grouped = find(card, 'View').filter((v) => v.props.accessible);
  expect(grouped.map((v) => v.props.accessibilityLabel)).toEqual(['Certificate, Issued Dec 24']);
  expect(find(grouped, 'Pressable')).toHaveLength(0);
  expect(find(card, 'Pressable')).toHaveLength(1);
});

it('progress stays between 0 and 100', () => {
  const now = (v: number) => ((ProgressBar({ value: v }) as El).props.accessibilityValue as { now: number }).now;
  expect([now(-1), now(0.426), now(3), now(NaN)]).toEqual([0, 43, 100, 0]);
});
