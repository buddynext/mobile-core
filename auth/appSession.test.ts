/**
 * The scheme, app name and storage prefix are the brand's (1.7.0). Native modules are
 * replaced with in-memory fakes; the handshake parsers underneath are the real ones.
 */

const store = new Map<string, string>();
const opened: { url: string; redirect: string }[] = [];
let redirectBack = '';

jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => store.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void store.set(k, v),
  deleteItemAsync: async (k: string) => void store.delete(k),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => '11111111-2222-4333-8444-555555555555' }));
jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: async (url: string, redirect: string) => {
    opened.push({ url, redirect });
    return { type: 'success', url: redirectBack };
  },
}));

import { credentialKey } from '../api/siteKey';
import { createAppSession, loadCredential, signIn } from './appSession';

beforeEach(() => {
  store.clear();
  opened.length = 0;
});

it('a brand signs in with its own scheme, name and app-id key', async () => {
  const session = createAppSession({ scheme: 'jetonomyapp', appName: 'Jetonomy', storagePrefix: 'jet' });
  redirectBack = 'jetonomyapp://auth?site_url=https%3A%2F%2Fsite.com&user_login=sam&password=abcd+efgh';

  const result = await session.signIn('https://site.com');

  expect(result).toMatchObject({ ok: true, siteUrl: 'https://site.com' });
  expect(opened[0].redirect).toBe('jetonomyapp://auth');
  expect(opened[0].url).toContain('app_name=Jetonomy');
  expect(store.has('jet.app_id')).toBe(true);
  expect(await loadCredential('https://site.com')).toEqual({ userLogin: 'sam', password: 'abcd efgh' });
});

it('refuses a redirect on another app’s scheme', async () => {
  const session = createAppSession({ scheme: 'jetonomyapp', appName: 'Jetonomy' });
  redirectBack = 'buddynextapp://auth?site_url=https%3A%2F%2Fsite.com&user_login=sam&password=x';
  expect((await session.signIn('https://site.com')).ok).toBe(false);
  expect(store.has(credentialKey('https://site.com'))).toBe(false);
});

it('the 1.6 exports keep BuddyNext’s scheme and key', async () => {
  redirectBack = 'buddynextapp://auth?site_url=https%3A%2F%2Fsite.com&user_login=sam&password=x';
  expect((await signIn('https://site.com')).ok).toBe(true);
  expect(opened[0].redirect).toBe('buddynextapp://auth');
  expect(store.has('bn.app_id')).toBe(true);
});
