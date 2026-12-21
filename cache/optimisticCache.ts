/**
 * Patch an entity everywhere it is cached.
 *
 * The bug this cures is not about any one feature. An action changes one entity, the
 * change lands only in the screen that fired it, and every other cached screen showing
 * that same entity keeps a stale copy — so the same post disagrees with itself
 * depending on how you navigated to it. Mediaverse's `patchEntityEverywhere` is the
 * shipped cure and the right idea.
 *
 * It is also, as shipped, load-bearing AND wrong in three ways. This is a rewrite, not
 * a port. What it keeps: walk every cached shape, return new references so React Query
 * re-renders, never mutate, hand back a rollback.
 *
 * WHAT CHANGED, AND WHY EACH ONE IS A REAL BUG:
 *
 * 1. KEY ON (type, id), NOT id.
 *    `isEntity` matched `record.id === id`. Post 5, user 5, comment 5, space 5 and
 *    media 5 are all "5". Mediaverse survived on two entity types and additive fields;
 *    BuddyNext has ten across seven plugins. Following user 5 would stamp
 *    `is_following: true` onto post 5 and space 5. Any counter mutation (`count + 1`)
 *    does not just look wrong, it corrupts the number.
 *
 * 2. SCOPE THE WALK.
 *    `qc.setQueriesData({})` is O(everything cached) per tap, and the shipped rollback
 *    snapshot called `getQueriesData({})` — so every reaction walked every page of every
 *    cached list TWICE. At a 2000-item feed that is the whole cache, on every tap.
 *
 * 3. SNAPSHOT ONLY WHAT YOU TOUCH.
 *    Not in the doc; found reading the source. The shipped rollback snapshots EVERY
 *    query and restores EVERY query. So it reverts data that arrived after onMutate and
 *    had nothing to do with the mutation, and two overlapping optimistic updates clobber
 *    each other — the second's rollback restores a snapshot taken before the first even
 *    ran. Here the snapshot covers only the queries actually patched.
 */

import type { QueryClient, QueryFilters, QueryKey } from '@tanstack/react-query';

import { isRef, scopeFor, type EntityRef } from './entities';

/**
 * Apply `fn` to every record matching `ref` inside ONE cached value, whatever its shape:
 * a bare entity, an array, or an infinite query's `{ pages: [{ items }] }` or `{ pages: [{ data, meta }] }`,
 * or a plain `{ data: [...] }` / `{ items: [...] }` envelope.
 *
 * Returns a new reference only when something actually changed. That is not a
 * micro-optimisation — React Query re-renders on identity change, so returning a fresh
 * object for an untouched cache re-renders a screen that did not change, and at feed
 * scale that is most of them.
 *
 * Exported for its own tests: this is where the shape handling lives, and it is pure.
 */
export function patchInData<T>(data: unknown, ref: EntityRef, fn: (entity: T) => T): unknown {
  // The entity itself — a detail screen's cache.
  if (data && isRef(data, ref)) {
    return fn(data as T);
  }
  return mapLists(data, (list) => {
    let changed = false;
    const next = list.map((element) => {
      if (!isRef(element, ref)) {
        return element;
      }
      changed = true;
      return fn(element as T);
    });
    return changed ? next : list;
  });
}

/**
 * Drop every row `match` accepts from ONE cached value's lists (same shapes as patchInData).
 * A bare entity (a detail cache) is left alone: the detail screen decides what a deleted
 * object looks like. Same reference when nothing was removed. Pure; exported for tests.
 */
export function removeInData<T>(data: unknown, match: (entity: T) => boolean): unknown {
  return mapLists(data, (list) => {
    const next = list.filter((element) => !match(element as T));
    return next.length === list.length ? list : next;
  });
}

/**
 * Run `listFn` on every row list inside one cached value: the value itself when it is an
 * array, each page's `items` / `data`, or a plain envelope's. `listFn` returns the same
 * array when it changed nothing, and so does this.
 */
