/** Offline with nothing cached: "Nothing saved here yet" + Retry, never a skeleton forever (feed-34). */
import type { ReactElement, ReactNode } from 'react';

jest.mock('react-native', () => ({
  ActivityIndicator: 'ActivityIndicator',
  Text: 'Text',
  View: 'View',
  StyleSheet: { create: (s: unknown) => s },
}));
jest.mock('lucide-react-native', () => ({ CircleAlert: 'CircleAlert', WifiOff: 'WifiOff' }));
jest.mock('./Button', () => ({ Button: 'Button' }));
jest.mock('./skeletons', () => ({ Shimmer: 'Shimmer', SkeletonBlock: 'SkeletonBlock' }));
jest.mock('../net/useNetworkState', () => ({ useNetworkState: () => ({}) }));
jest.mock('../net/siteReachability', () => ({ useSiteReachable: () => true }));
jest.mock('./uiStrings', () => {
  const actual = jest.requireActual('./uiStrings');
  return { ...actual, useUiStrings: () => actual.getUiStrings() };
});
jest.mock('../web/openOnWebsite', () => ({ openOnWebsite: jest.fn() }));
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => new Proxy({}, { get: () => '#000' }) }));

import { AsyncBoundary } from './AsyncBoundary';
import { ErrorState, OfflineState } from './states';
import { selectAsyncState } from './asyncState';

type El = ReactElement<Record<string, unknown>>;
function flat(node: ReactNode, out: El[] = []): El[] {
  if (Array.isArray(node)) node.forEach((n) => flat(n, out));
  else if (node && typeof node === 'object') {
    const el = node as El;
    out.push(el);
    flat(el.props.children as ReactNode, out);
  }
  return out;
}
const texts = (node: ReactNode) => flat(node).filter((e) => e.type === 'Text').map((e) => e.props.children);

describe('paused fetch with nothing cached', () => {
  it('is offline, not loading, even when the app passes no isOffline', () => {
    expect(selectAsyncState({ status: 'pending', hasData: false, isEmpty: false, isOffline: false, isPaused: true })).toBe('offline');
    expect(selectAsyncState({ status: 'pending', hasData: false, isEmpty: false, isOffline: false })).toBe('loading');
    // A paused refetch over cached data still shows the data.
    expect(selectAsyncState({ status: 'success', hasData: true, isEmpty: false, isOffline: false, isPaused: true })).toBe('ready');
  });

  it('AsyncBoundary draws the offline state with its refetch as Retry', () => {
    const refetch = () => {};
    const el = AsyncBoundary({
      query: { status: 'pending', data: undefined, refetch, fetchStatus: 'paused' },
      skeleton: 'SKELETON',
      empty: { title: 'Empty', message: 'None' },
      children: () => null,
    }) as El;
    expect(el.type).toBe(OfflineState);
    expect(el.props.onRetry).toBe(refetch);
  });
});

describe('OfflineState', () => {
  it('with Retry: says nothing is saved here and offers Try again', () => {
    const onRetry = () => {};
    const el = OfflineState({ onRetry });
    expect(texts(el)).toEqual(['Nothing saved here yet', 'This will load as soon as you are back online.']);
    expect(flat(el).find((e) => e.type === 'Button')?.props).toMatchObject({ label: 'Try again', onPress: onRetry });
  });

  it('without Retry: the plain offline copy, no button (unchanged)', () => {
    const el = OfflineState();
    expect(texts(el)[0]).toBe('You are offline');
    expect(flat(el).some((e) => e.type === 'Button')).toBe(false);
  });
});

it('the error and offline pages carry an icon, like the empty page', () => {
  const icons = (node: ReactNode) => flat(node).map((e) => e.type).filter((t) => t === 'CircleAlert' || t === 'WifiOff');
  expect(icons(ErrorState({}))).toEqual(['CircleAlert']);
  expect(icons(OfflineState())).toEqual(['WifiOff']);
});
