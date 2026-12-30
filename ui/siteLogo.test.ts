/**
 * Site identity (UX.md "Site identity"): the logo's box follows its shape, dark mode uses the
 * theme's dark logo or a hugging light tile, the first-tab header falls back icon > logo > name,
 * and before any site is known the app shows its own mark.
 */
import type { ReactElement, ReactNode } from 'react';

let scheme: 'light' | 'dark' = 'light';
// The hooks' state in call order, so a test can render "after the logo loaded" or "after it failed".
let state: unknown[] = [];
jest.mock('react', () => {
  const actual = jest.requireActual('react');
  let i = 0;
  return { ...actual, useState: (init: unknown) => [state.length ? state[i++ % state.length] : init, () => undefined], __reset: () => (i = 0) };
});
jest.mock('react-native', () => ({ View: 'View', Text: 'Text', Image: 'Image', StyleSheet: { create: (s: unknown) => s } }));
jest.mock('./CachedImage', () => ({ CachedImage: 'CachedImage' }));
jest.mock('../theme/ThemeProvider', () => ({ useTheme: () => ({ theme: { scheme, colors: new Proxy({}, { get: (_t, k) => (k === 'logoTile' ? '#FFFFFF' : '#000') }) } }) }));

import { AppBrandMark, SiteBrandTitle, SiteLogo } from './SiteLogo';
import { brandHeaderParts, fitLogo, pickLogo, siteBrandFrom } from './siteLogoModel';

type El = ReactElement<Record<string, unknown>>;
function find(node: ReactNode, type: unknown, out: El[] = []): El[] {
  if (Array.isArray(node)) node.forEach((n) => find(n, type, out));
  else if (node && typeof node === 'object') {
    const el = node as El;
    if (el.type === type) out.push(el);
    find(el.props.children as ReactNode, type, out);
    find(el.props.fallback as ReactNode, type, out);
  }
  return out;
}
function render(el: ReactNode): ReactNode {
  // Expand our own function components (one level per pass) so the test sees host elements.
  if (Array.isArray(el)) return el.map(render);
  if (!el || typeof el !== 'object') return el;
  const e = el as El;
  if (typeof e.type === 'function') return render((e.type as (p: unknown) => ReactNode)(e.props));
  return { ...e, props: { ...e.props, children: render(e.props.children as ReactNode), fallback: render(e.props.fallback as ReactNode) } } as El;
}
const flat = (style: unknown): Record<string, unknown> => (Array.isArray(style) ? Object.assign({}, ...style.flat(3).filter(Boolean)) : (style as Record<string, unknown>) ?? {});
const loaded = (width: number, height: number, uri = 'https://s.test/logo.png') => [[], { uri, size: { width, height } }];

beforeEach(() => {
  scheme = 'light';
  state = [];
  (jest.requireMock('react') as { __reset: () => void }).__reset();
});

describe('fitLogo', () => {
  it('a square logo gets a square box, a wordmark a wide one, inside the max box', () => {
    expect(fitLogo({ width: 512, height: 512 }, 200, 56)).toEqual({ width: 56, height: 56 });
    expect(fitLogo({ width: 400, height: 100 }, 200, 56)).toEqual({ width: 200, height: 50 });
    expect(fitLogo({ width: 300, height: 100 }, 200, 56)).toEqual({ width: 168, height: 56 });
    expect(fitLogo({ width: 0, height: 0 }, 200, 56)).toEqual({ width: 56, height: 56 });
  });
});

