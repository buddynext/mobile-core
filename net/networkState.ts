/**
 * The device's network state from `expo-network` (1.8.1): online, on Wi-Fi, and the
 * cellular generation (from `expo-cellular` when the app has it). Both modules are optional
 * peers loaded at runtime; without `expo-network` the state is UNKNOWN (`known: false`) and
 * callers keep their own signal. Adding either module to an app needs a new development or
 * store build; Expo Go already includes both.
 */

export type CellularGeneration = '2g' | '3g' | '4g' | '5g' | null;

export interface NetworkState {
  /** False until a reading came from `expo-network`. */
  known: boolean;
  online: boolean;
  wifi: boolean;
  /** Only while on cellular and only when `expo-cellular` is installed; otherwise null. */
  cellularGeneration: CellularGeneration;
}

export const UNKNOWN_NETWORK: NetworkState = { known: false, online: true, wifi: false, cellularGeneration: null };

/** The fields `expo-network` reports (NetworkState in expo-network 7). */
export interface ExpoNetworkReading {
  type?: string | null;
  isConnected?: boolean | null;
  isInternetReachable?: boolean | null;
}

// expo-cellular's CellularGeneration enum: 0 unknown, 1 2G, 2 3G, 3 4G, 4 5G.
const GENERATIONS: Record<number, CellularGeneration> = { 1: '2g', 2: '3g', 3: '4g', 4: '5g' };

/** Turn an expo-network reading (and an expo-cellular generation) into the kit's state. */
export function toNetworkState(reading: ExpoNetworkReading, generation?: number | null): NetworkState {
  const type = String(reading.type ?? '').toUpperCase();
  // isInternetReachable is null while unknown: trust isConnected then.
  const online = reading.isConnected !== false && reading.isInternetReachable !== false;
  const cellular = type === 'CELLULAR';
  return {
    known: true,
    online,
    wifi: type === 'WIFI' || type === 'ETHERNET',
    cellularGeneration: cellular && generation != null ? GENERATIONS[generation] ?? null : null,
  };
}

interface ExpoNetworkModule {
  getNetworkStateAsync(): Promise<ExpoNetworkReading>;
  addNetworkStateListener?(listener: (reading: ExpoNetworkReading) => void): { remove(): void };
}

interface ExpoCellularModule {
  getCellularGenerationAsync(): Promise<number>;
}

function load<T>(name: 'expo-network' | 'expo-cellular'): T | null {
  try {
    // Optional peers: required lazily so an app without them still bundles and runs.
    return (name === 'expo-network' ? require('expo-network') : require('expo-cellular')) as T;
  } catch {
    return null;
  }
}

let current: NetworkState = UNKNOWN_NETWORK;
const listeners = new Set<(state: NetworkState) => void>();
let stopNative: (() => void) | null = null;

async function read(network: ExpoNetworkModule, reading?: ExpoNetworkReading): Promise<void> {
  const raw = reading ?? (await network.getNetworkStateAsync());
  let generation: number | null = null;
  if (String(raw.type ?? '').toUpperCase() === 'CELLULAR') {
    generation = (await load<ExpoCellularModule>('expo-cellular')?.getCellularGenerationAsync().catch(() => null)) ?? null;
  }
  const next = toNetworkState(raw, generation);
  if (next.online === current.online && next.wifi === current.wifi && next.cellularGeneration === current.cellularGeneration && current.known) {
    return;
  }
  current = next;
  listeners.forEach((listener) => listener(current));
}

function start(): void {
  const network = load<ExpoNetworkModule>('expo-network');
  if (!network) {
    return;
  }
  void read(network).catch(() => undefined);
  const subscription = network.addNetworkStateListener?.((reading) => void read(network, reading).catch(() => undefined));
  stopNative = () => subscription?.remove();
}

/** The latest reading (UNKNOWN_NETWORK before the first one or without expo-network). */
export function getNetworkState(): NetworkState {
  return current;
}

/** Listen for changes; the native listener runs only while someone listens. */
export function subscribeNetworkState(listener: (state: NetworkState) => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    start();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stopNative?.();
      stopNative = null;
    }
  };
}

/** Test seam: forget the reading and listeners. */
export function resetNetworkStateForTests(): void {
  stopNative?.();
  stopNative = null;
  listeners.clear();
  current = UNKNOWN_NETWORK;
}
