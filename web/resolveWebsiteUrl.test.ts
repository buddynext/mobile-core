import { externalUrl, resolveWebsiteUrl } from './resolveWebsiteUrl';

describe('resolveWebsiteUrl', () => {
  const SITE = 'https://community.example.com';

  it.each([
    ['/membership/', 'https://community.example.com/membership/'],
    ['membership', 'https://community.example.com/membership'],
    ['/shop/?plan=2#buy', 'https://community.example.com/shop/?plan=2#buy'],
    ['https://community.example.com/events/1/', 'https://community.example.com/events/1/'],
  ])('keeps %s on the site', (path, expected) => {
    expect(resolveWebsiteUrl(SITE, path)).toBe(expected);
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,<b>x</b>',
    '//evil.com/x',
    '\\\\evil.com',
    'https://evil.com/membership',
    'https://user:pass@community.example.com/',
    'http://community.example.com/',
    'https://community.example.com.evil.com/',
    'https://community.example.com:8443/',
  ])('refuses %s', (path) => {
    expect(resolveWebsiteUrl(SITE, path)).toBeNull();
  });

  it('allows http only when the site itself is http (a Local dev site)', () => {
    expect(resolveWebsiteUrl('http://buddynext.local', '/x')).toBe('http://buddynext.local/x');
  });

  it('refuses when the site URL is not http(s)', () => {
    expect(resolveWebsiteUrl('ftp://site', '/x')).toBeNull();
    expect(resolveWebsiteUrl('not a url', '/x')).toBeNull();
  });
});

describe('externalUrl', () => {
  it('allows plain http and https anywhere', () => {
    expect(externalUrl('https://jobs.example.org/apply?id=3')).toBe('https://jobs.example.org/apply?id=3');
    expect(externalUrl(' http://example.org ')).toBe('http://example.org/');
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'intent://x', 'https://u:p@x.org', '', 'x'])(
    'refuses %s',
    (url) => {
      expect(externalUrl(url)).toBeNull();
    }
  );
});
