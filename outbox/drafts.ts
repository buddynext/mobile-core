/**
 * Drafts (K8-3): what a member was typing, kept per site, member and target (a composer, a
 * DM thread, a comment box), so it survives a kill or restart. Stored in the site storage,
 * so sign-out of the site removes them with everything else.
 */

import { scopedKey } from '../api/siteKey';
import type { KeyValueStorage } from '../storage/keyValueStorage';

/** The storage key for one draft. `target` is the app's own name, e.g. `compose` or `dm:42`. */
export function draftKey(siteUrl: string, memberId: string | number | undefined, target: string): string {
  return `${scopedKey('bn-draft', siteUrl, memberId)}:${target}`;
}

export interface Drafts<T = unknown> {
  get(target: string): Promise<T | null>;
  /** Save; an empty string or null removes the draft. */
  set(target: string, value: T | null): Promise<void>;
  remove(target: string): Promise<void>;
}

export function createDrafts<T = unknown>(
  storage: KeyValueStorage,
  siteUrl: string,
  memberId?: string | number
): Drafts<T> {
  const keyOf = (target: string) => draftKey(siteUrl, memberId, target);
  return {
    async get(target) {
      try {
        const raw = await storage.getItem(keyOf(target));
        return raw ? (JSON.parse(raw) as { value: T }).value : null;
      } catch {
        return null; // A corrupt draft must never block composing.
      }
    },
    async set(target, value) {
      if (value === null || value === '') {
        await storage.removeItem(keyOf(target));
        return;
      }
      await storage.setItem(keyOf(target), JSON.stringify({ value, savedAt: Date.now() }));
    },
    remove: (target) => storage.removeItem(keyOf(target)),
  };
}
