/**
 * `@buddynext/mobile-core/offline` (1.8.0): local-first data. The pieces that need React,
 * a native module or the TanStack persister packages live here, off the node barrel.
 * The pure decisions they use (`planEviction`, `createOutbox`, `isGoodConnection`, ...) are
 * on the barrel and tested there.
 *
 * MMKV needs a development build; Expo Go falls back to AsyncStorage on its own.
 */

export { excludeQueryRoots, startSitePersistence } from '../cache/sitePersister';
export type { SitePersistenceOptions } from '../cache/sitePersister';
export { clearHttpCache, openAppStorage, openSiteStorage, pickStorageBackend, startConnectivity } from './runtime';
export { useConnectivity, useOutbox } from './hooks';
export { useNetworkState } from '../net/useNetworkState';
