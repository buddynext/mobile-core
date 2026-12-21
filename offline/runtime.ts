/**
 * The runtime picks for `/offline` (1.8.0). Each optional native module is looked up when
 * first needed and the kit falls back when it is missing, so one bundle runs in Expo Go
 * and in a development or store build:
 *   - storage: MMKV (`react-native-mmkv` v3, development build only) else AsyncStorage;
 *   - connectivity: NetInfo when installed, else request outcomes plus a probe;
 *   - the OS HTTP cache: the kit's own `MobileCoreHttpCache` native module (autolinked from
 *     this package in a development or store build); in Expo Go it is absent and nothing
 *     is cleared, which `clearHttpCache` reports as false.
 * The requires sit in try/catch so Metro treats them as optional dependencies.
 */

import { createConnectivity, type Connectivity } from '../net/connectivity';
import type { ConnectionState } from '../net/quality';
import type { KeyValueStorage } from '../storage/keyValueStorage';
import { openEncryptedMmkv } from '../storage/encryptedMmkv';
import { createSiteStorage, type AsyncStorageLike, type MmkvLike, type SiteStorage, type SiteStorageBackend } from '../storage/siteStorage';

let backend: SiteStorageBackend | null = null;

/** MMKV when the native module loads, else AsyncStorage. Picked once per process. */
export function pickStorageBackend(): SiteStorageBackend {
  if (backend) {
    return backend;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { MMKV } = require('react-native-mmkv') as { MMKV: new (config: { id: string; encryptionKey?: string }) => MmkvLike };
    new MMKV({ id: 'bn-probe' }); // throws in Expo Go: the native module is not there
    backend = { kind: 'mmkv', open: (id) => openEncryptedMmkv(MMKV, id) };
  } catch {
    // Its own try: Metro does not treat a require inside a catch block as optional.
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const AsyncStorage = require('@react-native-async-storage/async-storage').default as AsyncStorageLike;
      backend = { kind: 'async-storage', storage: AsyncStorage };
    } catch (error) {
      throw new Error(`No storage backend: install react-native-mmkv or @react-native-async-storage/async-storage (${String(error)})`);
    }
  }
  return backend;
}

/** This site's storage on the picked backend. */
export function openSiteStorage(siteUrl: string): SiteStorage {
  return createSiteStorage(siteUrl, pickStorageBackend());
}

/**
 * The app's own storage (1.11.1), on the same backend but outside every site's namespace, so
 * signing out of a site (which clears that site's storage) keeps it. Holds small kit flags
 * such as accepted terms, never credentials.
 */
export function openAppStorage(): KeyValueStorage {
  const picked = pickStorageBackend();
  if (picked.kind === 'mmkv') {
    const mmkv = picked.open('bn-app');
    return {
      getItem: async (key) => mmkv.getString(key) ?? null,
      setItem: async (key, value) => mmkv.set(key, value),
      removeItem: async (key) => mmkv.delete(key),
    };
  }
  const inner = picked.storage;
  return {
    getItem: (key) => inner.getItem(`bn-app:${key}`),
    setItem: (key, value) => inner.setItem(`bn-app:${key}`, value),
    removeItem: (key) => inner.removeItem(`bn-app:${key}`),
  };
}

interface NetInfoModule {
  addEventListener(listener: (state: ConnectionState) => void): () => void;
}

/**
 * Start the connectivity signal. `probe` is used while offline (and is all there is
 * without NetInfo); `setOnline` should be `(online) => onlineManager.setOnline(online)`.
 */
export function startConnectivity(options: {
  probe?: () => Promise<boolean>;
  probeIntervalMs?: number;
  setOnline?: (online: boolean) => void;
}): Connectivity {
  let netInfo: NetInfoModule | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    netInfo = require('@react-native-community/netinfo').default as NetInfoModule;
  } catch {
    netInfo = null;
  }
  return createConnectivity({
    ...options,
    subscribeNative: netInfo ? (listener) => netInfo!.addEventListener(listener) : undefined,
  });
}

/**
 * Empty iOS's shared HTTP response cache (NSURLCache), which React Native's networking
 * writes to. True when it was cleared; false when the native module is not in this build.
 */
export async function clearHttpCache(): Promise<boolean> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const core = require('expo-modules-core') as {
      requireOptionalNativeModule?: (name: string) => { clear(): Promise<boolean> } | null;
    };
    const native = core.requireOptionalNativeModule?.('MobileCoreHttpCache');
    if (native) {
      return await native.clear();
    }
  } catch {
    // not in this build
  }
  return false;
}

/** Test seam: forget the picked backend. */
export function resetRuntimeForTests(): void {
  backend = null;
}
