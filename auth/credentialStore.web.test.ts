function fakeStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const session = fakeStorage();
const local = fakeStorage();
(globalThis as unknown as { window: unknown }).window = { sessionStorage: session, localStorage: local };

import { credentialStore } from './credentialStore.web';

test('the web credential store uses sessionStorage and never localStorage', async () => {
  await credentialStore.setItemAsync('k', 'v');
  expect(await credentialStore.getItemAsync('k')).toBe('v');
  expect(session.data.get('k')).toBe('v');
  expect(local.data.size).toBe(0);
  await credentialStore.deleteItemAsync('k');
  expect(await credentialStore.getItemAsync('k')).toBeNull();
});
