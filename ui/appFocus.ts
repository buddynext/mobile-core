/**
 * Foreground refetch without polling (1.8.0). Node-safe: AppState and the focus manager are
 * passed in, so the rules are tested without a device.
 *
 *   - `bindAppStateToFocus(focusManager, AppState)`: TanStack's focusManager follows the app
 *     coming to the foreground, so `refetchOnWindowFocus` queries (badges, counts) refresh on
 *     return. Call once at boot; returns the unsubscribe.
 *   - `createResumeRefetcher`: a screen refetches on a real resume (background -> active)
 *     only while it is focused. `useRefreshControl` uses it.
 */

import { isResumeTransition, type AppStateValue } from '../gate/resume';

export interface AppStateLike {
  currentState: string | null | undefined;
  addEventListener(type: 'change', listener: (state: string) => void): { remove(): void };
}

export interface FocusManagerLike {
  setEventListener(setup: (handleFocus: (focused?: boolean) => void) => (() => void) | void): void;
}

export function bindAppStateToFocus(focusManager: FocusManagerLike, appState: AppStateLike): void {
  focusManager.setEventListener((handleFocus) => {
    const subscription = appState.addEventListener('change', (state) => handleFocus(state === 'active'));
    return () => subscription.remove();
  });
}

/** Feed it every AppState change; it calls `refetch` on a resume while `isFocused()`. */
export function createResumeRefetcher({
  isFocused,
  refetch,
  initial = 'active',
}: {
  isFocused: () => boolean;
  refetch: () => unknown;
  initial?: string | null;
}): (next: string) => void {
  let prev = (initial ?? 'active') as AppStateValue;
  return (next) => {
    const resumed = isResumeTransition(prev, next as AppStateValue);
    prev = next as AppStateValue;
    if (resumed && isFocused()) {
      void Promise.resolve(refetch()).catch(() => undefined);
    }
  };
}
