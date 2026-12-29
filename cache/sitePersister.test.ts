import { QueryClient } from '@tanstack/react-query';

import { createMemoryStorage } from '../storage/keyValueStorage';
import { persistKey } from './persist';
import { persistQueryClientRestore } from '@tanstack/react-query-persist-client';
import { DEFAULT_PERSIST_MAX_AGE_MS, excludeQueryRoots, startSitePersistence } from './sitePersister';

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

  it.each([
    ['no answer', new Error('Network Error'), true],
    ['site down', { response: { status: 503 } }, true],
    ['access refused', { response: { status: 403 } }, false],
  ])('after a failed refresh (%s) the saved content is kept only while the site has not refused it', async (_name, error, kept) => {
    const storage = createMemoryStorage();
    const base = { storage, siteUrl: SITE, memberId: 'ann', buster: 'v1', throttleTime: 1 };
    const client = new QueryClient();
    const stop = await startSitePersistence({ ...base, queryClient: client });
    await client.fetchQuery({ queryKey: ['bn', 'feed'], queryFn: async () => 'ann-feed' });
    await client.fetchQuery({ queryKey: ['bn', 'feed'], queryFn: () => Promise.reject(error), retry: false }).catch(() => {});
    await client.fetchQuery({ queryKey: ['bn', 'never'], queryFn: () => Promise.reject(error), retry: false }).catch(() => {});
    await wait(20);
    stop();

    const next = new QueryClient();
    (await startSitePersistence({ ...base, queryClient: next }))();
    expect(next.getQueryData(['bn', 'feed'])).toBe(kept ? 'ann-feed' : undefined);
    expect(next.getQueryState(['bn', 'feed'])?.status).toBe(kept ? 'success' : undefined);
    expect(next.getQueryState(['bn', 'never'])).toBeUndefined();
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

  it('shouldPersistQuery can only tighten: false drops, viewer-state stays out, default unchanged', async () => {
    const storage = createMemoryStorage();
    const client = new QueryClient();
    const stop = await startSitePersistence({
      queryClient: client,
      storage,
      siteUrl: SITE,
      memberId: 'ann',
      buster: 'v1',
      throttleTime: 1,
      shouldPersistQuery: (key) => key[1] !== 'secret',
    });
    await client.fetchQuery({ queryKey: ['bn', 'feed'], queryFn: async () => 'public-row' });
    await client.fetchQuery({ queryKey: ['bn', 'secret'], queryFn: async () => 'private-row' });
    await client.fetchQuery({ queryKey: ['bn', 'viewer-state', 1], queryFn: async () => 'liked-row' });
    await wait(20);
    stop();
    const raw = storage.snapshot()[persistKey(SITE, 'ann')]!;
    expect(raw).toContain('public-row');
    expect(raw).not.toContain('private-row');
    expect(raw).not.toContain('liked-row'); // callback returned true, kit rule still refuses
  });
});

