/**
 * The product gate, through real axios instances with stubbed adapters.
 *
 * The finding this guards (Eventonomy simulator): a network failure was shown as "the app
 * is turned off". Here a failure to reach the site can only ever be `unreachable`.
 */

import axios, { type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';

import { createConditionalCache } from '../api/conditional';
import type { ProductProfile } from '../config/productConfig';
import { bootstrapProductGate, evaluateProductGate, fetchProductConfig } from './productGate';

const BN: ProductProfile = { name: 'BuddyNext', namespace: 'buddynext/v1', understoodContract: 1 };
const APP = { appVersion: '1.2.0' };
const OPEN = { contract_version: 1, app_enabled: true, min_app_version: '', features: {}, auth: {} };

interface Reply {
  status: number;
  data?: unknown;
  headers?: Record<string, string>;
}

/** A client that answers from a script and records what it was asked. */
function scripted(replies: (Reply | Error)[]) {
  const seen: InternalAxiosRequestConfig[] = [];
  const adapter: AxiosAdapter = async (config) => {
    seen.push(config);
    const next = replies.shift();
    if (!next || next instanceof Error) {
      throw next ?? new Error('no reply');
    }
    return { data: next.data ?? '', status: next.status, statusText: '', headers: next.headers ?? {}, config };
  };
  return { client: axios.create({ adapter, validateStatus: () => true }), seen };
}

const run = (replies: (Reply | Error)[]) => {
  const { client } = scripted(replies);
  return bootstrapProductGate('https://site.com', BN, APP, { client, cache: createConditionalCache() });
};

describe('a network failure is never "app turned off"', () => {
  it.each([
    ['offline (throws)', new Error('ENOTFOUND')],
    ['timeout', Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })],
    ['502', { status: 502, data: '<html>Bad Gateway</html>' }],
    ['429 rate limited', { status: 429, data: { code: 'rate_limited' } }],
    ['503', { status: 503, data: { app_enabled: false } }],
  ])('%s -> unreachable', async (_label, reply) => {
    expect(await run([reply as Reply | Error])).toEqual({ ok: false, reason: 'unreachable' });
  });
});

describe('order and reasons', () => {
  it('opens on a reachable, enabled site', async () => {
    const status = await run([{ status: 200, data: OPEN }]);
    expect(status.ok).toBe(true);
  });

  it('a 404 rest_no_route is wrong-site (the plugin is not there), not offline', async () => {
    expect(await run([{ status: 404, data: { code: 'rest_no_route' } }])).toEqual({ ok: false, reason: 'wrong-site' });
  });

  it('an HTML page with 200 is wrong-site', async () => {
    expect(await run([{ status: 200, data: '<html></html>' }])).toEqual({ ok: false, reason: 'wrong-site' });
  });

  it('a newer contract is checked before app_enabled', async () => {
    const status = await run([{ status: 200, data: { ...OPEN, contract_version: 2, app_enabled: false } }]);
    expect(status).toEqual({ ok: false, reason: 'contract-too-new' });
  });

  it('a product without contract_version is not judged on it', async () => {
    const status = await run([{ status: 200, data: { app_enabled: true, auth: {} } }]);
    expect(status.ok).toBe(true);
  });

  it('the version floor is checked before the licence and fails open on junk', async () => {
    expect(await run([{ status: 200, data: { ...OPEN, min_app_version: '9.0.0', app_enabled: false } }])).toEqual({
      ok: false,
      reason: 'app-too-old',
      minAppVersion: '9.0.0',
    });
    expect((await run([{ status: 200, data: { ...OPEN, min_app_version: 'x.y' } }])).ok).toBe(true);
  });

  it('app-disabled carries the plugin reason', async () => {
    const disabled = { code: 'app_disabled_by_owner', message: 'Back soon.' };
    expect(await run([{ status: 200, data: { ...OPEN, app_enabled: false, disabled } }])).toEqual({
      ok: false,
      reason: 'app-disabled',
      disabled,
    });
  });
});

describe('ETag revalidation', () => {
  it('sends If-None-Match with the last ETag and keeps the body on 304', async () => {
    const cache = createConditionalCache();
    const { client, seen } = scripted([
      { status: 200, data: OPEN, headers: { etag: '"v1"' } },
      { status: 304 },
    ]);

    const first = await fetchProductConfig('https://site.com', BN, { client, cache });
    const second = await fetchProductConfig('https://site.com', BN, { client, cache });

    expect(seen[0]!.headers['If-None-Match']).toBeUndefined();
    expect(second).toMatchObject({ reachable: true, body: OPEN });
    expect(seen[1]!.headers['If-None-Match']).toBe('"v1"');
    expect(seen[1]!.url).toBe('https://site.com/wp-json/buddynext/v1/app/config');
    expect(evaluateProductGate(second, BN, APP).ok).toBe(true);
  });

  it('on a 304 the server time is the HTTP Date header, not the cached server_utc', async () => {
    const cache = createConditionalCache();
    const timed = { ...OPEN, time: { site_timezone: '', gmt_offset: 0, server_utc: '2026-12-20T10:00:00Z' } };
    const { client } = scripted([
      { status: 200, data: timed, headers: { etag: '"v1"', date: 'Sun, 20 Dec 2026 10:00:00 GMT' } },
      { status: 304, headers: { date: 'Sun, 20 Dec 2026 10:45:30 GMT' } },
    ]);
    const first = evaluateProductGate(await fetchProductConfig('https://site.com', BN, { client, cache }), BN, APP);
    const second = evaluateProductGate(await fetchProductConfig('https://site.com', BN, { client, cache }), BN, APP);
    expect(first.ok && first.config.time?.server_utc).toBe('2026-12-20T10:00:00Z');
    expect(second.ok && second.config.time?.server_utc).toBe('2026-12-20T10:45:30.000Z');
  });

  it('a changed body (licence lapsed) replaces the kept one', async () => {
    const cache = createConditionalCache();
    const { client } = scripted([
      { status: 200, data: OPEN, headers: { etag: '"v1"' } },
      { status: 200, data: { ...OPEN, app_enabled: false }, headers: { etag: '"v2"' } },
    ]);
    await fetchProductConfig('https://site.com', BN, { client, cache });
    const status = evaluateProductGate(await fetchProductConfig('https://site.com', BN, { client, cache }), BN, APP);
    expect(status).toMatchObject({ ok: false, reason: 'app-disabled' });
  });

  it('a 304 for a body this process never saw is unreachable (retry), not a guess', async () => {
    const { client } = scripted([{ status: 304 }]);
    expect(await fetchProductConfig('https://site.com', BN, { client, cache: createConditionalCache() })).toEqual({
      reachable: false,
    });
  });

  it('asks the network every time: the permission is never remembered', async () => {
    const cache = createConditionalCache();
    const { client, seen } = scripted([
      { status: 200, data: OPEN, headers: { etag: '"v1"' } },
      { status: 304 },
      { status: 304 },
    ]);
    for (let i = 0; i < 3; i += 1) {
      await fetchProductConfig('https://site.com', BN, { client, cache });
    }
    expect(seen).toHaveLength(3);
  });
});
