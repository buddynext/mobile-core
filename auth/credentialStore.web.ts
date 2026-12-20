/**
 * Web build of credentialStore.ts. The browser has no keychain, so this is AsyncStorage
 * (localStorage on web) behind the same three calls: same-origin script can read it, which
 * is the platform's limit, not something the kit can raise.
 */

import type { CredentialStore } from './credentialStore';
import type { KeyValueStorage } from '../storage/keyValueStorage';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const storage = (): KeyValueStorage => require('@react-native-async-storage/async-storage').default;

export const credentialStore: CredentialStore = {
  getItemAsync: (key) => storage().getItem(key),
  setItemAsync: (key, value) => storage().setItem(key, value),
  deleteItemAsync: (key) => storage().removeItem(key),
};
