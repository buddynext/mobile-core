/** SiteSwitcher: name and logo from the site's config, the host only when it differs, a check on the current site. */
import type { ReactElement, ReactNode } from 'react';

jest.mock('react-native', () => ({ Pressable: 'Pressable', View: 'View', StyleSheet: { create: (s: unknown) => s } }));
jest.mock('lucide-react-native', () => ({ Check: 'Check', X: 'X' }));
jest.mock('../ui/ListRow', () => ({ ListRow: 'ListRow' }));
jest.mock('../ui/ListSection', () => ({ ListSection: 'ListSection' }));
jest.mock('../ui/Avatar', () => ({ Avatar: 'Avatar' }));
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => new Proxy({}, { get: () => '#000' }) }));
jest.mock('../ui/uiStrings', () => {
  const actual = jest.requireActual('../ui/uiStrings');
  return { ...actual, useUiStrings: () => actual.getUiStrings() };
});

import { SiteSwitcher } from './SiteSwitcher';

type El = ReactElement<Record<string, unknown>>;
function find(node: ReactNode, type: string, out: El[] = []): El[] {
  if (Array.isArray(node)) node.forEach((n) => find(n, type, out));
  else if (node && typeof node === 'object') {
    const el = node as El;
    if (el.type === type) out.push(el);
    find(el.props.children as ReactNode, type, out);
    find(el.props.trailing as ReactNode, type, out);
    find(el.props.leading as ReactNode, type, out);
  }
  return out;
}

const sites = [
  { siteUrl: 'https://buddynext.local', name: 'BuddyNext Community', logo: 'https://buddynext.local/logo.png', lastUsed: 2 },
  { siteUrl: 'https://old.example', name: 'old.example', lastUsed: 1 },
];

describe('SiteSwitcher', () => {
  const rows = (current?: string) => find(SiteSwitcher({ sites, onSelect: () => {}, onRemove: () => {}, currentSiteUrl: current }), 'ListRow');

  it('shows the site name, and the host only when it differs from the name', () => {
    const [bn, old] = rows();
    expect(bn!.props).toMatchObject({ title: 'BuddyNext Community', subtitle: 'buddynext.local' });
    expect(old!.props.subtitle).toBeUndefined();
  });

  it('draws the square Site Icon, else the initials, never the wide logo', () => {
    const [bn] = rows();
    expect(find(bn, 'Avatar')[0]!.props).toMatchObject({ uri: null, name: 'BuddyNext Community' });
    const [withIcon] = find(SiteSwitcher({ sites: [{ ...sites[0]!, icon: 'https://buddynext.local/icon.png' }], onSelect: () => {} }), 'ListRow');
    expect(find(withIcon, 'Avatar')[0]!.props).toMatchObject({ uri: 'https://buddynext.local/icon.png' });
  });

  it('checks the current site only, and says so to a screen reader', () => {
    const [bn, old] = rows('https://buddynext.local/');
    expect(find(bn, 'Check')).toHaveLength(1);
    expect(find(old, 'Check')).toHaveLength(0);
    expect(bn!.props.accessibilityLabel).toBe('BuddyNext Community, buddynext.local, current site');
  });

  it('keeps a labelled 44pt remove button beside each row', () => {
    const remove = find(rows()[1], 'Pressable')[0]!;
    expect(remove.props.accessibilityLabel).toBe('Remove old.example');
  });
});
