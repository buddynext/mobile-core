/** ModuleMissingState and AccessOnHoldState: their copy, the {module} fill and the optional website button. */
import type { ReactElement } from 'react';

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
jest.mock('./uiStrings', () => {
  const actual = jest.requireActual('./uiStrings');
  return { ...actual, useUiStrings: () => actual.getUiStrings() };
});
jest.mock('../web/openOnWebsite', () => ({ openOnWebsite: jest.fn(async () => true) }));
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => new Proxy({}, { get: () => '#000' }) }));

import { AccessOnHoldState, ModuleMissingState } from './states';
import { openOnWebsite } from '../web/openOnWebsite';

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

  it('opens a website target itself, and never mentions the website without the button', () => {
    const el = ModuleMissingState({ moduleName: 'MediaVerse', openOnWebsite: { siteUrl: 'https://club.example', path: '/media/' } }) as El;
    expect(el.props.message).toContain('open it on the website');
    el.props.action!.onPress();
    expect(openOnWebsite).toHaveBeenCalledWith('https://club.example', '/media/');

    const bare = ModuleMissingState({ moduleName: 'MediaVerse' }) as El;
    expect(bare.props.message).not.toMatch(/website/i);
    // A target that would leave the site draws no button, so no website wording either.
    const offsite = ModuleMissingState({ moduleName: 'MediaVerse', openOnWebsite: { siteUrl: 'https://club.example', path: 'https://evil.example/' } }) as El;
    expect(offsite.props.action).toBeUndefined();
    expect(offsite.props.message).not.toMatch(/website/i);
  });
});

describe('AccessOnHoldState', () => {
  it('uses the server reason when given, else the generic copy', () => {
    expect((AccessOnHoldState({}) as El).props).toMatchObject({ title: 'Your access is on hold', action: undefined });
    expect((AccessOnHoldState({ message: 'Your membership expired.' }) as El).props.message).toBe('Your membership expired.');
    expect((AccessOnHoldState({}) as El).props.message).not.toMatch(/website/i);
    expect((AccessOnHoldState({ onOpenWebsite: () => {} }) as El).props.message).toMatch(/website/);
  });
});
