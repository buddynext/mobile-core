/**
 * An adopted application password (1.13.0) is the owner's: adopt stores it like a normal
 * sign-in result, and signing out of it clears it locally and never calls a revoke route.
 */

const store = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => store.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void store.set(k, v),
  deleteItemAsync: async (k: string) => void store.delete(k),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => '11111111-2222-4333-8444-555555555555' }));
jest.mock('expo-web-browser', () => ({}));

import axios, { type AxiosRequestConfig } from 'axios';

import { credentialKey } from '../api/siteKey';
import { registerSignOutCleanup } from '../session/cleanup';
import { sessionStore } from '../session/sessionStore';
import { signOutSite } from '../session/signOutSite';
import { createAppSession, signOut } from './appSession';
import { createAppPasswordRevoke } from './revoke';

const SITE = 'https://site.example';
const APP_PW = 'abcd EFGH 1234 ijkl MNOP 5678';
const UUID = '6f2b1c3e-1111-4222-8333-944455566677';

function patchAxiosForSite() {
  const calls: AxiosRequestConfig[] = [];
  const adapter = async (config: AxiosRequestConfig) => {
    calls.push(config);
    const data = String(config.url).endsWith('/introspect') ? { uuid: UUID } : { username: 'ann' };
    return { status: 200, statusText: '', headers: {}, config, data };
  };
  const create = axios.create.bind(axios);
  const spy = jest.spyOn(axios, 'create').mockImplementation((cfg) => create({ ...cfg, adapter: adapter as never }));
  return { calls, spy };
}

afterEach(() => {
  store.clear();
  sessionStore.getState().reset();
  jest.restoreAllMocks();
});

it('stores the adopted credential exactly where a sign-in puts it, and loads it back', async () => {
  const { spy } = patchAxiosForSite();
  const session = createAppSession({ scheme: 'x', appName: 'X' });
  const result = await session.adoptAppPassword({ siteUrl: SITE, username: 'ann', appPassword: APP_PW });
  expect(result.ok).toBe(true);
  expect(store.has(credentialKey(SITE))).toBe(true);
  expect(await session.loadCredential(SITE)).toMatchObject({ userLogin: 'ann', password: APP_PW });
  spy.mockRestore();
});

it('signing out of an adopted credential never touches the application-passwords route', async () => {
  const { calls } = patchAxiosForSite();
  const session = createAppSession({ scheme: 'x', appName: 'X' });
  await session.adoptAppPassword({ siteUrl: SITE, username: 'ann', appPassword: APP_PW });
  const verifyCalls = calls.length;
  const credential = (await session.loadCredential(SITE))!;
  sessionStore.getState().setSession(SITE, credential);
  const off = registerSignOutCleanup('revoke-app-password', createAppPasswordRevoke());

  const report = await signOutSite({ siteUrl: SITE, deleteCredential: signOut });
  off();

  expect(calls.slice(verifyCalls)).toEqual([]);
  expect(report.failed).toEqual([]);
  expect(store.has(credentialKey(SITE))).toBe(false);
  expect(sessionStore.getState().credential).toBeNull();
});

it('a minted credential is still revoked (the guard is the marker, not a blanket skip)', async () => {
  const { calls } = patchAxiosForSite();
  store.set(credentialKey(SITE), JSON.stringify({ userLogin: 'ann', password: APP_PW }));
  sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: APP_PW });
  const http = axios.create({ baseURL: `${SITE}/wp-json`, validateStatus: () => true });
  const off = registerSignOutCleanup('revoke-app-password', createAppPasswordRevoke({ http }));
  await signOutSite({ siteUrl: SITE, deleteCredential: signOut });
  off();
  expect(calls.map((c) => c.method)).toEqual(['get', 'delete']);
});