function mapLists(data: unknown, listFn: (list: unknown[]) => unknown[]): unknown {
  if (!data || typeof data !== 'object') {
    return data;
  }
  if (Array.isArray(data)) {
    return listFn(data);
  }
  const paged = data as { pages?: unknown[] };
  if (Array.isArray(paged.pages)) {
    let anyChanged = false;
    const pages = paged.pages.map((page) => {
      const next = mapEnvelopeLists(page, listFn);
      anyChanged ||= next !== page;
      return next;
    });
    return anyChanged ? { ...paged, pages } : data;
  }
  // A plain, non-paged envelope: `{ data: [...] }` or `{ items: [...] }`.
  return mapEnvelopeLists(data, listFn);
}

/** The array keys a list envelope (a page, or a plain response) may carry its rows under. */
const LIST_KEYS = ['items', 'data'] as const;

/** Run `listFn` on the rows under `items` / `data` of one envelope; same reference when none changed. */
function mapEnvelopeLists(envelope: unknown, listFn: (list: unknown[]) => unknown[]): unknown {
  if (!envelope || typeof envelope !== 'object') {
    return envelope;
  }
  const record = envelope as Record<string, unknown>;
  let patched: Record<string, unknown> | null = null;
  for (const key of LIST_KEYS) {
    const list = record[key];
    if (!Array.isArray(list)) {
      continue;
    }
    const next = listFn(list);
    if (next !== list) {
      patched = { ...(patched ?? record), [key]: next };
    }
  }
  return patched ?? envelope;
}

/**
 * Undo a patch. Restores only the queries that were touched.
 *
 * DO NOT CALL THIS ON A CONVERGENT ERROR. UX.md §9: a 404 on a delete or a 409 on a
 * report means the world already agrees with you — rolling back would put the deleted
 * post back on screen and tell the member their action failed when it succeeded. Roll
 * back on genuine failures only.
 */
export type Rollback = () => void;

/**
 * Patch `ref` across every cached query that could hold it, and return a rollback.
 *
 * Usage inside a mutation:
 *   onMutate: () => ({ rollback: patchEntityEverywhere(qc, { type: 'user', id }, (u) => ({ ...u, is_following: true })) })
 *   onError:  (err, _v, ctx) => { if (!isConvergent(err)) ctx?.rollback(); }
 */
export function patchEntityEverywhere<T>(
  qc: QueryClient,
  ref: EntityRef,
  fn: (entity: T) => T
): Rollback {
  const scope = scopeFor(ref.type);
  return applyEverywhere(qc, { predicate: (query) => scope(query.queryKey) }, (data) => patchInData<T>(data, ref, fn));
}

/**
 * Remove an entity from every cached list (plain arrays, `{ items }` / `{ data }` envelopes,
 * infinite `{ pages }`), and return a rollback. Use it when an object is deleted, blocked,
 * left or hidden, so no other cached screen keeps showing it.
 *
 *   onMutate: () => ({ rollback: removeFromCollectionsEverywhere(qc, (p) => isRef(p, { type: 'post', id })) })
 *
 * `filters` narrows the walk (e.g. `{ queryKey: ['feed'] }`); the default is every query.
 * A list's own `total` / `meta` counts are not touched: the next fetch corrects them.
 */
export function removeFromCollectionsEverywhere<T>(
  qc: QueryClient,
  predicate: (entity: T) => boolean,
  filters: QueryFilters = {}
): Rollback {
  return applyEverywhere(qc, filters, (data) => removeInData<T>(data, predicate));
}

/**
 * Write `transform(data)` into every query `filters` matches that it changes, and return a
 * rollback for exactly those. Snapshot BEFORE writing: `getQueriesData` returns the live
 * references and we replace rather than mutate them, so the old reference is a valid
 * snapshot. A query this call did not touch is never rewound — something else may own it by now.
 */
function applyEverywhere(qc: QueryClient, filters: QueryFilters, transform: (data: unknown) => unknown): Rollback {
  const restore: [QueryKey, unknown][] = [];
  for (const [key, data] of qc.getQueriesData({ ...filters })) {
    const next = transform(data);
    if (next !== data) {
      qc.setQueryData(key, next);
      restore.push([key, data]);
    }
  }
  return () => {
    for (const [key, data] of restore) {
      qc.setQueryData(key, data);
    }
  };
}
