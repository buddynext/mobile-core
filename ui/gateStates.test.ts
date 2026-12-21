/** ModuleMissingState and AccessOnHoldState: their copy, the {module} fill and the optional website button. */
import type { ReactElement } from 'react';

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
jest.mock('./uiStrings', () => {
  const actual = jest.requireActual('./uiStrings');
  return { ...actual, useUiStrings: () => actual.getUiStrings() };
});
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => new Proxy({}, { get: () => '#000' }) }));

import { AccessOnHoldState, ModuleMissingState } from './states';

type El = ReactElement<{ title: string; message: string; action?: { label: string; onPress: () => void } }>;

describe('ModuleMissingState', () => {
  it('names the module and offers the website only when asked', () => {
    const open = () => {};
    const el = ModuleMissingState({ moduleName: 'MediaVerse', onOpenWebsite: open }) as El;
    expect(el.props.title).toBe('This needs MediaVerse');
    expect(el.props.message).toContain('turned on MediaVerse');
    expect(el.props.action).toEqual({ label: 'Open on the website', onPress: open });
    expect((ModuleMissingState({ moduleName: 'MediaVerse' }) as El).props.action).toBeUndefined();
  });
});

describe('AccessOnHoldState', () => {
  it('uses the server reason when given, else the generic copy', () => {
    expect((AccessOnHoldState({}) as El).props).toMatchObject({ title: 'Your access is on hold', action: undefined });
    expect((AccessOnHoldState({ message: 'Your membership expired.' }) as El).props.message).toBe('Your membership expired.');
  });
});
