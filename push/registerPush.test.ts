import axios, { type AxiosRequestConfig } from 'axios';

import { registerSignOutCleanup } from '../session/cleanup';
import { sessionStore } from '../session/sessionStore';
import { signOutSite } from '../session/signOutSite';
import { createMemoryStorage } from '../storage/keyValueStorage';
import { createAppPasswordRevoke } from '../auth/revoke';
import { buildRegistration, pendingPushUnregisters, pushAppId, retryPendingUnregisters, createPushUnregister, registerPush, resetPushDevices, setPushDeviceStorage } from './registerPush';

const SITE = 'https://site.example';
const BN = { path: '/buddynext-pro/v1/me/push-tokens', unregisterPath: '/buddynext-pro/v1/me/push-tokens/{id}' };

function fakeSite(status = 201, deleteStatus = 200) {
  const calls: AxiosRequestConfig[] = [];
  let next = 40;
  const http = axios.create({ baseURL: `${SITE}/wp-json`, validateStatus: () => true });
  http.defaults.adapter = async (config) => {
    calls.push(config);
    if (config.url!.endsWith('/introspect')) {
      return { status: 200, statusText: '', headers: {}, config, data: { uuid: '6f2b1c3e-1111-4222-8333-944455566677' } };
    }
    return { status: config.method === 'post' ? status : config.method === 'delete' && config.url!.includes('push-tokens') ? deleteStatus : 200, statusText: '', headers: {}, config, data: { id: next++ } };
  };
  return { http, calls };
}

const ANN = `Basic ${btoa('ann:pw')}`;
const EMPTY = JSON.stringify({ devices: {}, pending: {} });

const input = { token: 'ExponentPushToken[a]', app_id: 'buddynext', platform: 'ios' as const };

describe('buildRegistration', () => {
  it('uses the product route and field names', () => {
    expect(buildRegistration(BN, input)).toEqual({
      path: BN.path,
      body: { token: 'ExponentPushToken[a]', app_id: 'buddynext', platform: 'ios' },
    });
    expect(buildRegistration({ path: '/wcb/v1/push/register-device', tokenField: 'expo_push_token' }, { ...input, locale: 'de_DE' }).body).toEqual({
      expo_push_token: 'ExponentPushToken[a]',
      app_id: 'buddynext',
      platform: 'ios',
      locale: 'de_DE',
    });
  });
});

describe('pushAppId', () => {
  it('is the app name, sanitize_key style, at most 36 characters', () => {
    expect(pushAppId('BuddyNext')).toBe('buddynext');
    expect(pushAppId('Media Verse.app!')).toBe('mediaverseapp');
    expect(pushAppId('x'.repeat(50))).toHaveLength(36);
    expect(buildRegistration({ path: '/p' }, { ...input, app_id: 'LearnOmy' }).body.app_id).toBe('learnomy');
  });
});