describe('SiteLogo', () => {
  it('in dark mode the tile hugs a square logo (not a 232px slab)', () => {
    scheme = 'dark';
    state = loaded(512, 512);
    const view = render(SiteLogo({ uri: 'https://s.test/logo.png' })) as El;
    expect(flat(view.props.style)).toMatchObject({ backgroundColor: '#FFFFFF' });
    const img = find(view, 'CachedImage')[0]!;
    expect(img.props).toMatchObject({ width: 56, height: 56, contentFit: 'contain' });
  });

  it('the box width follows the aspect ratio', () => {
    state = loaded(600, 200);
    const img = find(render(SiteLogo({ uri: 'https://s.test/logo.png' })), 'CachedImage')[0]!;
    expect(img.props).toMatchObject({ width: 168, height: 56 });
  });

  it('dark mode uses the dark logo with no tile when the site sends one', () => {
    scheme = 'dark';
    state = loaded(400, 100, 'https://s.test/dark.png');
    const view = render(SiteLogo({ uri: 'https://s.test/logo.png', darkUri: 'https://s.test/dark.png' })) as El;
    expect(flat(view.props.style).backgroundColor).toBeUndefined();
    expect(find(view, 'CachedImage')[0]!.props.uri).toBe('https://s.test/dark.png');
  });

  it('light mode never draws the tile, and aligns to the start unless asked', () => {
    state = loaded(100, 100);
    const view = render(SiteLogo({ uri: 'https://s.test/logo.png', darkUri: 'https://s.test/dark.png' })) as El;
    expect(flat(view.props.style)).toMatchObject({ alignSelf: 'flex-start' });
    expect(flat(view.props.style).backgroundColor).toBeUndefined();
    expect(find(view, 'CachedImage')[0]!.props.uri).toBe('https://s.test/logo.png');
  });

  it('a logo that failed to load leaves the fallback', () => {
    state = [['https://s.test/logo.png'], undefined];
    const out = render(SiteLogo({ uri: 'https://s.test/logo.png', fallback: 'Site name' }));
    expect(JSON.stringify(out)).toContain('Site name');
    expect(find(out, 'CachedImage')).toHaveLength(0);
  });

  it('a dark logo that failed to load falls back to the light logo on its tile', () => {
    scheme = 'dark';
    state = [['https://s.test/dark.png'], { uri: 'https://s.test/logo.png', size: { width: 400, height: 100 } }];
    const view = render(SiteLogo({ uri: 'https://s.test/logo.png', darkUri: 'https://s.test/dark.png' })) as El;
    expect(find(view, 'CachedImage')[0]!.props.uri).toBe('https://s.test/logo.png');
    expect(flat(view.props.style)).toMatchObject({ backgroundColor: '#FFFFFF' });
  });

  it('while the logo loads the fallback shows, and the hidden image takes no room', () => {
    state = [[], undefined];
    const out = render(SiteLogo({ uri: 'https://s.test/logo.png', fallback: 'Site name' }));
    expect(JSON.stringify(out)).toContain('Site name');
    const box = find(out, 'View')[0]!;
    expect(flat(box.props.style)).toMatchObject({ position: 'absolute', opacity: 0 });
  });
});

describe('pickLogo', () => {
  it('dark: the dark logo bare, else the light logo on a tile; light: the light logo bare', () => {
    expect(pickLogo('dark', 'l.png', 'd.png')).toEqual({ uri: 'd.png', tile: false });
    expect(pickLogo('dark', 'l.png', '')).toEqual({ uri: 'l.png', tile: true });
    expect(pickLogo('light', 'l.png', 'd.png')).toEqual({ uri: 'l.png', tile: false });
    expect(pickLogo('light', '', 'd.png')).toBeNull();
  });
});

describe('site brand from the config', () => {
  it('reads the Site Identity fields', () => {
    expect(siteBrandFrom({ site_icon_url: 'i.png', logo_light_url: 'l.png', logo_dark_url: 'd.png', logo_url: 'old.png' }, 'Club')).toEqual({
      name: 'Club',
      iconUrl: 'i.png',
      logoUrl: 'l.png',
      logoDarkUrl: 'd.png',
    });
  });
  it('an older plugin that sends only logo_url still gets its logo', () => {
    expect(siteBrandFrom({ logo_url: 'old.png' }, 'Club')).toEqual({ name: 'Club', iconUrl: undefined, logoUrl: 'old.png', logoDarkUrl: undefined });
    expect(siteBrandFrom(undefined, 'Club')).toMatchObject({ name: 'Club', logoUrl: undefined });
  });
  it('the name: the app name the owner set wins, else the Site Title (as on sign-in)', () => {
    expect(siteBrandFrom({ app_name: 'Tom &amp; Jerry' }, 'Site Title').name).toBe('Tom & Jerry');
    expect(siteBrandFrom({ app_name: '  ' }, 'Site Title').name).toBe('Site Title');
    expect(siteBrandFrom({}, 'Site Title').name).toBe('Site Title');
  });
});

