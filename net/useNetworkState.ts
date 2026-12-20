/** `useNetworkState()` (1.8.1): `{ online, wifi, cellularGeneration }` from expo-network, live. */

import { useSyncExternalStore } from 'react';

import { getNetworkState, subscribeNetworkState, type NetworkState } from './networkState';

export function useNetworkState(): NetworkState {
  return useSyncExternalStore(subscribeNetworkState, getNetworkState, getNetworkState);
}