describe('registerPush and its sign-out cleanup', () => {
  beforeEach(() => resetPushDevices());
  afterEach(() => sessionStore.getState().reset());

  it('registers with the member header and the app id', async () => {
    const { http, calls } = fakeSite();
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    expect(await registerPush(input, { siteUrl: SITE, push: BN, http })).toBe('40');
    expect(calls[0]!.url).toBe(BN.path);
    expect(JSON.parse(calls[0]!.data as string)).toMatchObject({ app_id: 'buddynext' });
    expect(calls[0]!.headers!.Authorization).toMatch(/^Basic /);
  });

  it('reads the id from a flat body or a data envelope, else uses the token as the id', async () => {
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    const answer = (data: unknown) =>
      axios.create({ baseURL: `${SITE}/wp-json`, validateStatus: () => true, adapter: async (config) => ({ status: 201, statusText: '', headers: {}, config, data }) });
    expect(await registerPush(input, { siteUrl: SITE, push: BN, http: answer({ id: 7 }) })).toBe('7');
    expect(await registerPush(input, { siteUrl: SITE, push: BN, http: answer({ data: { id: 12 } }) })).toBe('12');
    expect(await registerPush(input, { siteUrl: SITE, push: BN, http: answer({ data: { id: 'abc' } }) })).toBe('abc');
    expect(await registerPush(input, { siteUrl: SITE, push: BN, http: answer({ registered: true }) })).toBe(input.token);
    expect(await registerPush(input, { siteUrl: SITE, push: BN, http: answer({ data: { id: { x: 1 } } }) })).toBe(input.token);
  });

  it('unregisters by token when the plugin returns no id, and still prefers a real id', async () => {
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    const urls: string[] = [];
    const site = (data: unknown) =>
      axios.create({ baseURL: `${SITE}/wp-json`, validateStatus: () => true, adapter: async (config) => { urls.push(`${config.method} ${config.url}`); return { status: 200, statusText: '', headers: {}, config, data }; } });
    const push = { path: '/jetonomy/v1/push/register-device', tokenField: 'expo_push_token', unregisterPath: '/jetonomy/v1/push/register-device?expo_push_token={id}' };
    expect(await registerPush(input, { siteUrl: SITE, push, http: site({ registered: true }) })).toBe(input.token);
    await createPushUnregister({ http: site({}) })({ siteUrl: SITE, authHeader: ANN } as never);
    expect(urls.pop()).toBe(`delete /jetonomy/v1/push/register-device?expo_push_token=${encodeURIComponent(input.token)}`);
    expect(await registerPush(input, { siteUrl: SITE, push: BN, http: site({ id: 5 }) })).toBe('5');
  });

  it('never registers on a site the credential does not belong to', async () => {
    const { http, calls } = fakeSite();
    sessionStore.getState().setSession('https://other.example', { userLogin: 'ann', password: 'pw' });
    expect(await registerPush(input, { siteUrl: SITE, push: BN, http })).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('a refused registration throws, for the caller to treat as no push', async () => {
    const { http } = fakeSite(403);
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    await expect(registerPush(input, { siteUrl: SITE, push: BN, http })).rejects.toThrow('403');
  });

  it('a new token registers again and deletes the old row', async () => {
    const { http, calls } = fakeSite();
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    await registerPush(input, { siteUrl: SITE, push: BN, http });
    await registerPush({ ...input, token: 'ExponentPushToken[b]' }, { siteUrl: SITE, push: BN, http });
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([`post ${BN.path}`, `post ${BN.path}`, `delete ${BN.path}/40`]);
  });

  it('signOutSite deletes the device row, even after a relaunch', async () => {
    const storage = createMemoryStorage();
    setPushDeviceStorage(storage);
    const { http, calls } = fakeSite();
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    await registerPush(input, { siteUrl: SITE, push: BN, http });

    // Relaunch: memory gone, storage kept.
    resetPushDevices();
    setPushDeviceStorage(storage);
    const off = registerSignOutCleanup('push-token', createPushUnregister({ http }));
    const report = await signOutSite({ siteUrl: SITE });
    await report.remote;
    off();

    expect(report.ran).toContain('cleanup:push-token');
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([`post ${BN.path}`, `delete ${BN.path}/40`]);
    expect(await storage.getItem('kit.push.devices')).toBe(EMPTY);
  });

  it.each([['signs out', null], ['is replaced by sam', 'sam']])('a member who %s before the site answers still owns the row', async (_what, nextLogin) => {
    const { http, calls } = fakeSite();
    const answer = http.defaults.adapter as (config: AxiosRequestConfig) => Promise<never>;
    http.defaults.adapter = async (config) => {
      if (config.method === 'post') {
        sessionStore.getState().reset();
        if (nextLogin) sessionStore.getState().setSession(SITE, { userLogin: nextLogin, password: 'pw' });
      }
      return answer(config);
    };
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    await registerPush(input, { siteUrl: SITE, push: BN, http });
    await createPushUnregister({ http })({ siteUrl: SITE, authHeader: ANN });
    expect(calls.filter((c) => c.method === 'delete').map((c) => c.url)).toEqual(['/buddynext-pro/v1/me/push-tokens/40']);
  });

  it('removing a saved site that is not the live session unregisters with that site header and leaves the session', async () => {
    const { http, calls } = fakeSite();
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    await registerPush(input, { siteUrl: SITE, push: BN, http });
    sessionStore.getState().setSession('https://live.example', { userLogin: 'bo', password: 'pw2' });

    const off = registerSignOutCleanup('push-token', createPushUnregister({ http }));
    await (await signOutSite({ siteUrl: SITE, authHeader: ANN })).remote;
    off();

    expect(calls[1]!.headers!.Authorization).toBe(ANN);
    expect(sessionStore.getState().credential).not.toBeNull();
  });

  it('a site with no unregister route is forgotten locally without a request', async () => {
    const { http, calls } = fakeSite();
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    await registerPush(input, { siteUrl: SITE, push: { path: '/auth/devices' }, http });
    await createPushUnregister({ http })({ siteUrl: SITE, authHeader: 'Basic x' });
    expect(calls).toHaveLength(1);
  });

  it('unregister runs before the app password revoke, whatever the registration order', async () => {
    const { http, calls } = fakeSite();
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    await registerPush(input, { siteUrl: SITE, push: BN, http });
    const offRevoke = registerSignOutCleanup('revoke-app-password', createAppPasswordRevoke({ http }));
    const offPush = registerSignOutCleanup('push-token', createPushUnregister({ http }), { order: -1 });
    const report = await signOutSite({ siteUrl: SITE });
    await report.remote;
    offRevoke();
    offPush();
    expect(report.ran.slice(-2)).toEqual(['cleanup:push-token', 'cleanup:revoke-app-password']);
    expect(calls.map((c) => `${c.method} ${c.url}`).slice(1, 3)).toEqual([`delete ${BN.path}/40`, 'get /wp/v2/users/me/application-passwords/introspect']);
  });

  it('signing straight back in waits for the old removal, so it cannot take the new registration', async () => {
    const { http, calls } = fakeSite();
    const answer = http.defaults.adapter as (config: AxiosRequestConfig) => Promise<never>;
    let release = () => undefined as void;
    http.defaults.adapter = async (config) => {
      if (config.method === 'delete') await new Promise<void>((done) => (release = done));
      return answer(config);
    };
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    await registerPush(input, { siteUrl: SITE, push: BN, http });
    const off = registerSignOutCleanup('push-token', createPushUnregister({ http }), { order: -1 });
    const report = await signOutSite({ siteUrl: SITE });
    off();

    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    const again = registerPush(input, { siteUrl: SITE, push: BN, http });
    await new Promise((done) => setTimeout(done, 5));
    release();
    await Promise.all([report.remote, again]);
    expect(calls.map((c) => c.method)).toEqual(['post', 'delete', 'post']);
    expect(pendingPushUnregisters()).toEqual([]);
  });

  it('a failed unregister keeps the record, is reported, and is retried on the next launch', async () => {
    const storage = createMemoryStorage();
    setPushDeviceStorage(storage);
    const failing = fakeSite(201, 500);
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    await registerPush(input, { siteUrl: SITE, push: BN, http: failing.http });

    const off = registerSignOutCleanup('push-token', createPushUnregister({ http: failing.http }), { order: -1 });
    const report = await signOutSite({ siteUrl: SITE });
    await report.remote;
    off();
    expect(report.failed.map((f) => f.name)).toEqual(['cleanup:push-token']);
    expect(pendingPushUnregisters()).toEqual([{ siteUrl: SITE, id: '40', member: 'ann' }]);
    expect(JSON.parse((await storage.getItem('kit.push.devices'))!).pending).not.toEqual({});

    // Relaunch: the site's credential is still saved, the server answers now.
    resetPushDevices();
    setPushDeviceStorage(storage);
    const ok = fakeSite();
    expect(await retryPendingUnregisters(async () => ANN, { http: ok.http })).toBe(0);
    expect(ok.calls.map((c) => `${c.method} ${c.url}`)).toEqual([`delete ${BN.path}/40`]);
    expect(await storage.getItem('kit.push.devices')).toBe(EMPTY);
  });

  it('no header at sign-out: kept as pending and reported, never silently dropped', async () => {
    const { http, calls } = fakeSite();
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    await registerPush(input, { siteUrl: SITE, push: BN, http });
    await expect(createPushUnregister({ http })({ siteUrl: SITE, authHeader: null })).rejects.toThrow('pending');
    expect(calls).toHaveLength(1);
    expect(await retryPendingUnregisters(async () => null, { http })).toBe(1);
  });

  it("member A's parked row is never deleted with member B's header, and stays pending until A's delete succeeds", async () => {
    const { http, calls } = fakeSite();
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    await registerPush(input, { siteUrl: SITE, push: BN, http }); // A: row 40
    // A's session ends without a sign-out; B signs in on the same phone with a new token.
    sessionStore.getState().setSession(SITE, { userLogin: 'bob', password: 'pw2' });
    await registerPush({ ...input, token: 'ExponentPushToken[b]' }, { siteUrl: SITE, push: BN, http }); // B: row 41
    expect(calls.filter((c) => c.method === 'delete')).toHaveLength(0);
    expect(pendingPushUnregisters()).toEqual([{ siteUrl: SITE, id: '40', member: 'ann' }]);

    // A retry with B's stored header still leaves it alone.
    const bobHeader = calls[1]!.headers!.Authorization as string;
    expect(await retryPendingUnregisters(async () => bobHeader, { http })).toBe(1);
    expect(calls.filter((c) => c.method === 'delete')).toHaveLength(0);

    // A's own delete fails, then succeeds.
    const annHeader = calls[0]!.headers!.Authorization as string;
    const failing = fakeSite(201, 500);
    expect(await retryPendingUnregisters(async () => annHeader, { http: failing.http })).toBe(1);
    expect(await retryPendingUnregisters(async () => annHeader, { http })).toBe(0);
    expect(calls.filter((c) => c.method === 'delete').map((c) => c.url)).toEqual([`${BN.path}/40`]);
  });
});
