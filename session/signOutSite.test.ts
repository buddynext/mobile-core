import { dehydrate, QueryClient, QueryObserver } from '@tanstack/react-query';

import { persistKey } from '../cache/persist';
import { createGatedStorage, createMemoryStorage } from '../storage/keyValueStorage';
import { registerSignOutCleanup } from './cleanup';
import { signOutSite, switchSite } from './signOutSite';
import { getAuthHeader, sessionStore } from './sessionStore';

const SITE = 'https://community.example';
const OTHER = 'https://other.example';

/** A persister the way the app wires one: subscribe to the cache, write through a gate. */
function startPersister(client: QueryClient, storage: ReturnType<typeof createMemoryStorage>, key: string) {
  const gated = createGatedStorage(storage);
  const write = () => gated.setItem(key, JSON.stringify(dehydrate(client)));
  const unsubscribe = client.getQueryCache().subscribe(() => void write());
  return {
    write,
    stop: () => {
      unsubscribe();
      gated.close();
    },
  };
}

async function signInAndCache(client: QueryClient, login: string, data: Record<string, string>) {
  sessionStore.getState().setSession(SITE, { userLogin: login, password: 'pw' });
  for (const [resource, value] of Object.entries(data)) {
    await client.fetchQuery({ queryKey: ['bn', resource], queryFn: async () => value });
  }
}

describe('signOutSite', () => {
  let cleanups: (() => void)[] = [];
  afterEach(() => {
    cleanups.forEach((off) => off());
    cleanups = [];
    sessionStore.getState().reset();
  });

  it('leaves nothing of member A readable when member B signs in', async () => {
    const storage = createMemoryStorage({ [persistKey(OTHER, 'carol')]: '{"other":"site"}' });
    const client = new QueryClient();
    const deleted: string[] = [];

    const persisterA = startPersister(client, storage, persistKey(SITE, 'alice'));
    await signInAndCache(client, 'alice', { feed: 'A-feed', inbox: 'A-inbox', dm: 'A-dm' });
    await persisterA.write();
    expect(storage.snapshot()[persistKey(SITE, 'alice')]).toContain('A-dm');

    const report = await signOutSite({
      siteUrl: SITE,
      queryClient: client,
      stopPersister: persisterA.stop,
      storage,
      deleteCredential: async (site) => {
        deleted.push(site);
      },
    });

    expect(report.failed).toEqual([]);
    expect(report.ran).toEqual(['credential', 'persister', 'query-cache', 'persisted-cache', 'stored-credential']);
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(sessionStore.getState().credential).toBeNull();
    expect(deleted).toEqual([SITE]);
    // A late, throttled persister write after stop is dropped.
    await persisterA.write();
    expect(Object.keys(storage.snapshot())).toEqual([persistKey(OTHER, 'carol')]);

    // Member B on the same site: a different key, and nothing of A in memory or on disk.
    const persisterB = startPersister(client, storage, persistKey(SITE, 'bob'));
    sessionStore.getState().setSession(SITE, { userLogin: 'bob', password: 'pw2' });
    expect(persistKey(SITE, 'bob')).not.toBe(persistKey(SITE, 'alice'));
    expect(client.getQueryData(['bn', 'dm'])).toBeUndefined();
    await client.fetchQuery({ queryKey: ['bn', 'feed'], queryFn: async () => 'B-feed' });
    await persisterB.write();
    expect(JSON.stringify(storage.snapshot())).not.toMatch(/A-(feed|inbox|dm)/);
    persisterB.stop();
  });

  it('no request runs with the old header once sign-out has started', async () => {
    const client = new QueryClient();
    const headers: (string | null)[] = [];
    sessionStore.getState().setSession(SITE, { userLogin: 'alice', password: 'pw' });
    const observer = new QueryObserver(client, {
      queryKey: ['bn', 'feed'],
      queryFn: async () => {
        headers.push(getAuthHeader());
        return 'feed';
      },
    });
    const unsubscribe = observer.subscribe(() => undefined);
    await client.refetchQueries();
    const before = headers.length;

    await signOutSite({ siteUrl: SITE, queryClient: client });
    await client.refetchQueries();
    unsubscribe();

    expect(headers.slice(before).filter((h) => h !== null)).toEqual([]);
  });

  it('runs cleanups first, with the header, and a failing one does not stop the rest', async () => {
    const seen: (string | null)[] = [];
    cleanups.push(
      registerSignOutCleanup('broken', () => {
        throw new Error('push server down');
      }),
      registerSignOutCleanup('drafts', ({ authHeader }) => {
        seen.push(authHeader);
      })
    );
    sessionStore.getState().setSession(SITE, { userLogin: 'alice', password: 'pw' });

    const report = await signOutSite({ siteUrl: SITE, queryClient: new QueryClient() });

    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatch(/^Basic /);
    expect(report.failed.map((f) => f.name)).toEqual(['cleanup:broken']);
    expect(report.ran).toEqual(['cleanup:drafts', 'credential', 'query-cache']);
  });

  it('signing out of one site leaves the other site cache intact', async () => {
    const storage = createMemoryStorage({
      [persistKey(SITE)]: 'legacy',
      [persistKey(SITE, 'alice')]: 'a',
      [persistKey(OTHER, 'alice')]: 'b',
    });
    const report = await signOutSite({ siteUrl: SITE, storage });
    expect(report.removedKeys.sort()).toEqual([persistKey(SITE), persistKey(SITE, 'alice')].sort());
    expect(storage.snapshot()).toEqual({ [persistKey(OTHER, 'alice')]: 'b' });
  });
});

describe('switchSite', () => {
  it('stops the persister before clearing, and keeps the old site on disk', async () => {
    const storage = createMemoryStorage();
    const client = new QueryClient();
    const persister = startPersister(client, storage, persistKey(SITE, 'alice'));
    await client.fetchQuery({ queryKey: ['bn', 'feed'], queryFn: async () => 'A-feed' });
    await persister.write();
    const saved = storage.snapshot()[persistKey(SITE, 'alice')];

    const order: string[] = [];
    await switchSite({
      queryClient: client,
      stopPersister: () => {
        order.push('stop');
        persister.stop();
      },
      activate: () => {
        order.push('activate');
      },
    });

    expect(order).toEqual(['stop', 'activate']);
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(storage.snapshot()[persistKey(SITE, 'alice')]).toBe(saved);
    expect(saved).toContain('A-feed');
  });
});

describe('1.8.0: the OS HTTP cache', () => {
  afterEach(() => sessionStore.getState().reset());

  it('sign-out clears it before the stored credential goes', async () => {
    const order: string[] = [];
    sessionStore.getState().setSession(SITE, { userLogin: 'ann', password: 'pw' });
    const report = await signOutSite({
      siteUrl: SITE,
      clearHttpCache: () => void order.push('http-cache'),
      deleteCredential: async () => void order.push('credential'),
    });
    expect(order).toEqual(['http-cache', 'credential']);
    expect(report.ran).toContain('http-cache');
  });

  it('a site switch clears it, and a failing clear does not block the switch', async () => {
    const activate = jest.fn();
    await switchSite({
      activate,
      clearHttpCache: () => {
        throw new Error('no native module');
      },
    });
    expect(activate).toHaveBeenCalled();
  });
});
