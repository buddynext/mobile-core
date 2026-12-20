/**
 * Where the app's secrets live: the OS keychain via expo-secure-store. Metro picks
 * credentialStore.web.ts on web, because expo-secure-store has no web build.
 */

import * as SecureStore from 'expo-secure-store';

export interface CredentialStore {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export const credentialStore: CredentialStore = SecureStore;
