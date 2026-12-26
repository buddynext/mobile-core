/** RichText render: one paragraph stays a single Text; links route through onLinkPress, then the kit openers. */
import type { ReactElement, ReactNode } from 'react';

const openExternal = jest.fn(async (_url: string) => true);
const openSystemLink = jest.fn(async (_url: string) => true);

jest.mock('react', () => ({ ...jest.requireActual('react'), useMemo: (f: () => unknown) => f() }));
jest.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (o: Record<string, unknown>) => o.ios ?? o.default },
  ScrollView: 'ScrollView',
  Text: 'Text',
  View: 'View',
  StyleSheet: { create: (s: unknown) => s },
}));
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => new Proxy({}, { get: (_t, k) => String(k) }) }));
jest.mock('../web/openOnWebsite', () => ({ openExternal: (u: string) => openExternal(u) }));
jest.mock('./openSystemLink', () => ({ openSystemLink: (u: string) => openSystemLink(u) }));
jest.mock('./CachedImage', () => ({ CachedImage: 'CachedImage' }));

import { RichText } from './RichText';

type Props = { children?: ReactNode; onPress?: () => void; accessibilityRole?: string; uri?: string; horizontal?: boolean; style?: unknown };

/** Every element in the tree, depth first (components left unrendered except Fragments). */
function walk(node: ReactNode, out: ReactElement<Props>[] = []): ReactElement<Props>[] {
  if (Array.isArray(node)) node.forEach((n) => walk(n, out));
  else if (node && typeof node === 'object' && 'props' in node) {
    const el = node as ReactElement<Props>;
    out.push(el);
    walk(el.props.children, out);
  }
  return out;
}

const links = (tree: ReactNode) => walk(tree).filter((e) => e.props.accessibilityRole === 'link');

beforeEach(() => jest.clearAllMocks());

it('renders a one-paragraph body as a single Text', () => {
  const tree = RichText({ html: '<p>Hello <strong>there</strong></p>' }) as ReactElement<Props>;
  const top = walk(tree).filter((e) => e.type === 'Text' || e.type === 'View');
  expect(top[0].type).toBe('Text');
  expect(walk(tree).some((e) => e.type === 'View')).toBe(false);
});

it('stacks several blocks and draws images through CachedImage', () => {
  const tree = RichText({ html: '<h2>T</h2><p>a</p><img src="https://x.test/a.jpg" alt="A">' }) as ReactElement<Props>;
  expect(tree.type).toBe('View');
  expect(walk(tree).find((e) => e.type === 'CachedImage')?.props.uri).toBe('https://x.test/a.jpg');
  expect(walk(tree).some((e) => e.props.accessibilityRole === 'header')).toBe(true);
});

it('lets onLinkPress handle a link, else opens web links in the browser and mailto via the OS', () => {
  const html = '<p><a href="/members/sam">Sam</a> <a href="mailto:a@b.co">mail</a> <a href="javascript:x()">bad</a></p>';
  const handled = jest.fn((url: string) => url.includes('/members/'));
  const found = links(RichText({ html, siteUrl: 'https://site.test', onLinkPress: handled }));
  expect(found).toHaveLength(2); // the javascript: link is plain text
  found.forEach((l) => l.props.onPress?.());
  expect(handled).toHaveBeenCalledWith('https://site.test/members/sam');
  expect(openExternal).not.toHaveBeenCalled();
  expect(openSystemLink).toHaveBeenCalledWith('mailto:a@b.co');
});

it('links bare urls, and hashtags only when onHashtag is given', () => {
  const onHashtag = jest.fn();
  expect(links(RichText({ text: 'Go https://x.test #News' }))).toHaveLength(1);
  const found = links(RichText({ text: 'Go https://x.test #News', onHashtag }));
  expect(found).toHaveLength(2);
  found[0].props.onPress?.();
  found[1].props.onPress?.();
  expect(openExternal).toHaveBeenCalledWith('https://x.test/');
  expect(onHashtag).toHaveBeenCalledWith('news');
});

