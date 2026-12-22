/** Skeleton shapes: block (unchanged), row (avatar + two lines), post (author, two lines, media). */
import type { ReactElement, ReactNode } from 'react';

jest.mock('lucide-react-native', () => ({ CircleAlert: 'CircleAlert', WifiOff: 'WifiOff' }));
jest.mock('react-native', () => ({
  ActivityIndicator: 'ActivityIndicator',
  Text: 'Text',
  View: 'View',
  StyleSheet: { create: (s: unknown) => s },
}));
jest.mock('./Button', () => ({ Button: 'Button' }));
jest.mock('./skeletons', () => ({ Shimmer: 'Shimmer', SkeletonBlock: 'SkeletonBlock' }));
jest.mock('../net/useNetworkState', () => ({ useNetworkState: () => ({}) }));
jest.mock('../net/siteReachability', () => ({ useSiteReachable: () => true }));
jest.mock('./uiStrings', () => ({ useUiStrings: () => ({}) }));
jest.mock('../web/openOnWebsite', () => ({ openOnWebsite: jest.fn() }));
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => new Proxy({}, { get: () => '#000' }) }));

import { Skeleton } from './states';

type El = ReactElement<Record<string, unknown>>;
function blocks(node: ReactNode, out: El[] = []): El[] {
  if (Array.isArray(node)) node.forEach((n) => blocks(n, out));
  else if (node && typeof node === 'object') {
    const el = node as El;
    if (el.type === 'SkeletonBlock') out.push(el);
    blocks(el.props.children as ReactNode, out);
  }
  return out;
}

describe('Skeleton shapes', () => {
  it('block: six rounded blocks of the given height, as before', () => {
    const b = blocks(Skeleton({ height: 80 }));
    expect(b).toHaveLength(6);
    expect(b.every((x) => x.props.height === 80)).toBe(true);
  });

  it('row: an avatar circle and two text lines per row', () => {
    const b = blocks(Skeleton({ shape: 'row', count: 3 }));
    expect(b).toHaveLength(9);
    expect(b.filter((x) => x.props.round)).toHaveLength(3);
  });

  it('post: avatar, two author lines, two text lines and a media block, two posts by default', () => {
    const b = blocks(Skeleton({ shape: 'post' }));
    expect(b).toHaveLength(12);
    expect(b.filter((x) => x.props.round)).toHaveLength(2);
    expect(b.filter((x) => x.props.aspectRatio)).toHaveLength(2);
  });
});
