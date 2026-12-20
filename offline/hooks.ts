/**
 * React hooks over the node-safe stores (1.8.0).
 */

import { useSyncExternalStore } from 'react';

import type { Connectivity } from '../net/connectivity';
import type { ConnectionState } from '../net/quality';
import type { Outbox, OutboxState } from '../outbox/outbox';

const EMPTY: OutboxState = { items: [] };

/** The outbox's items, re-rendering on every change. A null outbox (signed out) is empty. */
export function useOutbox(outbox: Outbox | null): OutboxState {
  return useSyncExternalStore(
    (onChange) => (outbox ? outbox.subscribe(onChange) : () => undefined),
    () => (outbox ? outbox.getState() : EMPTY)
  );
}

/** The connection state, re-rendering on every change. */
export function useConnectivity(connectivity: Connectivity): ConnectionState {
  return useSyncExternalStore(
    (onChange) => connectivity.subscribe(onChange),
    () => connectivity.getState()
  );
}
