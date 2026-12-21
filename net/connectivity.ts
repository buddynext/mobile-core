/**
 * The connectivity signal (K8-2), node-safe. One store the outbox, prefetch and the
 * Offline bar read, fed by either:
 *   - a native source (NetInfo, wired by `@buddynext/mobile-core/offline` when the app has
 *     a development build with `@react-native-community/netinfo`), or
 *   - request outcomes: a request that got no response marks the app offline (a timeout
 *     does not: the request reached a slow site, so it says nothing either way), and a
 *     `probe` is retried on a timer until the site answers again. This is the path in Expo
 *     Go and in any app without NetInfo, so the outbox still learns when it is back online.
 * `setOnline` is where TanStack's `onlineManager.setOnline` goes, so queries pause offline
 * and resume once.
 */

import type { AxiosError, AxiosInstance } from 'axios';

import { isOnline, UNKNOWN_CONNECTION, type ConnectionState } from './quality';

export interface ConnectivityOptions {
  /** Native source: calls back with each state, returns an unsubscribe. */
  subscribeNative?: (listener: (state: ConnectionState) => void) => () => void;
  /** Resolves true when the site answers. Run while offline, every `probeIntervalMs`. */
  probe?: () => Promise<boolean>;
  probeIntervalMs?: number;
  /** Told every change of online/offline, e.g. `onlineManager.setOnline`. */
  setOnline?: (online: boolean) => void;
}

export interface Connectivity {
  getState(): ConnectionState;
  isOnline(): boolean;
  subscribe(listener: (state: ConnectionState) => void): () => void;
  /** A request got no response at all (not a 4xx/5xx): treat as offline and start probing. */
  reportFailure(): void;
  /** A request got any response: the network is back. */
  reportSuccess(): void;
  stop(): void;
}

const OFFLINE: ConnectionState = { isConnected: false, isInternetReachable: false, type: 'none' };
const ONLINE_UNKNOWN: ConnectionState = { isConnected: true, isInternetReachable: true, type: 'unknown' };

export function createConnectivity({
  subscribeNative,
  probe,
  probeIntervalMs = 5_000,
  setOnline,
}: ConnectivityOptions = {}): Connectivity {
  let state: ConnectionState = UNKNOWN_CONNECTION;
  let online = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<(state: ConnectionState) => void>();

  const set = (next: ConnectionState) => {
    state = next;
    const nextOnline = isOnline(next);
    if (nextOnline !== online) {
      online = nextOnline;
      setOnline?.(online);
    }
    if (online) {
      stopProbe();
    }
    listeners.forEach((listener) => listener(state));
  };

  const stopProbe = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const scheduleProbe = () => {
    if (!probe || timer) {
      return;
    }
    timer = setTimeout(async () => {
      timer = null;
      const ok = await probe().catch(() => false);
      if (ok) {
        set(subscribeNative && state.type !== 'none' ? state : ONLINE_UNKNOWN);
      } else if (!online) {
        scheduleProbe();
      }
    }, probeIntervalMs);
  };

  const unsubscribeNative = subscribeNative?.((next) => set(next));

  return {
    getState: () => state,
    isOnline: () => online,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reportFailure: () => {
      if (online) {
        set(OFFLINE);
      }
      scheduleProbe();
    },
    reportSuccess: () => {
      if (!online) {
        set(ONLINE_UNKNOWN);
      }
    },
    stop: () => {
      stopProbe();
      unsubscribeNative?.();
      listeners.clear();
    },
  };
}

/** True for an axios error that never got a response (offline, DNS, refused, timeout). */
export function isNetworkError(error: unknown): boolean {
  const e = error as Partial<AxiosError> | null;
  return !!e && typeof e === 'object' && e.isAxiosError === true && !e.response && e.code !== 'ERR_CANCELED';
}

/** True for a request that timed out (axios ECONNABORTED / ETIMEDOUT): a slow site, not a dead network. */
export function isTimeoutError(error: unknown): boolean {
  const code = (error as Partial<AxiosError> | null)?.code;
  return isNetworkError(error) && (code === 'ECONNABORTED' || code === 'ETIMEDOUT');
}

/**
 * Feed one axios instance's outcomes into the signal. Returns an eject function. A timeout
 * changes nothing: the site is slow, the device is online, and calling that "offline" would
 * pause every query and show the Offline bar until a probe answers.
 */
export function trackConnectivity(client: AxiosInstance, connectivity: Connectivity): () => void {
  const id = client.interceptors.response.use(
    (response) => {
      connectivity.reportSuccess();
      return response;
    },
    (error: unknown) => {
      if (isTimeoutError(error)) {
        // A slow site: neither proof of offline nor of a working network.
      } else if (isNetworkError(error)) {
        connectivity.reportFailure();
      } else if ((error as AxiosError)?.response) {
        connectivity.reportSuccess();
      }
      return Promise.reject(error);
    }
  );
  return () => client.interceptors.response.eject(id);
}
