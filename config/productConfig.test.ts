/**
 * The one-shape reader, against the real `/app/config` bodies recorded in
 * buddynext-app/docs/app-plan/ecosystem/API-VERIFY.md section 6 (trimmed).
 */

import { productConfigPath, readProductConfig, type ProductProfile } from './productConfig';

const BN: ProductProfile = { name: 'BuddyNext', namespace: 'buddynext/v1' };

describe('productConfigPath', () => {
  it('defaults to /<namespace>/app/config under /wp-json', () => {
    expect(productConfigPath(BN)).toBe('/wp-json/buddynext/v1/app/config');
  });

  it('uses the profile configPath when the product keeps its config elsewhere', () => {
    expect(productConfigPath({ name: 'Listora', namespace: 'listora/v1', configPath: '/listora/v1/settings/app-config' })).toBe(
      '/wp-json/listora/v1/settings/app-config'
    );
  });
});

describe('readProductConfig: the standard shape', () => {
  it('reads BuddyNext (top level) and keeps raw for product keys', () => {
    const body = {
      contract_version: 1,
      app_enabled: true,
      min_app_version: '1.0.0',
      features: { reactions: true, polls: false, junk: 'yes' },
      auth: { register: true },
      time: { site_timezone: '', gmt_offset: 0, server_utc: '2026-12-20T00:00:00Z' },
      links: { privacy: 'https://x/p', empty: '', bad: 3 },
      config_version: 'abc',
      integrations: { media: { enabled: true } },
    };
    const config = readProductConfig(body, BN)!;
    expect(config.app_enabled).toBe(true);
    expect(config.features).toEqual({ reactions: true, polls: false });
    expect(config.auth).toEqual({ register: true });
    expect(config.time).toEqual({ site_timezone: '', gmt_offset: 0, server_utc: '2026-12-20T00:00:00Z' });
    expect(config.links).toEqual({ privacy: 'https://x/p' });
    expect(config.config_version).toBe('abc');
    expect(config.contract_version).toBe(1);
    expect(config.min_app_version).toBe('1.0.0');
    expect(config.raw.integrations).toEqual({ media: { enabled: true } });
  });

  it('fails closed on every key that is missing or malformed', () => {
    const config = readProductConfig({ app_enabled: 'true', features: [true], auth: 'x', time: 5 }, BN)!;
    expect(config).toMatchObject({
      app_enabled: false,
      features: {},
      auth: null,
      time: null,
      links: {},
      config_version: null,
      disabled: null,
      contract_version: null,
      min_app_version: '',
    });
  });

  it('reads MediaVerse, which has no app_enabled key, as present but OFF', () => {
    const config = readProductConfig({ features: { albums: true }, auth: {} }, { name: 'MediaVerse', namespace: 'mvs/v1' });
    expect(config?.app_enabled).toBe(false);
  });

  it.each([null, 'html', 42, [], {}, { code: 'rest_no_route', message: 'No route', data: { status: 404 } }])(
    'is null for a body that is not a config: %p',
    (body) => {
      expect(readProductConfig(body, BN)).toBeNull();
    }
  );
});

describe('readProductConfig: the unwrap hook', () => {
  it('Learnomy wraps the shape in `data` and sends a disabled reason', () => {
    const learnomy: ProductProfile = {
      name: 'Learnomy',
      namespace: 'learnomy/v1',
      unwrap: (raw) => (raw as { data?: unknown }).data,
    };
    const raw = {
      data: {
        app_enabled: false,
        auth: {},
        disabled: { code: 'app_disabled_no_license', message: 'Ask the site owner.' },
      },
    };
    const config = readProductConfig(raw, learnomy)!;
    expect(config.app_enabled).toBe(false);
    expect(config.disabled).toEqual({ code: 'app_disabled_no_license', message: 'Ask the site owner.' });
    // Without the hook the same body is not a config at all.
    expect(readProductConfig(raw, { ...learnomy, unwrap: undefined })).toBeNull();
  });

  it('Eventonomy nests app.app_enabled; the hook lifts it to the top level', () => {
    const eventonomy: ProductProfile = {
      name: 'Eventonomy',
      namespace: 'eventonomy/v1',
      configPath: '/eventonomy/v1/settings/app-config',
      unwrap: (raw) => {
        const body = raw as { app?: { app_enabled?: unknown } };
        return { ...body, app_enabled: body.app?.app_enabled };
      },
    };
    expect(readProductConfig({ app: { app_enabled: true }, auth: {} }, eventonomy)?.app_enabled).toBe(true);
    expect(readProductConfig({ app: {}, auth: {} }, eventonomy)?.app_enabled).toBe(false);
  });

  it('a hook that throws reads as "not this product", never as a crash', () => {
    const broken: ProductProfile = {
      name: 'X',
      namespace: 'x/v1',
      unwrap: () => {
        throw new Error('boom');
      },
    };
    expect(readProductConfig({ data: { app_enabled: true } }, broken)).toBeNull();
  });
});

describe('top level first (Learnomy moved to the standard shape)', () => {
  const learnomy: ProductProfile = {
    name: 'Learnomy',
    namespace: 'learnomy/v1',
    unwrap: (raw) => (raw as { data?: unknown }).data,
  };

  it('reads a top-level body without calling unwrap', () => {
    const unwrap = jest.fn();
    const body = {
      app_enabled: true,
      features: { quizzes: true },
      auth: {},
      time: { site_timezone: 'Europe/Berlin', gmt_offset: 1, server_utc: '2026-12-20T10:00:00Z' },
      links: { privacy: 'https://l/p' },
      contract_version: 1,
      min_app_version: '1.0.0',
    };
    const config = readProductConfig(body, { ...learnomy, unwrap })!;
    expect(unwrap).not.toHaveBeenCalled();
    expect(config).toMatchObject({ app_enabled: true, features: { quizzes: true }, contract_version: 1 });
    expect(config.time?.site_timezone).toBe('Europe/Berlin');
  });

  it('still unwraps the old `data` body from a site not yet updated', () => {
    expect(readProductConfig({ data: { app_enabled: true, auth: {} } }, learnomy)?.app_enabled).toBe(true);
  });

  it('serverUtc replaces a stale time.server_utc, and leaves an absent time block absent', () => {
    const body = { app_enabled: true, time: { site_timezone: '', gmt_offset: 0, server_utc: '2026-01-01T00:00:00Z' } };
    expect(readProductConfig(body, learnomy, '2026-12-20T10:05:00.000Z')?.time?.server_utc).toBe('2026-12-20T10:05:00.000Z');
    expect(readProductConfig(body, learnomy, null)?.time?.server_utc).toBe('2026-01-01T00:00:00Z');
    expect(readProductConfig({ app_enabled: true }, learnomy, '2026-12-20T10:05:00.000Z')?.time).toBeNull();
  });
});
