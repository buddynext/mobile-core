import { createMemoryStorage } from '../storage/keyValueStorage';
import { createOutbox, IDEMPOTENCY_HEADER, outboxKey, type OutboxHandler } from './outbox';

const SITE = 'https://site.example';
const KEY = outboxKey(SITE, 'alice');

const httpError = (status: number, message = 'nope') =>
  Object.assign(new Error(message), { response: { status, data: { message } } });
const networkError = () => Object.assign(new Error('Network Error'), { isAxiosError: true });

let counter = 0;
const newKey = () => `k${++counter}`;

/** A fake server that remembers idempotency keys, like a plugin that supports them. */
function fakeServer() {
  const posted: { body: unknown; key: string }[] = [];
  const seen = new Set<string>();
  let fail: ((payload: unknown, attempt: number) => Error | null) | null = null;
  const handler: OutboxHandler = async (payload, { headers, attempt }) => {
    const error = fail?.(payload, attempt);
    if (error) {
      throw error;
    }
    const key = headers[IDEMPOTENCY_HEADER]!;
    if (!seen.has(key)) {
      seen.add(key);
      posted.push({ body: payload, key });
    }
    return { ok: true };
  };
  return {
    posted,
    handler,
    failWith: (fn: typeof fail) => {
      fail = fn;
    },
  };
}

describe('createOutbox', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    counter = 0;
  });
  afterEach(() => jest.useRealTimers());

  it('sends in order, each with its own idempotency key header', async () => {
    const server = fakeServer();
    const outbox = createOutbox({ storage: createMemoryStorage(), siteUrl: SITE, memberId: 'alice', isCurrent: () => true, handlers: { post: server.handler }, newKey });
    await outbox.enqueue({ kind: 'post', payload: 'one' });
    await outbox.enqueue({ kind: 'post', payload: 'two' });
    await outbox.flush();
    expect(server.posted.map((p) => p.body)).toEqual(['one', 'two']);
    expect(new Set(server.posted.map((p) => p.key)).size).toBe(2);
    expect(outbox.pendingCount()).toBe(0);
  });

  it('waits offline and sends once when back online', async () => {
    const server = fakeServer();
    let online = false;
    const outbox = createOutbox({
      storage: createMemoryStorage(),
      siteUrl: SITE,
      memberId: 'alice',
      isCurrent: () => true,
      handlers: { dm: server.handler },
      isOnline: () => online,
      newKey,
    });
    await outbox.enqueue({ kind: 'dm', payload: 'hi' });
    expect(outbox.getState().items[0]!.status).toBe('pending');
    expect(server.posted).toEqual([]);

    online = true;
    await outbox.flush();
    await outbox.flush();
    expect(server.posted.map((p) => p.body)).toEqual(['hi']);
  });

  it('a transient failure holds the items behind it, then retries with backoff', async () => {
    const server = fakeServer();
    server.failWith((payload, attempt) => (payload === 'b' && attempt === 1 ? httpError(503) : null));
    const outbox = createOutbox({ storage: createMemoryStorage(), siteUrl: SITE, memberId: 'alice', isCurrent: () => true, handlers: { c: server.handler }, newKey });
    for (const p of ['a', 'b', 'c']) {
      await outbox.enqueue({ kind: 'c', payload: p });
    }
    await outbox.flush({ resetBackoff: false });
    expect(server.posted.map((p) => p.body)).toEqual(['a']);
    expect(outbox.getState().items.map((i) => i.status)).toEqual(['pending', 'pending']);

    await jest.advanceTimersByTimeAsync(5_000);
    expect(server.posted.map((p) => p.body)).toEqual(['a', 'b', 'c']);
  });

  it('sets a refused middle item aside and keeps going; retry and discard', async () => {
    const server = fakeServer();
    let refuse = true;
    server.failWith((payload) => (payload === 'b' && refuse ? httpError(403, 'Not allowed') : null));
    const outbox = createOutbox({ storage: createMemoryStorage(), siteUrl: SITE, memberId: 'alice', isCurrent: () => true, handlers: { c: server.handler }, newKey });
    for (const p of ['a', 'b', 'c']) {
      await outbox.enqueue({ kind: 'c', payload: p });
    }
    await outbox.flush();
    expect(server.posted.map((p) => p.body)).toEqual(['a', 'c']);
    const failed = outbox.getState().items[0]!;
    expect(failed).toMatchObject({ payload: 'b', status: 'failed', error: { status: 403, message: 'Not allowed' } });

    refuse = false;
    await outbox.retry(failed.id);
    expect(server.posted.map((p) => p.body)).toEqual(['a', 'c', 'b']);

    server.failWith(() => httpError(410));
    await outbox.enqueue({ kind: 'c', payload: 'gone' });
    await outbox.flush();
    await outbox.discard(outbox.getState().items[0]!.id);
    expect(outbox.pendingCount()).toBe(0);
  });

  it('a 409 counts as sent', async () => {
    const onSent = jest.fn();
    const outbox = createOutbox({
      storage: createMemoryStorage(),
      siteUrl: SITE,
      memberId: 'alice',
      isCurrent: () => true,
      handlers: { c: async () => Promise.reject(httpError(409)) },
      onSent,
      newKey,
    });
    await outbox.enqueue({ kind: 'c', payload: 'x' });
    await outbox.flush();
    expect(outbox.pendingCount()).toBe(0);
    expect(onSent).toHaveBeenCalledTimes(1);
  });

  it('gives up after maxAttempts and marks it failed', async () => {
    const outbox = createOutbox({
      storage: createMemoryStorage(),
      siteUrl: SITE,
      memberId: 'alice',
      isCurrent: () => true,
      handlers: { c: async () => Promise.reject(networkError()) },
      maxAttempts: 2,
      newKey,
    });
    await outbox.enqueue({ kind: 'c', payload: 'x' });
    await outbox.flush();
    await jest.advanceTimersByTimeAsync(10_000);
    expect(outbox.getState().items[0]).toMatchObject({ status: 'failed', attempts: 2 });
  });

  it('survives a restart, and a lost response is resent with the same key and posted once', async () => {
    const storage = createMemoryStorage();
    const server = fakeServer();
    let releaseLostSend: () => void = () => undefined;

    // First run: the server takes the write, but the app dies before the response arrives.
    const first = createOutbox({
      storage,
      siteUrl: SITE,
      memberId: 'alice',
      isCurrent: () => true,
      newKey,
      handlers: {
        post: (payload, context) =>
          server.handler(payload, context).then(() => new Promise((resolve) => (releaseLostSend = () => resolve(null)))),
      },
    });
    await first.enqueue({ kind: 'post', payload: 'hello' });
    await first.enqueue({ kind: 'post', payload: 'second' });
    await Promise.resolve();
    first.stop();
    expect(JSON.parse(storage.snapshot()[KEY]!)[0].status).toBe('sending');

    // Second run: restored, the in-flight item goes again with its key; the server dedups.
    const second = createOutbox({ storage, siteUrl: SITE, memberId: 'alice', isCurrent: () => true, handlers: { post: server.handler }, newKey });
    await second.ready;
    expect(second.pendingCount()).toBe(2);
    await second.flush();
    expect(server.posted.map((p) => p.body)).toEqual(['hello', 'second']);
    expect(second.pendingCount()).toBe(0);
    expect(storage.snapshot()[KEY]).toBeUndefined();
    releaseLostSend();
  });

  it('clear() empties memory and disk (sign-out)', async () => {
    const storage = createMemoryStorage();
    const outbox = createOutbox({ storage, siteUrl: SITE, memberId: 'alice', isCurrent: () => true, handlers: {}, newKey });
    await outbox.enqueue({ kind: 'unhandled', payload: 1 });
    expect(storage.snapshot()[KEY]).toBeDefined();
    await outbox.clear();
    expect(outbox.pendingCount()).toBe(0);
    expect(storage.snapshot()[KEY]).toBeUndefined();
  });

  it('keys two members apart', () => {
    expect(outboxKey(SITE, 'alice')).not.toBe(outboxKey(SITE, 'bob'));
  });
});