describe('first-tab header', () => {
  const brand = { name: 'A community with a very long name that has to end cleanly', iconUrl: 'https://s.test/i.png', logoUrl: 'https://s.test/l.png' };

  it('icon + name; with no icon the logo; with neither the name', () => {
    expect(brandHeaderParts(brand, 'light')).toEqual({ icon: 'https://s.test/i.png' });
    expect(brandHeaderParts({ ...brand, iconUrl: undefined }, 'dark')).toEqual({ logo: { uri: 'https://s.test/l.png', tile: true } });
    expect(brandHeaderParts({ name: 'Club' }, 'light')).toEqual({ name: true });
  });

  it('draws the icon and a one-line name that truncates', () => {
    const out = render(SiteBrandTitle({ brand }));
    expect(find(out, 'CachedImage')[0]!.props).toMatchObject({ uri: 'https://s.test/i.png', width: 32, height: 32 });
    const name = find(out, 'Text')[0]!;
    expect(name.props).toMatchObject({ numberOfLines: 1, children: brand.name });
    expect(flat(name.props.style)).toMatchObject({ flexShrink: 1 });
  });

  it('an icon that failed to load still leaves the name', () => {
    state = ['https://s.test/i.png'];
    const out = render(SiteBrandTitle({ brand }));
    expect(find(out, 'CachedImage')).toHaveLength(0);
    expect(find(out, 'Text')[0]!.props.children).toBe(brand.name);
  });

  it('a logo that failed to load (no icon) still leaves the name', () => {
    state = [undefined, ['https://s.test/l.png'], undefined]; // SiteBrandTitle's icon state, then SiteLogo's failed + size
    const out = render(SiteBrandTitle({ brand: { ...brand, iconUrl: undefined } }));
    expect(find(out, 'CachedImage')).toHaveLength(0);
    expect(find(out, 'Text')[0]!.props.children).toBe(brand.name);
  });
});

describe('first-tab header with no icon', () => {
  const noIcon = { name: 'Town Club', logoUrl: 'https://s.test/l.png' };
  it('a wordmark carries the name, within 140 wide so the actions keep their room', () => {
    state = [undefined, [], { uri: 'https://s.test/l.png', size: { width: 800, height: 100 } }];
    const out = render(SiteBrandTitle({ brand: noIcon }));
    expect(find(out, 'CachedImage')[0]!.props).toMatchObject({ width: 140, height: 18 });
    expect(find(out, 'Text')).toHaveLength(0);
  });

  it('a squarish logo (an older plugin sends the site icon as logo_url) gets the name beside it', () => {
    state = [undefined, [], { uri: 'https://s.test/l.png', size: { width: 512, height: 512 } }];
    const out = render(SiteBrandTitle({ brand: noIcon }));
    expect(find(out, 'CachedImage')[0]!.props).toMatchObject({ width: 32, height: 32 });
    expect(find(out, 'Text')[0]!.props.children).toBe('Town Club');
  });
});

describe('before a site is known', () => {
  it('the app mark: its own icon at the sign-in logo height, and its name', () => {
    const out = render(AppBrandMark({ brand: { name: 'Listora', icon: 7 } }));
    const img = find(out, 'Image')[0]!;
    expect(img.props.source).toBe(7);
    expect(flat(img.props.style)).toMatchObject({ width: 56, height: 56 });
    expect(find(out, 'Text')[0]!.props.children).toBe('Listora');
  });
});
