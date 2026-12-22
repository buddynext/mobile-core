/** `onEndReached` for every paged list: `<FlatList onEndReached={useNextPage(query)} />`. */

import { useEffect, useState } from 'react';

import { createNextPageAsker } from '../cache/paging';
import type { InfiniteLike } from '../cache/prefetch';

export function useNextPage(query: InfiniteLike): () => void {
  const [asker] = useState(createNextPageAsker);
  useEffect(() => asker.settled(query));
  return () => asker.ask(query);
}
