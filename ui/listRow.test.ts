/** ListRow: a trailing control is a sibling of the row's button, never nested; subtitles wrap to two lines. */
import { createElement as h, type ReactElement, type ReactNode } from 'react';

jest.mock('react-native', () => ({ Pressable: 'Pressable', Text: 'Text', View: 'View', StyleSheet: { create: (s: unknown) => s } }));
jest.mock('lucide-react-native', () => ({ ChevronRight: 'ChevronRight' }));
jest.mock('./DirectionalIcon', () => ({ DirectionalIcon: 'DirectionalIcon' }));
let large = false;
jest.mock('./largeText', () => ({ isLargeText: () => large, ROW_HOST_MAX_SCALE: 1.3, ROW_TITLE_MAX_SCALE: 1.6 }));
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => new Proxy({}, { get: () => '#000' }) }));

import { ListRow } from './ListRow';

type El = ReactElement<Record<string, unknown>>;
/** Does `type` appear anywhere under `node` (Pressable child functions called unpressed)? */
function contains(node: ReactNode, type: string): boolean {
  if (typeof node === 'function') return contains((node as (s: { pressed: boolean }) => ReactNode)({ pressed: false }), type);
  if (Array.isArray(node)) return node.some((n) => contains(n, type));
  if (node && typeof node === 'object') {
    const el = node as El;
    return el.type === type || contains(el.props.children as ReactNode, type);
  }
  return false;
}
function all(node: ReactNode, out: El[] = []): El[] {
  if (typeof node === 'function') all((node as (s: { pressed: boolean }) => ReactNode)({ pressed: false }), out);
  else if (Array.isArray(node)) node.forEach((n) => all(n, out));
  else if (node && typeof node === 'object') {
    out.push(node as El);
    all((node as El).props.children as ReactNode, out);
  }
  return out;
}

const follow = h('FollowButton');

describe('ListRow', () => {
  it('puts a trailing button beside the row button, not inside it', () => {
    const el = ListRow({ title: 'Alex Rivera', onPress: () => {}, trailing: follow }) as El;
    const [main, side] = el.props.children as El[];
    expect(main!.type).toBe('Pressable');
    expect(contains(main, 'FollowButton')).toBe(false);
    expect(contains(side, 'FollowButton')).toBe(true);
  });

  it('keeps a static row with a trailing control out of the composed focus target too', () => {
    const el = ListRow({ title: 'Alex Rivera', trailing: follow }) as El;
    const [main] = el.props.children as El[];
    expect(main!.props.accessible).toBe(true);
    expect(contains(main, 'FollowButton')).toBe(false);
  });

  it('is the bare row with no wrapper when nothing trails', () => {
    expect((ListRow({ title: 'Settings', onPress: () => {}, chevron: true }) as El).type).toBe('Pressable');
  });

  it('wraps a subtitle to two lines; a host subtitle stays on one', () => {
    const lines = (single?: boolean | 'tail') =>
      all(ListRow({ title: 'Finn', subtitle: 'Contributor', subtitleSingleLine: single })).filter((e) => e.type === 'Text')[1]!.props.numberOfLines;
    expect(lines()).toBe(2);
    expect(lines(true)).toBe(1);
  });

  it("cuts a one-line host in the middle and a one-line sentence at the end ('tail')", () => {
    const sub = (single: boolean | 'tail') =>
      all(ListRow({ title: 'Finn', subtitle: 'Photographer and DevRel at a long company name', subtitleSingleLine: single })).filter((e) => e.type === 'Text')[1]!.props;
    expect(sub(true)).toMatchObject({ numberOfLines: 1, ellipsizeMode: 'middle' });
    expect(sub('tail')).toMatchObject({ numberOfLines: 1, ellipsizeMode: 'tail' });
  });

  it('moves the trailing control under the text at large text, so the text keeps the full width', () => {
    large = true;
    try {
      const el = ListRow({ title: 'Design Critique', subtitle: 'Open · 57 members', onPress: () => {}, trailing: follow }) as El;
      const [main, side] = el.props.children as El[];
      expect(el.props.style).toBeNull();
      expect(main!.props.style).toBeNull();
      expect(contains(side, 'FollowButton')).toBe(true);
    } finally {
      large = false;
    }
  });
});
