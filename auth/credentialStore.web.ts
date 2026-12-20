/**
 * Web build of credentialStore.ts. The browser has no keychain, and localStorage would keep
 * the long-lived app password on disk where any script injected into the page can read it.
 * sessionStorage lasts for the tab only, so the member signs in again in a new session.
 */

import type { CredentialStore } from './credentialStore';

const store = (): Storage => window.sessionStorage;

export const credentialStore: CredentialStore = {
  getItemAsync: async (key) => store().getItem(key),
  setItemAsync: async (key, value) => store().setItem(key, value),
  deleteItemAsync: async (key) => store().removeItem(key),
};
