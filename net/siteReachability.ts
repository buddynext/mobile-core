/**
 * Whether the site the app last talked to answered. The device can be online while the site is
 * down (timeout, 5xx); the app reports each gate/config answer here and OfflineBar shows a
 * "site unreachable" bar over saved content. Apps report only the active site, so the latest
 * report is the one that counts; switching sites reports the new one.
 */
import { useSyncExternalStore } from 'react';

let current: { siteUrl: string; reachable: boolean } | null = null;
const listeners = new Set<() => void>();

export function setSiteReachable(siteUrl: string, reachable: boolean): void {
  if (current && current.siteUrl === siteUrl && current.reachable === reachable) {
    return;
  }
  current = { siteUrl, reachable };
  listeners.forEach((listener) => listener());
}

/** False only when the active site was reported unreachable; true before any report. */
export function isSiteReachable(): boolean {
  return current?.reachable !== false;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSiteReachable(): boolean {
  return useSyncExternalStore(subscribe, isSiteReachable, isSiteReachable);
}
