import { createElement as h } from 'react';
import type { ReactElement, ReactNode } from 'react';

// Node env has no native runtime: stub the primitives as plain strings and the hooks as constants.
jest.mock('react-native', () => ({
  Modal: 'Modal',
  Pressable: 'Pressable',
  Text: 'Text',
  View: 'View',
  StyleSheet: { create: (s: unknown) => s, absoluteFill: {}, hairlineWidth: 1 },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => new Proxy({}, { get: () => '#000' }) }));
jest.mock('./uiStrings', () => ({ useUiStrings: () => ({ cancel: 'Cancel' }) }));

import { ActionSheet } from './ActionSheet';

/** Depth-first list of the text leaves, in render order; Pressable child functions are called unpressed. */
function texts(node: ReactNode, out: string[] = []): string[] {
  if (typeof node === 'string') out.push(node);
  else if (typeof node === 'function') texts((node as (s: { pressed: boolean }) => ReactNode)({ pressed: false }), out);
  else if (Array.isArray(node)) node.forEach((n) => texts(n, out));
  else if (node && typeof node === 'object') texts((node as ReactElement<{ children?: ReactNode }>).props.children, out);
  return out;
}

const base = { visible: true, onClose: () => {}, title: 'Title', actions: [{ label: 'First', onPress: () => {} }] };
const render = (extra = {}) => texts(ActionSheet({ ...base, ...extra }));

describe('ActionSheet header', () => {
  it('renders the header between the title and the first action', () => {
    const out = render({ header: h('Text', null, 'HEADER') });
    expect(out.indexOf('Title')).toBeLessThan(out.indexOf('HEADER'));
    expect(out.indexOf('HEADER')).toBeLessThan(out.indexOf('First'));
  });

  it('renders exactly as before when header is omitted', () => {
    expect(render()).toEqual(['Title', 'First', 'Cancel']);
  });
});
