const data = new Map<string, string>();
jest.mock(
  '@react-native-async-storage/async-storage',
  () => ({
    default: {
      getItem: async (k: string) => data.get(k) ?? null,
      setItem: async (k: string, v: string) => void data.set(k, v),
      removeItem: async (k: string) => void data.delete(k),
    },
  }),
  { virtual: true },
);

import { credentialStore } from './credentialStore.web';

test('the web credential store round-trips through AsyncStorage without expo-secure-store', async () => {
  await credentialStore.setItemAsync('k', 'v');
  expect(await credentialStore.getItemAsync('k')).toBe('v');
  await credentialStore.deleteItemAsync('k');
  expect(await credentialStore.getItemAsync('k')).toBeNull();
});
