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
    ['icon', { icon: '' }, /icon must be a path/],
    ['adaptiveIcon.foregroundImage', { adaptiveIcon: {} }, /adaptiveIcon\.foregroundImage must be a path/],
    ['splash.image', { splash: { backgroundColor: '#fff' } }, /splash\.image must be a path/],
    ['splash.backgroundColor', { splash: { image: './s.png', backgroundColor: 'white' } }, /splash\.backgroundColor "white"/],
    ['splash.imageWidth', { splash: { image: './s.png', imageWidth: -1 } }, /splash\.imageWidth/],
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

  it('sets the brand icon, adaptive icon and splash, keeping the splash entry\'s other options', () => {
    const base = {
      icon: './assets/icon.png',
      android: { adaptiveIcon: { foregroundImage: './assets/fg.png', backgroundImage: './assets/bg.png' } },
      plugins: ['expo-router', ['expo-splash-screen', { image: './assets/splash.png', resizeMode: 'contain', imageWidth: 200 }]],
    };
    const out = brandExpoConfig(
      {
        ...WHITE_LABEL,
        icon: './brand/acme/icon.png',
        adaptiveIcon: { foregroundImage: './brand/acme/fg.png', backgroundColor: '#0E7490' },
        splash: { image: './brand/acme/splash.png', backgroundColor: '#0E7490' },
      },
      base
    );
    expect(out.icon).toBe('./brand/acme/icon.png');
    expect(out.android.adaptiveIcon).toEqual({ foregroundImage: './brand/acme/fg.png', backgroundColor: '#0E7490' });
    expect((out as { plugins: unknown[] }).plugins).toEqual([
      'expo-router',
      ['expo-splash-screen', { image: './brand/acme/splash.png', resizeMode: 'contain', imageWidth: 200, backgroundColor: '#0E7490', dark: { image: './brand/acme/splash.png', backgroundColor: '#0B0F19' } }],
    ]);
    expect(base.plugins[1]).toEqual(['expo-splash-screen', { image: './assets/splash.png', resizeMode: 'contain', imageWidth: 200 }]);
  });

  it('adds a splash entry when app.json has none, and leaves icon and plugins alone when unset', () => {
    const withSplash = brandExpoConfig({ ...DEFAULT, splash: { image: './s.png' } }, { plugins: ['expo-router'] }) as { plugins: unknown[] };
    expect(withSplash.plugins).toEqual([
      'expo-router',
      ['expo-splash-screen', { resizeMode: 'contain', image: './s.png', imageWidth: 200, backgroundColor: '#FFFFFF', dark: { image: './s.png', backgroundColor: '#0B0F19' } }],
    ]);
    const base = { icon: './assets/icon.png', plugins: ['expo-router'] };
    expect(brandExpoConfig(DEFAULT, base)).toMatchObject(base);
  });

  it('shows the mark the same way everywhere: splash 200 wide, dark mode on the dark page, notifications in the monochrome mark', () => {
    const base = {
      android: { adaptiveIcon: { foregroundImage: './assets/fg.png', monochromeImage: './assets/mono.png' } },
      plugins: [
        ['expo-splash-screen', { image: './assets/splash.png', resizeMode: 'contain', dark: { image: './assets/old-dark.png', backgroundColor: '#1A0A2E' } }],
        'expo-notifications',
      ],
    };
    const out = brandExpoConfig({ ...DEFAULT, accent: '#4D7C0F' }, base) as { plugins: unknown[] };
    expect(out.plugins).toEqual([
      ['expo-splash-screen', { image: './assets/splash.png', resizeMode: 'contain', imageWidth: 200, backgroundColor: '#FFFFFF', dark: { image: './assets/splash.png', backgroundColor: '#0B0F19' } }],
      ['expo-notifications', { icon: './assets/mono.png', color: '#4D7C0F' }],
    ]);
    // A white-label brand's own monochrome mark replaces the default one in the notification icon too.
    const wl = brandExpoConfig({ ...WHITE_LABEL, adaptiveIcon: { foregroundImage: './brand/acme/fg.png', monochromeImage: './brand/acme/mono.png' } }, base) as { plugins: unknown[] };
    expect(wl.plugins[1]).toEqual(['expo-notifications', { icon: './brand/acme/mono.png', ...(WHITE_LABEL.accent ? { color: WHITE_LABEL.accent } : {}) }]);
    // A white-label brand with no monochrome mark drops the default notification icon rather than keep it.
    const bare = brandExpoConfig(
      { ...WHITE_LABEL, adaptiveIcon: { foregroundImage: './brand/acme/fg.png' } },
      { ...base, plugins: [['expo-notifications', { icon: './assets/mono.png' }]] }
    ) as { plugins: [string, Record<string, unknown>][] };
    expect(bare.plugins[0][1].icon).toBeUndefined();
  });

  it("puts the brand's name in every permission text, and nowhere else", () => {
    const base = {
      name: 'Old',
      ios: { infoPlist: { NSCameraUsageDescription: 'Old uses the camera.' } },
      plugins: ['expo-router', ['expo-image-picker', { photosPermission: 'Old needs photos. Old never sells them.', microphonePermission: false, image: './Old.png' }]],
    };
    const out = brandExpoConfig(WHITE_LABEL, base) as unknown as typeof base;
    expect(out.ios.infoPlist.NSCameraUsageDescription).toBe('Acme Circle uses the camera.');
    expect(out.plugins).toEqual([
      'expo-router',
      ['expo-image-picker', { photosPermission: 'Acme Circle needs photos. Acme Circle never sells them.', microphonePermission: false, image: './Old.png' }],
    ]);
    expect(base.ios.infoPlist.NSCameraUsageDescription).toBe('Old uses the camera.');
  });

  it('loads in plain Node, as app.config.ts needs', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { execFileSync } = require('child_process');
    const out = execFileSync(process.execPath, ['-e', `console.log(typeof require(${JSON.stringify(__dirname)}).resolveBrand)`]);
    expect(String(out).trim()).toBe('function');
  });
});
