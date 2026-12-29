import { createElement as h } from 'react';
import type { ReactElement, ReactNode } from 'react';

// Node env has no native runtime: stub the primitives as plain strings and the hooks as constants.
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  Modal: 'Modal',
  Pressable: 'Pressable',
  Text: 'Text',
  View: 'View',
  StyleSheet: { create: (s: unknown) => s, absoluteFill: {}, hairlineWidth: 1 },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
let mockMotion = true;
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => new Proxy({}, { get: () => '#000' }), useTheme: () => ({ motionEnabled: mockMotion }) }));
jest.mock('./uiStrings', () => ({ useUiStrings: () => ({ cancel: 'Cancel' }) }));
jest.mock('./skeletons', () => ({ SkeletonBlock: 'SkeletonBlock' }));
jest.mock('lucide-react-native', () => ({ Check: 'Check' }));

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

/** Every element of a type in the tree, Pressable child functions called unpressed; components are expanded. */
function find(node: ReactNode, type: unknown, out: ReactElement<Record<string, unknown>>[] = []): ReactElement<Record<string, unknown>>[] {
  if (typeof node === 'function') find((node as (s: { pressed: boolean }) => ReactNode)({ pressed: false }), type, out);
  else if (Array.isArray(node)) node.forEach((n) => find(n, type, out));
  else if (node && typeof node === 'object') {
    const el = node as ReactElement<Record<string, unknown>>;
    if (el.type === type) out.push(el);
    if (typeof el.type === 'function') find((el.type as (p: unknown) => ReactNode)(el.props), type, out);
    find(el.props.children as ReactNode, type, out);
  }
  return out;
}

describe('ActionSheet picker style', () => {
  const picker = (extra = {}) =>
    ActionSheet({
      ...base,
      title: 'Notify me about',
      actions: [
        { label: 'All posts', description: 'Notify me about everything here', selected: true, onPress: () => {} },
        { label: 'None', description: 'No notifications from this space', selected: false, onPress: () => {} },
      ],
      ...extra,
    });

  it('puts the description on its own line and marks the current choice with a check, not text', () => {
    const out = texts(picker());
    expect(out).toEqual(['Notify me about', 'All posts', 'Notify me about everything here', 'None', 'No notifications from this space', 'Cancel']);
    expect(out.join(' ')).not.toMatch(/current|—/);
    expect(find(picker(), 'Check')).toHaveLength(1);
  });

  it('tells a screen reader which row is selected, with the description in its label', () => {
    const rows = find(picker(), 'Pressable').filter((p) => p.props.accessibilityState);
    expect(rows.map((r) => (r.props.accessibilityState as { selected?: boolean }).selected)).toEqual([true, false]);
    expect(rows[0]!.props.accessibilityLabel).toBe('All posts, Notify me about everything here');
  });

  it('draws a grab handle on every sheet', () => {
    expect(find(ActionSheet(base), 'View').some((v) => v.props.importantForAccessibility === 'no')).toBe(true);
  });

  it('holds its height with placeholder rows while loading, and draws no options', () => {
    const el = picker({ loading: true, loadingRows: 4 });
    expect(find(el, 'SkeletonBlock')).toHaveLength(4);
    expect(texts(el)).toEqual(['Notify me about', 'Cancel']);
  });

  it('keeps a plain menu centred with no check', () => {
    expect(find(ActionSheet(base), 'Check')).toHaveLength(0);
  });
});

describe('ActionSheet motion', () => {
  const anim = () => (ActionSheet(base) as ReactElement<{ animationType: string }>).props.animationType;
  it('slides by default and fades when Reduce Motion is on', () => {
    mockMotion = true;
    expect(anim()).toBe('slide');
    mockMotion = false;
    expect(anim()).toBe('fade');
    mockMotion = true;
  });
});
