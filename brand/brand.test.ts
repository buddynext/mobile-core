import { brandExpoConfig, defineBrand, resolveBrand, type BrandProfile } from '@buddynext/mobile-core';

const DEFAULT: BrandProfile = {
  id: 'default',
  name: 'BuddyNext',
  slug: 'buddynext',
  scheme: 'buddynextapp',
  bundleId: 'com.wbcom.buddynext',
  modules: ['feed', 'spaces'],
  product: { name: 'BuddyNext', namespace: 'buddynext/v1' },
};

const WHITE_LABEL: BrandProfile = {
  ...DEFAULT,
  id: 'test-whitelabel',
  name: 'Acme Circle',
  slug: 'acme-circle',
  scheme: 'acmecircle',
  bundleId: 'com.acme.circle',
  accent: '#0E7490',
  lockedSiteUrl: 'https://circle.acme.com',
};

describe('defineBrand', () => {
  it('returns a valid profile unchanged', () => {
    expect(defineBrand(DEFAULT)).toBe(DEFAULT);
  });

  it.each([
    ['name', { name: '' }, /"default": name is required/],
    ['product.namespace', { product: { name: 'X', namespace: '' } }, /product\.namespace is required/],
    ['scheme', { scheme: 'Buddy_Next' }, /scheme "Buddy_Next"/],
    ['bundleId', { bundleId: 'buddynext' }, /bundleId "buddynext"/],
    ['androidPackage', { androidPackage: 'com.Wbcom.app' }, /androidPackage/],
    ['accent', { accent: 'purple' }, /accent "purple"/],
    ['lockedSiteUrl', { lockedSiteUrl: 'ftp://x' }, /lockedSiteUrl/],
    ['modules', { modules: ['feed', 'feed'] }, /modules lists "feed" twice/],
    ['product.unwrap', { product: { name: 'X', namespace: 'x/v1', unwrap: 'data' } }, /product\.unwrap must be a function/],
  ])('names the field: %s', (_field, override, message) => {
    expect(() => defineBrand({ ...DEFAULT, ...override } as unknown as BrandProfile)).toThrow(message);
  });
});

describe('resolveBrand', () => {
  const profiles = { default: DEFAULT, 'test-whitelabel': WHITE_LABEL };

  it('picks default when APP_BRAND is unset, and the named profile when set', () => {
    expect(resolveBrand({}, profiles).name).toBe('BuddyNext');
    expect(resolveBrand({ APP_BRAND: 'test-whitelabel' }, profiles).lockedSiteUrl).toBe('https://circle.acme.com');
  });

  it('an unknown profile fails naming it and the known ones', () => {
    expect(() => resolveBrand({ APP_BRAND: 'nope' }, profiles)).toThrow(
      'Unknown brand profile "nope" (APP_BRAND). Known profiles: default, test-whitelabel'
    );
  });
});

describe('brandExpoConfig', () => {
  it('lays identity over app.json and keeps every other key', () => {
    const base = { name: 'Old', slug: 'old', version: '1.1.2', ios: { supportsTablet: true }, android: { permissions: ['X'] } };
    const out = brandExpoConfig(WHITE_LABEL, base);
    expect(out).toMatchObject({
      name: 'Acme Circle',
      slug: 'acme-circle',
      scheme: 'acmecircle',
      version: '1.1.2',
      ios: { supportsTablet: true, bundleIdentifier: 'com.acme.circle' },
      android: { permissions: ['X'], package: 'com.acme.circle' },
      extra: { brand: 'test-whitelabel' },
    });
  });

  it('loads in plain Node, as app.config.ts needs', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { execFileSync } = require('child_process');
    const out = execFileSync(process.execPath, ['-e', `console.log(typeof require(${JSON.stringify(__dirname)}).resolveBrand)`]);
    expect(String(out).trim()).toBe('function');
  });
});
