import { createMemoryStorage } from '../storage/keyValueStorage';
import { createOutbox, IDEMPOTENCY_HEADER, messageOf, outboxKey, type OutboxHandler } from './outbox';
import { FILE_GONE, fileGoneError, isFileGone, pickedFileBlob } from '../upload/pickedFile';
import { getUiStrings } from '../ui/uiStrings';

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

  it('a write whose direct send timed out is replayed with that send\'s key, so the site returns the first record', async () => {
    const keys: string[] = [];
    const handler: OutboxHandler = async (_payload, { idempotencyKey, headers }) => {
      keys.push(idempotencyKey, headers['Idempotency-Key']!);
    };
    const outbox = createOutbox({ storage: createMemoryStorage(), siteUrl: SITE, memberId: 'alice', isCurrent: () => true, handlers: { c: handler }, newKey });
    await outbox.enqueue({ kind: 'c', payload: 'x', idempotencyKey: 'direct-send-key' });
    await outbox.flush();
    expect(keys).toEqual(['direct-send-key', 'direct-send-key']);
  });

  const conflict = (code: string, message: string) =>
    Object.assign(new Error(message), { response: { status: 409, data: { code, message } } });

  it('a 409 request_in_progress is retried with the same key, then counts as sent', async () => {
    const onSent = jest.fn();
    const keys: string[] = [];
    const handler: OutboxHandler = async (_payload, { idempotencyKey, attempt }) => {
      keys.push(idempotencyKey);
      if (attempt === 1) {
        throw conflict('bn_request_in_progress', 'Still saving.');
      }
      return { id: 7 };
    };
    const outbox = createOutbox({ storage: createMemoryStorage(), siteUrl: SITE, memberId: 'alice', isCurrent: () => true, handlers: { c: handler }, onSent, newKey });
    await outbox.enqueue({ kind: 'c', payload: 'x' });
    await outbox.flush();
    expect(outbox.getState().items[0]).toMatchObject({ status: 'pending', attempts: 1 });
    expect(onSent).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(outbox.pendingCount()).toBe(0);
    expect(onSent).toHaveBeenCalledTimes(1);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  it('any other 409 is kept as failed with the server message, never dropped', async () => {
    const onSent = jest.fn();
    const outbox = createOutbox({
      storage: createMemoryStorage(),
      siteUrl: SITE,
      memberId: 'alice',
      isCurrent: () => true,
      handlers: { c: async () => Promise.reject(conflict('jt_duplicate_reply', 'You already posted this reply.')) },
      onSent,
      newKey,
    });
    await outbox.enqueue({ kind: 'c', payload: 'x' });
    await outbox.flush();
    expect(onSent).not.toHaveBeenCalled();
    expect(outbox.getState().items[0]).toMatchObject({ status: 'failed', payload: 'x', error: { status: 409, message: 'You already posted this reply.' } });
  });

  it('a 429 is waited out as long as the site asks, up to a minute; a longer wait fails at once with its message', async () => {
    const limited = (retry_after: number) =>
      Object.assign(new Error('x'), { response: { status: 429, data: { message: '3 topics a day', data: { status: 429, retry_after } } } });
    const server = fakeServer();
    let calls = 0;
    server.failWith((payload) => (calls++, payload === 'daily' ? limited(70464) : calls === 2 ? limited(60) : null));
    const outbox = createOutbox({ storage: createMemoryStorage(), siteUrl: SITE, memberId: 'alice', isCurrent: () => true, handlers: { post: server.handler }, newKey });
    await outbox.enqueue({ kind: 'post', payload: 'daily' });
    await outbox.flush();
    expect(calls).toBe(1);
    expect(outbox.getState().items[0]).toMatchObject({ status: 'failed', error: { status: 429, message: '3 topics a day' } });

    await outbox.enqueue({ kind: 'post', payload: 'short' });
    await jest.advanceTimersByTimeAsync(59_000);
    expect(calls).toBe(2);
    await jest.advanceTimersByTimeAsync(1_500);
    expect(server.posted.map((p) => p.body)).toEqual(['short']);
  });

  it('a 200 replay of an already-created item counts as sent', async () => {
    const onSent = jest.fn();
    const outbox = createOutbox({ storage: createMemoryStorage(), siteUrl: SITE, memberId: 'alice', isCurrent: () => true, handlers: { c: async () => ({ id: 42 }) }, onSent, newKey });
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

describe('an outbox sends what an earlier session stored as soon as it opens', () => {
  it('a post left by a closed app or web page goes out without a new write or a network change, once', async () => {
    const storage = createMemoryStorage();
    const before = createOutbox({ storage, siteUrl: SITE, memberId: 'alice', isCurrent: () => true, isOnline: () => false, handlers: {}, newKey });
    await before.enqueue({ kind: 'post', payload: 'left behind' });
    before.stop();

    const handler = jest.fn(async () => ({}));
    const after = createOutbox({ storage, siteUrl: SITE, memberId: 'alice', isCurrent: () => true, handlers: { post: handler }, newKey });
    await after.ready;
    for (let i = 0; i < 10 && after.pendingCount(); i++) await Promise.resolve();
    expect(handler.mock.calls.map((c) => (c as unknown[])[0])).toEqual(['left behind']);
    expect(after.pendingCount()).toBe(0);
    await after.flush({ resetBackoff: false }); // an app that still flushes on open sends nothing twice
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('a stopped outbox sends nothing on open', async () => {
    const storage = createMemoryStorage();
    await storage.setItem(KEY, JSON.stringify([{ id: 'a', kind: 'post', payload: 'x', idempotencyKey: 'ka', status: 'pending', attempts: 0, nextAttemptAt: 0, createdAt: 0, siteUrl: SITE, memberId: 'alice' }]));
    const handler = jest.fn(async () => ({}));
    const outbox = createOutbox({ storage, siteUrl: SITE, memberId: 'alice', isCurrent: () => true, handlers: { post: handler }, newKey });
    outbox.stop();
    await outbox.ready;
    await Promise.resolve();
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('a web file that died with an earlier page', () => {
  afterEach(() => {
    delete (globalThis as { fetch?: unknown }).fetch;
  });

  it('is set aside as failed with the pick-again message, and the next item goes', async () => {
    (globalThis as { fetch?: unknown }).fetch = jest.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const sent: string[] = [];
    const outbox = createOutbox({
      storage: createMemoryStorage(),
      siteUrl: SITE,
      memberId: 'alice',
      isCurrent: () => true,
      newKey,
      handlers: {
        post: async (p: string) => {
          if (p === 'photo') await pickedFileBlob('blob:http://localhost/dead');
          sent.push(p);
        },
      },
    });
    await outbox.enqueue({ kind: 'post', payload: 'photo' });
    await outbox.enqueue({ kind: 'post', payload: 'text' });
    await outbox.flush();
    const [failed] = outbox.getState().items;
    expect(failed).toMatchObject({ payload: 'photo', status: 'failed', attempts: 1, error: { status: 410, message: getUiStrings().fileGone } });
    expect(sent).toEqual(['text']);
  });

  it('only a dead blob: link is file gone; any other read failure is thrown as it is', async () => {
    const offline = new TypeError('Network request failed');
    (globalThis as { fetch?: unknown }).fetch = jest.fn(async () => {
      throw offline;
    });
    await expect(pickedFileBlob('file:///data/photo.jpg')).rejects.toBe(offline);
    await expect(pickedFileBlob('blob:http://localhost/dead')).rejects.toMatchObject({ code: FILE_GONE });
  });

  it('reads as the app ApiError shape and is recognised by isFileGone', () => {
    const e = fileGoneError();
    expect(e).toMatchObject({ code: FILE_GONE, status: 410, message: getUiStrings().fileGone });
    expect(isFileGone(e)).toBe(true);
    expect(isFileGone({ response: { data: { code: FILE_GONE } } })).toBe(true);
    expect(isFileGone(new Error('Network Error'))).toBe(false);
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

describe('1.8.0: a session change during the send step never sends', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { sessionStore } = require('../session/sessionStore') as typeof import('../session/sessionStore');
  afterEach(() => sessionStore.getState().reset());

  it('a switch while the item is being marked sending: put back, not sent', async () => {
    const memory = createMemoryStorage();
    let onWrite: (() => void) | null = null;
    // Storage whose write runs a hook first: that is where the switch lands.
    const storage = {
      ...memory,
      setItem: async (key: string, value: string) => {
        const hook = onWrite;
        onWrite = null;
        hook?.();
        await memory.setItem(key, value);
      },
    };
    const server = fakeServer();
    let online = false;
    sessionStore.getState().setSession(SITE, { userLogin: 'alice', password: 'pw' });
    const outbox = createOutbox({ storage, siteUrl: SITE, memberId: 'alice', handlers: { post: server.handler }, isOnline: () => online });
    await outbox.enqueue({ kind: 'post', payload: 'from alice' });

    onWrite = () => sessionStore.getState().setSession('https://two.example', { userLogin: 'alice', password: 'pw' });
    online = true;
    await outbox.flush();

    expect(server.posted).toEqual([]);
    expect(outbox.getState().items[0]).toMatchObject({ status: 'pending', attempts: 0 });
  });

  it('a kit client cancels a bound request when the credential changed before it left', async () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { createClientRegistry } = require('../api/clients') as typeof import('../api/clients');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { getAuthHeader } = require('../session/sessionStore') as typeof import('../session/sessionStore');
    sessionStore.getState().setSession(SITE, { userLogin: 'alice', password: 'pw' });
    const bound = getAuthHeader();
    const client = createClientRegistry({ getSiteUrl: () => SITE, getAuthHeader }).getClient('bn/v1');
    const sentHeaders: unknown[] = [];
    client.defaults.adapter = async (config) => {
      sentHeaders.push(config.headers?.Authorization);
      return { data: {}, status: 201, statusText: '', headers: {}, config };
    };
    sessionStore.getState().setSession(SITE, { userLogin: 'bob', password: 'pb' });
    await expect(client.post('/posts', {}, { headers: {}, bindCredential: bound })).rejects.toMatchObject({ code: 'ERR_CANCELED' });
    expect(sentHeaders).toEqual([]);

    await client.post('/posts', {}, { bindCredential: getAuthHeader() });
    expect(sentHeaders).toHaveLength(1);
  });
});

describe('1.8.3: getState() is a stable snapshot for useSyncExternalStore', () => {
  it('returns the same reference until the outbox changes, then a new one', async () => {
    const outbox = createOutbox({ storage: createMemoryStorage(), siteUrl: SITE, memberId: 'alice', isCurrent: () => true, isOnline: () => false, handlers: { post: async () => ({}) }, newKey });
    await outbox.ready;
    const before = outbox.getState();
    expect(outbox.getState()).toBe(before);
    await outbox.enqueue({ kind: 'post', payload: 'one' });
    const after = outbox.getState();
    expect(after).not.toBe(before);
    expect(after.items).toHaveLength(1);
    expect(outbox.getState()).toBe(after);
  });
});

describe('messageOf', () => {
  it('never prints [object Object]', () => {
    expect(messageOf({ response: { data: { message: 'from server' } } })).toBe('from server');
    expect(messageOf(new Error('boom'))).toBe('boom');
    expect(messageOf({ message: 'plain' })).toBe('plain');
    expect(messageOf({ code: 7 })).toBe('{"code":7}');
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(messageOf(cyclic)).toBe('Unknown error');
    expect(messageOf({})).toBe('Unknown error');
    expect(messageOf('text')).toBe('text');
  });
});
