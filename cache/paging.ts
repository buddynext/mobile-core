/**
 * Paged lists: ask for the next page at the right moment, and show the pages as one list.
 * Pure, over the smallest React Query shapes. The hook is `useNextPage` in `/ui`.
 */

import type { InfiniteLike } from './prefetch';

/**
 * Asking for a page while the list refreshes cancels the refresh and leaves the old rows, and a
 * list says only once that its end is near. So the wish is kept until the refresh is done.
 */
export function createNextPageAsker(): { ask(query: InfiniteLike): void; settled(query: InfiniteLike): void } {
  let wanted = false;
  const fetchNext = (query: InfiniteLike) => {
    if (query.hasNextPage) {
      void query.fetchNextPage().catch(() => undefined);
    }
  };
  return {
    ask(query) {
      if (query.isFetching) {
        wanted = !query.isFetchingNextPage;
      } else {
        fetchNext(query);
      }
    },
    settled(query) {
      if (query.isFetching || !wanted) {
        return;
      }
      wanted = false;
      fetchNext(query);
    },
  };
}

/** A new row on the site moves the last rows of a page to the next one: a row that came twice shows once. */
export function uniqueRows<T extends { id: number | string }>(pages: readonly (readonly T[])[] | undefined): T[] {
  const seen = new Set<number | string>();
  return (pages ?? []).flat().filter(({ id }) => !seen.has(id) && seen.add(id));
}
