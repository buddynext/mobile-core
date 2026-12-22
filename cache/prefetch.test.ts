import { idlePrefetch, mayPrefetch, prefetchNextPage } from './prefetch';

const wifi = { isConnected: true, type: 'wifi' };
const cellular = { isConnected: true, type: 'cellular', details: { cellularGeneration: '4g' } };
const offline = { isConnected: false, type: 'none' };

describe('prefetch', () => {
  it('Wi-Fi only skips cellular; cellular allowed otherwise; offline never', () => {
    expect(mayPrefetch({ connection: wifi, wifiOnly: true })).toBe(true);
    expect(mayPrefetch({ connection: cellular, wifiOnly: true })).toBe(false);
    expect(mayPrefetch({ connection: cellular })).toBe(true);
    expect(mayPrefetch({ connection: offline })).toBe(false);
  });

  it('accepts the kit NetworkState from useNetworkState (1.8.4)', () => {
    const net = (o: object) => ({ status: 'online' as const, known: true, online: true, wifi: false, cellularGeneration: null, ...o });
    expect(mayPrefetch({ connection: net({ wifi: true }), wifiOnly: true })).toBe(true);
    expect(mayPrefetch({ connection: net({}), wifiOnly: true })).toBe(false);
    expect(mayPrefetch({ connection: net({}) })).toBe(true);
    expect(mayPrefetch({ connection: net({ cellularGeneration: '3g' }) })).toBe(false);
    expect(mayPrefetch({ connection: net({ online: false }) })).toBe(false);
    expect(mayPrefetch({ connection: { status: 'unknown', known: false, online: true, wifi: false, cellularGeneration: null }, wifiOnly: true })).toBe(true);
  });

  it('prefetchNextPage fetches only when there is a next page and none is loading', () => {
    const fetchNextPage = jest.fn(async () => undefined);
    expect(prefetchNextPage({ hasNextPage: true, fetchNextPage }, { connection: wifi })).toBe(true);
    expect(prefetchNextPage({ hasNextPage: false, fetchNextPage }, { connection: wifi })).toBe(false);
    expect(prefetchNextPage({ hasNextPage: true, isFetchingNextPage: true, fetchNextPage }, { connection: wifi })).toBe(false);
    expect(prefetchNextPage({ hasNextPage: true, isFetching: true, fetchNextPage }, { connection: wifi })).toBe(false);
    expect(prefetchNextPage({ hasNextPage: true, fetchNextPage }, { connection: offline })).toBe(false);
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });

  it('idlePrefetch runs the queries in turn on the idle schedule, and skips offline', async () => {
    const seen: unknown[] = [];
    const client = { prefetchQuery: async (q: { queryKey: readonly unknown[] }) => void seen.push(q.queryKey) };
    const queries = [1, 2].map((id) => ({ queryKey: ['bn', 'space', id], queryFn: async () => id }));
    let work: () => void = () => undefined;

    expect(idlePrefetch(client, queries, { connection: offline, schedule: (w) => (work = w) })).toBe(0);
    expect(idlePrefetch(client, queries, { connection: wifi, schedule: (w) => (work = w) })).toBe(2);
    expect(seen).toEqual([]);
    work();
    await new Promise((r) => setImmediate(r));
    expect(seen).toEqual([['bn', 'space', 1], ['bn', 'space', 2]]);
  });
});