describe('startSitePersistence: site switching (1.10.8)', () => {
  const SITE_B = 'https://other.example';

  /** Seed `site`'s disk blob with one row, through a throwaway client. */
  async function seed(storage: ReturnType<typeof createMemoryStorage>, site: string, row: string) {
    const c = new QueryClient();
    const stop = await startSitePersistence({ queryClient: c, storage, siteUrl: site, memberId: 'ann', buster: 'v1', throttleTime: 1 });
    c.setQueryData(['bn', row], row);
    await wait(20);
    stop();
  }

  /** A storage whose reads of `slowKey` wait until `release()`. */
  function slowFor(inner: ReturnType<typeof createMemoryStorage>, slowKey: string) {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    return {
      storage: { ...inner, getItem: async (key: string) => (key === slowKey ? gate.then(() => inner.getItem(key)) : inner.getItem(key)) },
      release,
    };
  }

  it('a late restore for site A never lands in the client once site B started', async () => {
    const disk = createMemoryStorage();
    await seed(disk, SITE, 'a-row');
    await seed(disk, SITE_B, 'b-row');
    const { storage, release } = slowFor(disk, persistKey(SITE, 'ann'));

    const client = new QueryClient();
    const startA = startSitePersistence({ queryClient: client, storage, siteUrl: SITE, memberId: 'ann', buster: 'v1', throttleTime: 1 });
    const stopB = await startSitePersistence({ queryClient: client, storage, siteUrl: SITE_B, memberId: 'ann', buster: 'v1', throttleTime: 1 });
    release();
    const stopA = await startA;

    expect(client.getQueryData(['bn', 'b-row'])).toBe('b-row');
    expect(client.getQueryData(['bn', 'a-row'])).toBeUndefined();

    // A's stale start never subscribed: new rows go to B's blob only.
    const before = disk.snapshot()[persistKey(SITE, 'ann')];
    client.setQueryData(['bn', 'fresh'], 'fresh-row');
    await wait(20);
    expect(disk.snapshot()[persistKey(SITE, 'ann')]).toBe(before);
    expect(disk.snapshot()[persistKey(SITE_B, 'ann')]).toContain('fresh-row');

    stopA(); // no-op: must not stop B
    client.setQueryData(['bn', 'fresh2'], 'fresh2-row');
    await wait(20);
    expect(disk.snapshot()[persistKey(SITE_B, 'ann')]).toContain('fresh2-row');
    stopB();
  });

  it('starting B tears down a running A: A writes nothing more', async () => {
    const disk = createMemoryStorage();
    const client = new QueryClient();
    await startSitePersistence({ queryClient: client, storage: disk, siteUrl: SITE, memberId: 'ann', buster: 'v1', throttleTime: 1 });
    client.setQueryData(['bn', 'a-live'], 'a-live');
    await wait(20);
    expect(disk.snapshot()[persistKey(SITE, 'ann')]).toContain('a-live');

    const stopB = await startSitePersistence({ queryClient: client, storage: disk, siteUrl: SITE_B, memberId: 'ann', buster: 'v1', throttleTime: 1 });
    client.setQueryData(['bn', 'b-live'], 'b-live');
    await wait(20);
    expect(disk.snapshot()[persistKey(SITE, 'ann')]).not.toContain('b-live');
    expect(disk.snapshot()[persistKey(SITE_B, 'ann')]).toContain('b-live');

    stopB(); // sign-out after a switch: nothing writes any more
    client.setQueryData(['bn', 'after'], 'after-signout');
    await wait(20);
    expect(JSON.stringify(disk.snapshot())).not.toContain('after-signout');
  });

  it('never saves a waiting write, and drops writes an older copy kept, so the scope queue cannot stick', async () => {
    const storage = createMemoryStorage();
    const client = new QueryClient();
    const stop = await startSitePersistence({ queryClient: client, storage, siteUrl: SITE, memberId: 'ann', buster: 'v1', throttleTime: 1 });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const save = (v: string) =>
      client.getMutationCache().build(client, { mutationKey: ['save'], scope: { id: 'save' }, mutationFn: async () => { await gate; return v; } }).execute(v);
    const first = save('one');
    const second = save('two'); // waits behind `first` in the scope queue
    await client.fetchQuery({ queryKey: ['bn', 'feed'], queryFn: async () => 'feed' });
    await wait(20);
    const raw = storage.snapshot()[persistKey(SITE, 'ann')]!;
    expect(JSON.parse(raw).clientState.mutations).toEqual([]);
    release();
    await Promise.all([first, second]);
    stop();

    // A copy written by an older kit still holds a waiting write: restoring must not bring it back.
    const old = JSON.parse(raw);
    old.clientState.mutations = [{ mutationKey: ['save'], scope: { id: 'save' }, state: { context: undefined, data: undefined, error: null, failureCount: 0, failureReason: null, isPaused: true, status: 'pending', variables: 'stuck', submittedAt: 1 } }];
    await storage.setItem(persistKey(SITE, 'ann'), JSON.stringify(old));
    const next = new QueryClient();
    const stop2 = await startSitePersistence({ queryClient: next, storage, siteUrl: SITE, memberId: 'ann', buster: 'v1' });
    expect(next.getMutationCache().getAll()).toHaveLength(0);
    expect(next.getQueryData(['bn', 'feed'])).toBe('feed');
    const later = next.getMutationCache().build(next, { scope: { id: 'save' }, mutationFn: async () => 'works' });
    await expect(later.execute(undefined)).resolves.toBe('works');
    stop2();
  });
});

describe('excludeQueryRoots', () => {
  const keep = excludeQueryRoots(['attempt', ['core', 'notifications'], ['dm', 'thread']]);
  it('string = module at key[0]; array = prefix from the start', () => {
    expect(keep(['attempt'])).toBe(false);
    expect(keep(['attempt', 'x', 1])).toBe(false);
    expect(keep(['core', 'notifications', 1])).toBe(false);
    expect(keep(['dm', 'thread', 9])).toBe(false);
    expect(keep(['core', 'feed'])).toBe(true);
    expect(keep(['dm', 'inbox'])).toBe(true);
    expect(keep(['core'])).toBe(true); // shorter than the prefix
    expect(keep(['core', 'feed', 'notifications'])).toBe(true); // deeper segments never match
    expect(keep(['bn', 'attempt'])).toBe(true); // a string is key[0] only
    expect(excludeQueryRoots(['dm'])(['dm', 'thread'])).toBe(false);
    expect(excludeQueryRoots([[]])(['dm'])).toBe(true);
    expect(excludeQueryRoots([])(['dm'])).toBe(true);
  });
});
