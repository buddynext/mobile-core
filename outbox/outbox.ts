/**
 * The offline outbox (K8-3). Writes a member makes (a post, a comment, a DM) go in here
 * first and are sent in order when the app is online:
 *
 *   - persisted per site and member, so a kill or restart loses nothing; an item that was
 *     mid-send when the app died is sent again with the SAME idempotency key;
 *   - each item carries an `Idempotency-Key` header: the one its direct send already used when the app tried
 *     the write first (`enqueue({ idempotencyKey })`), else a new one. A plugin that knows it returns the
 *     first result (a 2xx replay) for a repeat, so a retry is never posted twice; a plugin that
 *     does not ignores the header, which is harmless;
 *   - ordered: the head item blocks the ones behind it while it retries, so a reply never
 *     lands before the post it answers. A refused item (`isTerminalStatus`) is set aside as
 *     `failed` and the queue moves on;
 *   - retry with backoff (`nextRetryDelay`), up to `maxAttempts`, then `failed`. `retry(id)`
 *     and `discard(id)` are the member's choices for a failed item;
 *   - a 409 whose error code ends in `_request_in_progress` means the first send with this
 *     key is still saving: retried with backoff and the same key. Any other 409 is a refusal
 *     (`failed`, with the server's message), never counted as sent;
 *   - what was stored is sent as soon as it is restored (the outbox opens), not only on `enqueue` or `flush`;
 *   - a web file picked before a page load is gone (`fileGone`, `upload/pickedFile`): a final 410, set aside with a
 *     message to pick the file again, never retried behind the items that follow;
 *   - a 429 that says how long to wait (`retry_after`) is waited out up to a minute. Longer (a daily limit) is a
 *     refusal: `failed` at once, with the server's message.
 *
 * Node-safe: no React, no native module. `useOutbox` is on `@buddynext/mobile-core/offline`.
 */

import { normalizeSiteUrl, scopedKey } from '../api/siteKey';
import { getAuthHeader, sessionStore } from '../session/sessionStore';
import { createSerialQueue } from '../session/serial';
import type { KeyValueStorage } from '../storage/keyValueStorage';
import { isTerminalStatus, MAX_WAIT_MS, nextRetryDelay, retryAfterMs } from './backoff';
import { getUiStrings } from '../ui/uiStrings';

export type OutboxStatus = 'pending' | 'sending' | 'failed';

export interface OutboxItem<P = unknown> {
  id: string;
  kind: string;
  payload: P;
  idempotencyKey: string;
  status: OutboxStatus;
  attempts: number;
  /** Not before this time (ms). 0 = now. */
  nextAttemptAt: number;
  createdAt: number;
  /** The site and member it was written as. It is only ever sent as them, to that site. */
  siteUrl: string;
  memberId: string;
  /** The last failure, for the failed row. */
  error?: { status?: number; message: string };
}

export interface OutboxState {
  items: readonly OutboxItem[];
}

export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

export interface SendContext {
  idempotencyKey: string;
  /** Spread into the request's headers. */
  headers: Record<string, string>;
  attempt: number;
  /** The member's Authorization header, captured when the send was cleared to go. */
  authHeader: string | null;
  /**
   * Pass as the axios request config (`client.post(url, body, context.request)`): the
   * idempotency header plus `bindCredential`, so a kit client refuses to send the request
   * if the session changed to another member or site before it left.
   */
  request: { headers: Record<string, string>; bindCredential: string | null };
}

export type OutboxHandler<P = any> = (payload: P, context: SendContext) => Promise<unknown>;

export interface OutboxOptions {
  storage: KeyValueStorage;
  /** The site and member this outbox belongs to (the member id is the credential's login). */
  siteUrl: string;
  memberId: string | number;
  /**
   * Is (site, member) the live session right now? Checked before every send; on false the
   * queue stops and sends nothing. Defaults to the session store, like `isCurrentCredential`.
   */
  isCurrent?: (siteUrl: string, memberId: string) => boolean;
  /** One sender per kind. An item whose kind has no handler waits. */
  handlers: Record<string, OutboxHandler>;
  /** Checked before each send; offline, the queue waits for `flush()`. */
  isOnline?: () => boolean;
  /** After a send succeeded, e.g. invalidate the list it belongs to. */
  onSent?: (item: OutboxItem, result: unknown) => void;
  maxAttempts?: number;
  now?: () => number;
  newKey?: () => string;
}

