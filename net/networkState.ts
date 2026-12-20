/**
 * The device's network state: online, on Wi-Fi, and the cellular generation (from
 * `expo-cellular` when the app has it). The source is whichever optional peer is installed,
 * loaded at runtime, in this order: `@react-native-community/netinfo`, then `expo-network`
 * (1.11.6). With neither the status is 'unknown' and callers keep their own signal. Adding either module to an app needs a new development or
 * store build; Expo Go already includes both.
 */

export type CellularGeneration = '2g' | '3g' | '4g' | '5g' | null;

export type NetworkStatus = 'online' | 'offline' | 'unknown';

export interface NetworkState {
  /** 'unknown' until a reading arrives, and for good when no source is installed. */
  status: NetworkStatus;
  /** False while `status` is 'unknown'. */
  known: boolean;
  online: boolean;
  wifi: boolean;
  /** Only while on cellular and only when `expo-cellular` is installed; otherwise null. */
  cellularGeneration: CellularGeneration;
}

export const UNKNOWN_NETWORK: NetworkState = { status: 'unknown', known: false, online: true, wifi: false, cellularGeneration: null };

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
    status: online ? 'online' : 'offline',
    known: true,
    online,
    wifi: type === 'WIFI' || type === 'ETHERNET',
    cellularGeneration: cellular && generation != null ? GENERATIONS[generation] ?? null : null,
  };
}

/** The fields `@react-native-community/netinfo` reports. */
export interface NetInfoReading extends ExpoNetworkReading {
  details?: { cellularGeneration?: string | null } | null;
}

/** Turn a NetInfo reading into the kit's state. */
export function netInfoToNetworkState(reading: NetInfoReading): NetworkState {
  const base = toNetworkState(reading);
  const generation = reading.details?.cellularGeneration;
  return { ...base, cellularGeneration: base.cellularGeneration ?? (['2g', '3g', '4g', '5g'].includes(generation ?? '') ? (generation as CellularGeneration) : null) };
}

/** True only when the device is definitely offline; 'unknown' is never offline. */
export function isNetworkOffline(state: NetworkState): boolean {
  return state.status === 'offline';
}

export type NetworkSource = 'netinfo' | 'expo-network' | null;

/** The source to use, in order: netinfo, then expo-network; null when neither is installed. */
export function pickNetworkSource(has: { netinfo: boolean; expoNetwork: boolean }): NetworkSource {
  return has.netinfo ? 'netinfo' : has.expoNetwork ? 'expo-network' : null;
}

interface NetInfoModule {
  addEventListener(listener: (reading: NetInfoReading) => void): () => void;
}

interface ExpoNetworkModule {
  getNetworkStateAsync(): Promise<ExpoNetworkReading>;
  addNetworkStateListener?(listener: (reading: ExpoNetworkReading) => void): { remove(): void };
}

interface ExpoCellularModule {
  getCellularGenerationAsync(): Promise<number>;
}

// Metro treats a require as optional only when it sits directly in a try block (not behind an
// `if`), so each optional peer gets its own try. tooling/optionalRequires.test.ts enforces it.
function load<T>(name: 'netinfo' | 'expo-network' | 'expo-cellular'): T | null {
  if (name === 'netinfo') {
    try {
      const mod = require('@react-native-community/netinfo');
      return (mod.default ?? mod) as T;
    } catch {
      return null;
    }
  }
  if (name === 'expo-network') {
    try {
      return require('expo-network') as T;
    } catch {
      return null;
    }
  }
  try {
    return require('expo-cellular') as T;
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
  commit(next);
}

function commit(next: NetworkState): void {
  if (next.status === current.status && next.wifi === current.wifi && next.cellularGeneration === current.cellularGeneration) {
    return;
  }
  current = next;
  listeners.forEach((listener) => listener(current));
}

function start(): void {
  const netinfo = load<NetInfoModule>('netinfo');
  const network = load<ExpoNetworkModule>('expo-network');
  const source = pickNetworkSource({ netinfo: !!netinfo, expoNetwork: !!network });
  if (source === 'netinfo') {
    // NetInfo emits the current state on subscribe.
    const stop = netinfo!.addEventListener((reading) => commit(netInfoToNetworkState(reading)));
    stopNative = () => stop();
  } else if (source === 'expo-network') {
    void read(network!).catch(() => undefined);
    const subscription = network!.addNetworkStateListener?.((reading) => void read(network!, reading).catch(() => undefined));
    stopNative = () => subscription?.remove();
  }
}

/** The latest reading (UNKNOWN_NETWORK before the first one or with no source installed). */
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
