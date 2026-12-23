jest.mock('./credentialStore', () => {
  const items = new Map<string, string>();
  return { credentialStore: { getItemAsync: async (k: string) => items.get(k) ?? null, setItemAsync: async (k: string, v: string) => void items.set(k, v), deleteItemAsync: async (k: string) => void items.delete(k) } };
});

import axios, { type AxiosRequestConfig } from 'axios';

import { registerSignOutCleanup } from '../session/cleanup';
import { sessionStore } from '../session/sessionStore';
import { signOutSite } from '../session/signOutSite';
import { credentialKey } from '../api/siteKey';
import { credentialStore } from './credentialStore';
import { createAppPasswordRevoke } from './revoke';

const SITE = 'https://site.example';
const UUID = '6f2b1c3e-1111-4222-8333-944455566677';

function fakeSite(introspectStatus = 200) {
  const calls: AxiosRequestConfig[] = [];
  const http = axios.create({ baseURL: `${SITE}/wp-json`, validateStatus: () => true });
  http.defaults.adapter = async (config) => {
    calls.push(config);
    const isIntrospect = config.url!.endsWith('/introspect');
    return {
      status: isIntrospect ? introspectStatus : 200,
      statusText: '',
      headers: {},
      config,
      data: isIntrospect ? { uuid: UUID } : { deleted: true },
    };
  };
  return { http, calls };
}

describe('revoke the app password on sign-out', () => {
  afterEach(() => sessionStore.getState().reset());

  it('signOutSite asks core which password is in use and deletes only that one', async () => {
    const { http, calls } = fakeSite();
    const off = registerSignOutCleanup('revoke-app-password', createAppPasswordRevoke({ http }));
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });

    const report = await signOutSite({ siteUrl: SITE });
    await report.remote;
    off();

    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'get /wp/v2/users/me/application-passwords/introspect',
      `delete /wp/v2/users/me/application-passwords/${UUID}`,
    ]);
    expect(calls[1]!.headers!.Authorization).toMatch(/^Basic /);
    expect(report.ran).toContain('cleanup:revoke-app-password');
    expect(sessionStore.getState().credential).toBeNull();
  });

  it('an adopted credential is only forgotten locally, never revoked on the site', async () => {
    const { http, calls } = fakeSite();
    await credentialStore.setItemAsync(credentialKey(SITE), JSON.stringify({ adopted: true }));
    const off = registerSignOutCleanup('revoke-app-password', createAppPasswordRevoke({ http }));
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });

    await (await signOutSite({ siteUrl: SITE })).remote;
    off();
    await credentialStore.deleteItemAsync(credentialKey(SITE));

    expect(calls).toEqual([]);
    expect(sessionStore.getState().credential).toBeNull();
  });

  it('a refusal is reported and sign-out still clears locally', async () => {
    const { http, calls } = fakeSite(401);
    const off = registerSignOutCleanup('revoke-app-password', createAppPasswordRevoke({ http }));
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    const report = await signOutSite({ siteUrl: SITE });
    await report.remote;
    off();
    expect(calls).toHaveLength(1);
    expect(report.failed.map((f) => f.name)).toEqual(['cleanup:revoke-app-password']);
    expect(sessionStore.getState().credential).toBeNull();
  });

  it('never sends a credential to a site it does not belong to', async () => {
    const { http, calls } = fakeSite();
    sessionStore.getState().setSession('https://other.example', { userLogin: 'ann', password: 'pw' });
    await expect(createAppPasswordRevoke({ http })({ siteUrl: SITE, authHeader: 'Basic x' })).rejects.toThrow('revoke skipped');
    expect(calls).toHaveLength(0);
  });

  it('signing out of a saved site that is not the live one revokes with its own header, and leaves the live session', async () => {
    const { http, calls } = fakeSite();
    const off = registerSignOutCleanup('revoke-app-password', createAppPasswordRevoke({ http }));
    sessionStore.getState().setSession('https://live.example', { userLogin: 'bo', password: 'pw' });
    const report = await signOutSite({ siteUrl: SITE, authHeader: 'Basic c2F2ZWQ6cHc=' });
    await report.remote;
    off();
    expect(report.ran).toContain('cleanup:revoke-app-password');
    expect(calls.map((c) => c.headers!.Authorization)).toEqual(['Basic c2F2ZWQ6cHc=', 'Basic c2F2ZWQ6cHc=']);
    expect(sessionStore.getState().credential).not.toBeNull();
  });

  it('a skipped revoke is reported as failed, not ran', async () => {
    const { http } = fakeSite();
    const off = registerSignOutCleanup('revoke-app-password', createAppPasswordRevoke({ http }));
    sessionStore.getState().setSession('https://live.example', { userLogin: 'bo', password: 'pw' });
    const report = await signOutSite({ siteUrl: SITE });
    await report.remote;
    off();
    expect(report.ran).not.toContain('cleanup:revoke-app-password');
    expect(report.failed.map((f) => f.name)).toContain('cleanup:revoke-app-password');
  });

  it('a silent site does not keep the member signed in; push goes first, then the password when the site answers', async () => {
    const { http, calls } = fakeSite();
    const order: string[] = [];
    let answer = () => undefined as void;
    const push = Object.assign(
      async () => {
        await new Promise<void>((done) => (answer = done));
        order.push('push');
      },
      { remote: true }
    );
    const offs = [
      registerSignOutCleanup('revoke-app-password', createAppPasswordRevoke({ http })),
      registerSignOutCleanup('push-token', push, { order: -1 }),
      registerSignOutCleanup('drafts', () => void order.push('drafts')),
    ];
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });

    const report = await signOutSite({ siteUrl: SITE, deleteCredential: async () => void order.push('stored-credential') });
    offs.forEach((off) => off());

    expect(sessionStore.getState().credential).toBeNull();
    expect(order).toEqual(['drafts', 'stored-credential']);
    expect(calls).toEqual([]);

    // Somebody else signs in on the same site before it answers: still only the first member's password goes.
    sessionStore.getState().setSession(SITE, { userLogin: 'bo', password: 'pw2' });
    answer();
    await report.remote;
    expect(order).toEqual(['drafts', 'stored-credential', 'push']);
    expect(calls.map((c) => c.headers!.Authorization)).toEqual(Array(2).fill('Basic YW5uOnB3'));
    expect(report.ran.slice(-2)).toEqual(['cleanup:push-token', 'cleanup:revoke-app-password']);
    expect(sessionStore.getState().credential).not.toBeNull();
  });

  it('a pasted password is never revoked, also when the site answers after the stored copy is gone', async () => {
    const { http, calls } = fakeSite();
    await credentialStore.setItemAsync(credentialKey(SITE), JSON.stringify({ adopted: true }));
    let answer = () => undefined as void;
    const push = Object.assign(() => new Promise<void>((done) => (answer = done)), { remote: true });
    const offs = [
      registerSignOutCleanup('push-token', push, { order: -1 }),
      registerSignOutCleanup('revoke-app-password', createAppPasswordRevoke({ http })),
    ];
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    const report = await signOutSite({ siteUrl: SITE, deleteCredential: () => credentialStore.deleteItemAsync(credentialKey(SITE)) });
    offs.forEach((off) => off());
    answer();
    await report.remote;
    expect(calls).toEqual([]);
  });
});
