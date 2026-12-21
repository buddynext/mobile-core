/**
 * One storage per site (K8-1). Everything the app keeps for a site (the persisted query
 * cache, the outbox, drafts) goes in it, and members are kept apart by their keys
 * (`persistKey(site, member)`, `outboxKey`, `draftKey` all hash the member in). Sign-out
 * wipes the site with one `clear()` and never touches another site.
 *
 * Two backends, picked at runtime by `@buddynext/mobile-core/offline`:
 *   - MMKV: one instance per site, synchronous and fast. Needs a development build;
 *     Expo Go cannot load it.
 *   - AsyncStorage: the fallback, with every key prefixed by the site's namespace.
 * Credentials never go here; the secure store keeps them.
 */

import { siteKey } from '../api/siteKey';
import type { KeyValueStorage } from './keyValueStorage';

/** The slice of a react-native-mmkv v3 instance this uses. */
export interface MmkvLike {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  delete(key: string): void;
  getAllKeys(): string[];
  clearAll(): void;
  /** Encrypt (or re-key) the file in place. */
  recrypt?(key: string | undefined): void;
}

/** The slice of AsyncStorage this uses. */
export interface AsyncStorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
  multiRemove?(keys: readonly string[]): Promise<void>;
}

export type SiteStorageBackend =
  | { kind: 'mmkv'; open: (id: string) => MmkvLike }
  | { kind: 'async-storage'; storage: AsyncStorageLike };

export interface SiteStorage extends KeyValueStorage {
  getAllKeys(): Promise<readonly string[]>;
  /** Remove everything this site stored, for every member. */
  clear(): Promise<void>;
  /** Which backend is in use, for diagnostics. */
  readonly kind: SiteStorageBackend['kind'];
}

/** The namespace (MMKV instance id, or AsyncStorage key prefix) of one site. */
export function siteStorageId(siteUrl: string): string {
  return `bn-site-${siteKey(siteUrl)}`;
}

export function createSiteStorage(siteUrl: string, backend: SiteStorageBackend): SiteStorage {
  const id = siteStorageId(siteUrl);
  if (backend.kind === 'mmkv') {
    const mmkv = backend.open(id);
    return {
      kind: 'mmkv',
      getItem: async (key) => mmkv.getString(key) ?? null,
      setItem: async (key, value) => mmkv.set(key, value),
      removeItem: async (key) => mmkv.delete(key),
      getAllKeys: async () => mmkv.getAllKeys(),
      clear: async () => mmkv.clearAll(),
    };
  }
  const inner = backend.storage;
  const prefix = `${id}:`;
  const ownKeys = async () => (await inner.getAllKeys()).filter((key) => key.startsWith(prefix));
  return {
    kind: 'async-storage',
    getItem: (key) => inner.getItem(prefix + key),
    setItem: (key, value) => inner.setItem(prefix + key, value),
    removeItem: (key) => inner.removeItem(prefix + key),
    getAllKeys: async () => (await ownKeys()).map((key) => key.slice(prefix.length)),
    clear: async () => {
      const keys = await ownKeys();
      if (inner.multiRemove) {
        await inner.multiRemove(keys);
      } else {
        for (const key of keys) {
          await inner.removeItem(key);
        }
      }
    },
  };
}
