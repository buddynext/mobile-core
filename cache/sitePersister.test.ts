import { QueryClient } from '@tanstack/react-query';

import { createMemoryStorage } from '../storage/keyValueStorage';
import { persistKey } from './persist';
import { persistQueryClientRestore } from '@tanstack/react-query-persist-client';
import { DEFAULT_PERSIST_MAX_AGE_MS, startSitePersistence } from './sitePersister';

jest.mock('@tanstack/react-query-persist-client', () => {
  const actual = jest.requireActual('@tanstack/react-query-persist-client');
  return { ...actual, persistQueryClientRestore: jest.fn(actual.persistQueryClientRestore) };
});
const restore = persistQueryClientRestore as jest.Mock;

const SITE = 'https://site.example';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('startSitePersistence', () => {
  it('writes this member only, skips viewer-state, restores, and stops writing on stop()', async () => {
    const storage = createMemoryStorage();
    const client = new QueryClient();
    const stop = await startSitePersistence({ queryClient: client, storage, siteUrl: SITE, memberId: 'ann', buster: 'v1', throttleTime: 1 });
    await client.fetchQuery({ queryKey: ['bn', 'feed'], queryFn: async () => 'ann-feed' });
    await client.fetchQuery({ queryKey: ['bn', 'viewer-state', 1], queryFn: async () => 'liked' });
    await wait(20);

    const raw = storage.snapshot()[persistKey(SITE, 'ann')]!;
    expect(raw).toContain('ann-feed');
    expect(raw).not.toContain('liked');
    expect(storage.snapshot()[persistKey(SITE, 'bob')]).toBeUndefined();

    stop();
    await client.fetchQuery({ queryKey: ['bn', 'late'], queryFn: async () => 'after-stop' });
    await wait(20);
    expect(storage.snapshot()[persistKey(SITE, 'ann')]).not.toContain('after-stop');

    const next = new QueryClient();
    const stop2 = await startSitePersistence({ queryClient: next, storage, siteUrl: SITE, memberId: 'ann', buster: 'v1' });
    expect(next.getQueryData(['bn', 'feed'])).toBe('ann-feed');
    stop2();

    const busted = new QueryClient();
    (await startSitePersistence({ queryClient: busted, storage, siteUrl: SITE, memberId: 'ann', buster: 'v2' }))();
    expect(busted.getQueryData(['bn', 'feed'])).toBeUndefined();
  });

  it('keeps the disk copy under its cap', async () => {
    const storage = createMemoryStorage();
    const client = new QueryClient();
    const stop = await startSitePersistence({
      queryClient: client,
      storage,
      siteUrl: SITE,
      memberId: 'ann',
      buster: 'v1',
      capBytes: 20_000,
      throttleTime: 1,
    });
    for (let i = 0; i < 2000; i++) {
      client.setQueryData(['bn', 'row', i], { id: i, body: 'x'.repeat(50) });
    }
    await wait(30);
    stop();
    expect(storage.snapshot()[persistKey(SITE, 'ann')]!.length).toBeLessThan(25_000);
  }, 30_000); // 2000 writes: slow on shared CI runners, past jest's 5s default

  it('passes maxAge (7 days by default, overridable) to TanStack and keeps gcTime >= maxAge', async () => {
    restore.mockClear();
    const base = { storage: createMemoryStorage(), siteUrl: SITE, memberId: 'ann', buster: 'v1' };

    const a = new QueryClient();
    (await startSitePersistence({ ...base, queryClient: a }))();
    expect(restore.mock.calls[0]![0].maxAge).toBe(DEFAULT_PERSIST_MAX_AGE_MS);
    expect(DEFAULT_PERSIST_MAX_AGE_MS).toBe(7 * 24 * 3600 * 1000);
    expect(a.getDefaultOptions().queries?.gcTime).toBe(DEFAULT_PERSIST_MAX_AGE_MS);

    const b = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
    (await startSitePersistence({ ...base, queryClient: b, maxAge: 1000 }))();
    expect(restore.mock.calls[1]![0].maxAge).toBe(1000);
    expect(b.getDefaultOptions().queries).toMatchObject({ gcTime: Infinity, retry: false });
  });
});