it('renders otpauth: and (by default) tel: links from content as plain text', () => {
  const html = '<p><a href="otpauth://totp/x?secret=ABC">Add 2FA</a> <a href="tel:+19005550100">Call</a> <a href="sms:+1900">Text</a></p>';
  expect(links(RichText({ html }))).toHaveLength(0);
  expect(links(RichText({ html, systemSchemes: ['mailto', 'tel', 'sms', 'maps'] }))).toHaveLength(2);
});

it('opens tel: through openSystemLink when the app opts in', () => {
  const found = links(RichText({ html: '<p><a href="tel:+15551234">Call us</a></p>', systemSchemes: ['tel'] }));
  expect(found).toHaveLength(1);
  found[0].props.onPress?.();
  expect(openSystemLink).toHaveBeenCalledWith('tel:+15551234');
});

const flat = (style: unknown): Record<string, unknown> =>
  Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : ((style as Record<string, unknown>) ?? {});

it('draws inline code in monospace on a token background, without linkifying it', () => {
  const tree = RichText({ html: '<p>Use <code>#include https://x.test</code></p>', onHashtag: jest.fn() });
  const code = walk(tree).find((e) => flat(e.props.style).fontFamily === 'Menlo');
  expect(flat(code?.props.style).backgroundColor).toBe('surfaceSunken');
  expect(links(tree)).toHaveLength(0);
});

it('draws a pre verbatim in a horizontal scroller', () => {
  const tree = RichText({ html: '<p>a</p><pre><code>x  = 1\n  y</code></pre>' });
  const scroller = walk(tree).find((e) => e.type === 'ScrollView');
  expect(scroller?.props.horizontal).toBe(true);
  const text = walk(scroller).find((e) => e.type === 'Text');
  expect(text?.props.children).toBe('x  = 1\n  y');
  expect(flat(text?.props.style)).toMatchObject({ fontFamily: 'Menlo', color: 'ink', writingDirection: 'ltr' });
});

it('marks h1-h6 as headers, none larger than a section title', () => {
  const heads = walk(RichText({ html: '<h1>a</h1><h3>b</h3><h6>c</h6>' })).filter((e) => e.props.accessibilityRole === 'header');
  const sizes = heads.map((h) => flat(h.props.style).fontSize as number);
  expect(sizes).toHaveLength(3);
  expect(sizes[0]).toBe(17);
  expect(sizes[0]).toBeGreaterThan(sizes[1]);
  expect(sizes[1]).toBeGreaterThan(sizes[2]);
});

it('hands images to renderImage with the resolved src and size', () => {
  const renderImage = jest.fn(() => 'IMG');
  const tree = RichText({ html: '<p>a</p><img src="/a.jpg" alt="A" width="40" height="20"><img src="javascript:x">', siteUrl: 'https://site.test', renderImage });
  expect(renderImage).toHaveBeenCalledTimes(1);
  expect(renderImage).toHaveBeenCalledWith({ src: 'https://site.test/a.jpg', alt: 'A', width: 40, height: 20 });
  expect(walk(tree).some((e) => e.type === 'CachedImage')).toBe(false);
});

it('hands a link-only paragraph to renderLinkCard, but never a refused scheme', () => {
  const renderLinkCard = jest.fn((url: string) => `CARD ${url}`);
  const html = '<p>https://x.test/a</p><p><a href="/b">/b</a></p><p>see https://x.test/c</p><p><a href="otpauth://totp/x">otpauth://totp/x</a></p>';
  RichText({ html, siteUrl: 'https://site.test', renderLinkCard });
  expect(renderLinkCard.mock.calls.map((c) => c[0])).toEqual(['https://x.test/a', 'https://site.test/b']);
  // Without the prop, the bare URL stays a plain link.
  expect(links(RichText({ html: '<p>https://x.test/a</p>' }))).toHaveLength(1);
});
