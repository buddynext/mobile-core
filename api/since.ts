/**
 * `since` (K8-4): ask only for what changed since the last visit, then merge it into the
 * list already on screen. Pure.
 */

/** `{ since: <UTC ISO> }` for a request, or `{}` when there is no last visit. */
export function sinceParam(lastSeen: string | number | Date | null | undefined): { since?: string } {
  if (lastSeen === null || lastSeen === undefined || lastSeen === '') {
    return {};
  }
  const ms = lastSeen instanceof Date ? lastSeen.getTime() : typeof lastSeen === 'number' ? lastSeen : Date.parse(lastSeen);
  return Number.isNaN(ms) ? {} : { since: new Date(ms).toISOString() };
}

/**
 * Merge a `since` delta into a list. Items new to the list go first, in the delta's order
 * (a newest-first feed stays newest first); items already there are replaced in place with
 * the fresh copy; duplicates inside the delta count once.
 */
export function mergeSince<T>(old: readonly T[], delta: readonly T[], key: (item: T) => string | number): T[] {
  const fresh = new Map<string | number, T>();
  for (const item of delta) {
    if (!fresh.has(key(item))) {
      fresh.set(key(item), item);
    }
  }
  const oldKeys = new Set(old.map(key));
  const added = [...fresh.values()].filter((item) => !oldKeys.has(key(item)));
  return [...added, ...old.map((item) => fresh.get(key(item)) ?? item)];
}
