/**
 * Connection quality (K8-2). Pure reads of a NetInfo-shaped state, so prefetch and the
 * outbox can decide without importing a native module.
 */

export interface ConnectionState {
  /** false = no network at all; null = not known yet. */
  isConnected: boolean | null;
  /** false = a network, but the internet is not reachable through it. */
  isInternetReachable?: boolean | null;
  /** 'wifi', 'cellular', 'ethernet', 'none', 'unknown', ... */
  type: string;
  details?: { cellularGeneration?: string | null; isConnectionExpensive?: boolean } | null;
}

export const UNKNOWN_CONNECTION: ConnectionState = { isConnected: null, isInternetReachable: null, type: 'unknown' };

/** Online unless something says otherwise: unknown counts as online, so nothing waits forever. */
export function isOnline(state: ConnectionState): boolean {
  return state.isConnected !== false && state.isInternetReachable !== false && state.type !== 'none';
}

/** Good enough for background prefetch: online and not on 2G or 3G. */
export function isGoodConnection(state: ConnectionState): boolean {
  if (!isOnline(state)) {
    return false;
  }
  if (state.type === 'cellular') {
    const generation = state.details?.cellularGeneration;
    return generation !== '2g' && generation !== '3g';
  }
  return true;
}

/** Billed per byte: the OS says so, or it is a cellular link. */
export function isMetered(state: ConnectionState): boolean {
  return state.details?.isConnectionExpensive ?? state.type === 'cellular';
}