describe('1.8.0: an outbox only ever sends as its own member, to its own site', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { sessionStore } = require('../session/sessionStore') as typeof import('../session/sessionStore');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { signOutSite, switchSite } = require('../session/signOutSite') as typeof import('../session/signOutSite');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { createDrafts, draftKey } = require('./drafts') as typeof import('./drafts');
  const OTHER = 'https://other.example';
  afterEach(() => sessionStore.getState().reset());

  async function queuedAsAlice(online: () => boolean) {
    const storage = createMemoryStorage();
    const server = fakeServer();
    sessionStore.getState().setSession(SITE, { userLogin: 'alice', password: 'pw' });
    const outbox = createOutbox({ storage, siteUrl: SITE, memberId: 'alice', handlers: { post: server.handler }, isOnline: online });
    await outbox.enqueue({ kind: 'post', payload: 'from alice' });
    return { storage, server, outbox };
  }

  it('an item queued as A on site 1 never sends after B signs in on site 1', async () => {
    let online = false;
    const { server, outbox } = await queuedAsAlice(() => online);
    expect(outbox.getState().items[0]).toMatchObject({ siteUrl: SITE, memberId: 'alice' });
    sessionStore.getState().setSession(SITE, { userLogin: 'bob', password: 'pw' });
    online = true;
    await outbox.flush();
    expect(server.posted).toEqual([]);
  });

  it('an item queued on site 1 never sends after a switch to site 2', async () => {
    let online = false;
    const { server, outbox } = await queuedAsAlice(() => online);
    await switchSite({ activate: () => sessionStore.getState().setSession(OTHER, { userLogin: 'alice', password: 'pw' }) });
    online = true;
    await outbox.flush();
    expect(server.posted).toEqual([]);
  });

  it('a stored item of another member is not restored', async () => {
    const { storage } = await queuedAsAlice(() => false);
    const raw = storage.snapshot()[outboxKey(SITE, 'alice')]!;
    await storage.setItem(outboxKey(SITE, 'bob'), raw);
    const bobs = createOutbox({ storage, siteUrl: SITE, memberId: 'bob', handlers: {}, isCurrent: () => true });
    await bobs.ready;
    expect(bobs.pendingCount()).toBe(0);
  });

  it('sign-out stops the outbox and wipes this site outbox and drafts, not another site', async () => {
    let online = false;
    const { storage, server, outbox } = await queuedAsAlice(() => online);
    await createDrafts(storage, SITE, 'alice').set('compose', 'half');
    await createDrafts(storage, OTHER, 'alice').set('compose', 'keep');

    const report = await signOutSite({ siteUrl: SITE, storage });
    online = true;
    await outbox.flush();

    expect(server.posted).toEqual([]);
    expect(report.removedKeys.sort()).toEqual([outboxKey(SITE, 'alice'), draftKey(SITE, 'alice', 'compose')].sort());
    expect(Object.keys(storage.snapshot())).toEqual([draftKey(OTHER, 'alice', 'compose')]);
  });
});