export interface Outbox {
  /** Resolves once the stored queue is restored. */
  ready: Promise<void>;
  /**
   * Queue a write. `idempotencyKey`: the key a direct send of this same write already went out with (it timed
   * out or lost the line), so the site that saved it then answers the replay with that first record.
   */
  enqueue<P>(item: { kind: string; payload: P; idempotencyKey?: string }): Promise<OutboxItem<P>>;
  /** Send what is due now; after reconnecting, call it to skip the remaining backoff. */
  flush(options?: { resetBackoff?: boolean }): Promise<void>;
  retry(id: string): Promise<void>;
  discard(id: string): Promise<void>;
  getState(): OutboxState;
  subscribe(listener: (state: OutboxState) => void): () => void;
  /** Items not yet sent (pending, sending and failed). */
  pendingCount(): number;
  /** Drop everything, in memory and on disk (sign-out). */
  clear(): Promise<void>;
  /** Stop timers; the stored queue stays. */
  stop(): void;
}

/** The storage key of one member's outbox on one site. */
export function outboxKey(siteUrl: string, memberId: string | number): string {
  return scopedKey('bn-outbox', siteUrl, memberId);
}

/** True when (site, member) is the signed-in session of the session store. */
export function isLiveSession(siteUrl: string, memberId: string): boolean {
  const { activeSiteUrl, credential, credentialSiteUrl } = sessionStore.getState();
  const site = normalizeSiteUrl(siteUrl);
  return (
    credential !== null &&
    String(credential.userLogin) === memberId &&
    credentialSiteUrl !== null &&
    normalizeSiteUrl(credentialSiteUrl) === site &&
    activeSiteUrl !== null &&
    normalizeSiteUrl(activeSiteUrl) === site
  );
}

const liveOutboxes = new Set<Outbox>();

/** Stop every outbox (no more sends). `signOutSite` and `switchSite` call it (1.8.0). */
export function stopAllOutboxes(): void {
  [...liveOutboxes].forEach((outbox) => outbox.stop());
}

/** 128 random bits as hex. Not a secret, only unique: Math.random is enough where crypto is missing. */
export function newIdempotencyKey(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) {
    return c.randomUUID();
  }
  let out = '';
  for (let i = 0; i < 32; i++) {
    out += Math.floor(Math.random() * 16).toString(16);
  }
  return out;
}

function statusOf(error: unknown): number | undefined {
  const status = (error as { response?: { status?: unknown } })?.response?.status;
  return typeof status === 'number' ? status : undefined;
}

/** The plugin's "first send with this key is still saving" 409, e.g. `bn_request_in_progress`. */
function isInProgress(error: unknown): boolean {
  const code = (error as { response?: { data?: { code?: unknown } } })?.response?.data?.code;
  return typeof code === 'string' && code.endsWith('_request_in_progress');
}

