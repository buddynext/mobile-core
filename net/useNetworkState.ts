/** `useNetworkState()` (1.8.1): `{ status, online, wifi, cellularGeneration }`, live, from netinfo or expo-network. */

import { useSyncExternalStore } from 'react';

import { getNetworkState, subscribeNetworkState, type NetworkState } from './networkState';

export function useNetworkState(): NetworkState {
  return useSyncExternalStore(subscribeNetworkState, getNetworkState, getNetworkState);
}