export function messageOf(error: unknown): string {
  const data = (error as { response?: { data?: { message?: unknown } } })?.response?.data;
  if (typeof data?.message === 'string') {
    return data.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  if (error && typeof error === 'object') {
    const own = (error as { message?: unknown }).message;
    if (typeof own === 'string' && own) {
      return own;
    }
    try {
      const json = JSON.stringify(error);
      if (json && json !== '{}') {
        return json;
      }
    } catch {
      // cyclic or throwing toJSON: fall through to the generic text
    }
    return getUiStrings().unknownError;
  }
  return String(error);
}

export function createOutbox({
  storage,
  siteUrl,
  memberId: member,
  isCurrent = isLiveSession,
  handlers,
  isOnline = () => true,
  onSent,
  maxAttempts = 8,
  now = Date.now,
  newKey = newIdempotencyKey,
}: OutboxOptions): Outbox {
  const memberId = String(member);
  const key = outboxKey(siteUrl, memberId);
  let items: OutboxItem[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let current: Promise<void> | null = null;
  let again = false;
  let stopped = false;
  const listeners = new Set<(state: OutboxState) => void>();
  const writes = createSerialQueue();
  // One snapshot per change, so getState() is stable for useSyncExternalStore.
  let state: OutboxState = { items };

  const emit = () => {
    state = { items };
    listeners.forEach((listener) => listener(state));
  };

  const save = () => {
    const snapshot = JSON.stringify(items);
    return writes(() => (items.length ? storage.setItem(key, snapshot) : storage.removeItem(key)));
  };

  const update = async (next: OutboxItem[]) => {
    items = next;
    emit();
    await save();
  };

  const patch = (id: string, change: Partial<OutboxItem>) =>
    update(items.map((item) => (item.id === id ? { ...item, ...change } : item)));

  const schedule = (at: number) => {
    if (stopped) {
      return;
    }
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      void run();
    }, Math.max(0, at - now()));
  };

  // One drain at a time; a call during a drain asks for one more pass and waits for it.
  const run = (): Promise<void> => {
    if (current) {
      again = true;
      return current;
    }
    current = (async () => {
      try {
        do {
          again = false;
          await drain();
        } while (again && !stopped);
      } finally {
        current = null;
      }
    })();
    return current;
  };

  const drain = async () => {
    for (;;) {
      if (stopped || !isOnline()) {
        return;
      }
      const head = items.find((item) => item.status === 'pending');
      if (!head) {
        return;
      }
      const handler = handlers[head.kind];
      if (!handler) {
        return;
      }
      // Never replay as someone else or to another site: stop, send nothing.
      if (!stillLive(head)) {
        return;
      }
      if (head.nextAttemptAt > now()) {
        schedule(head.nextAttemptAt);
        return;
      }
      const attempt = head.attempts + 1;
      await patch(head.id, { status: 'sending', attempts: attempt });
      // The await above can span a sign-out or a switch: check again right before sending.
      if (!stillLive(head)) {
        await patch(head.id, { status: 'pending', attempts: head.attempts });
        return;
      }
      const authHeader = getAuthHeader();
      const headers = { [IDEMPOTENCY_HEADER]: head.idempotencyKey };
      try {
        const result = await handler(head.payload, {
          idempotencyKey: head.idempotencyKey,
          headers,
          attempt,
          authHeader,
          request: { headers, bindCredential: authHeader },
        });
        await sent(head, result);
      } catch (error) {
        const status = statusOf(error);
        if (!items.some((item) => item.id === head.id)) {
          continue; // discarded or cleared while sending
        }
        if ((error as { code?: unknown })?.code === 'ERR_CANCELED' || !stillLive(head)) {
          // Refused before it left (the session changed): not sent, not a failure.
          await patch(head.id, { status: 'pending', attempts: head.attempts });
          return;
        }
        const failure = { status, message: messageOf(error) };
        // A 409 other than "still saving" is a refusal: keep it failed so the member can edit or discard.
        const wait = retryAfterMs(error);
        const refused = isTerminalStatus(status) || (status === 409 && !isInProgress(error)) || wait > MAX_WAIT_MS;
        if (refused || attempt >= maxAttempts) {
          await patch(head.id, { status: 'failed', error: failure });
          continue; // set aside; the next item may go
        }
        const at = now() + Math.max(wait, nextRetryDelay(attempt));
        await patch(head.id, { status: 'pending', nextAttemptAt: at, error: failure });
        schedule(at);
        return; // ordered: later items wait behind the head
      }
    }
  };

  const stillLive = (item: OutboxItem) =>
    !stopped &&
    normalizeSiteUrl(item.siteUrl) === normalizeSiteUrl(siteUrl) &&
    item.memberId === memberId &&
    isCurrent(siteUrl, memberId);

  const sent = async (item: OutboxItem, result: unknown) => {
    await update(items.filter((other) => other.id !== item.id));
    try {
      onSent?.(item, result);
    } catch {
      // A failing invalidation must not stop the queue.
    }
  };

  const ready = (async () => {
    try {
      const raw = await storage.getItem(key);
      const stored = (raw ? (JSON.parse(raw) as OutboxItem[]) : []).filter(
        (item) => item.memberId === memberId && normalizeSiteUrl(item.siteUrl) === normalizeSiteUrl(siteUrl)
      );
      // An item that was mid-send when the app died goes again, with the same key.
      items = [
        ...stored.map((item) => (item.status === 'sending' ? { ...item, status: 'pending' as const } : item)),
        ...items,
      ];
    } catch {
      // A corrupt queue must not block the app; start empty.
    }
    emit();
  })();
  // What an earlier session left goes as soon as it is restored: a start that is already online is no
  // network change, so nothing else would send it until the member wrote again.
  void ready.then(() => {
    if (!stopped) void run();
  });

  const outbox: Outbox = {
    ready,
    async enqueue({ kind, payload, idempotencyKey }) {
      await ready;
      const item = {
        id: newKey(),
        kind,
        payload,
        idempotencyKey: idempotencyKey || newKey(),
        status: 'pending' as const,
        attempts: 0,
        nextAttemptAt: 0,
        createdAt: now(),
        siteUrl,
        memberId,
      };
      await update([...items, item]);
      void run();
      return item;
    },
    async flush({ resetBackoff = true } = {}) {
      await ready;
      if (resetBackoff && items.some((item) => item.status === 'pending' && item.nextAttemptAt > 0)) {
        await update(items.map((item) => (item.status === 'pending' ? { ...item, nextAttemptAt: 0 } : item)));
      }
      await run();
    },
    async retry(id) {
      await ready;
      await patch(id, { status: 'pending', attempts: 0, nextAttemptAt: 0, error: undefined });
      await run();
    },
    async discard(id) {
      await ready;
      await update(items.filter((item) => item.id !== id));
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    pendingCount: () => items.length,
    async clear() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      await ready;
      items = [];
      emit();
      await writes(() => storage.removeItem(key));
    },
    stop() {
      stopped = true;
      liveOutboxes.delete(outbox);
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      listeners.clear();
    },
  };
  liveOutboxes.add(outbox);
  return outbox;
}
