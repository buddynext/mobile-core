/**
 * The offline outbox (K8-3). Writes a member makes (a post, a comment, a DM) go in here
 * first and are sent in order when the app is online:
 *
 *   - persisted per site and member, so a kill or restart loses nothing; an item that was
 *     mid-send when the app died is sent again with the SAME idempotency key;
 *   - each item carries an `Idempotency-Key` header. A plugin that knows it returns the
 *     first result (or 409) for a repeat, so a retry is never posted twice; a plugin that
 *     does not ignores the header, which is harmless;
 *   - ordered: the head item blocks the ones behind it while it retries, so a reply never
 *     lands before the post it answers. A refused item (`isTerminalStatus`) is set aside as
 *     `failed` and the queue moves on;
 *   - retry with backoff (`nextRetryDelay`), up to `maxAttempts`, then `failed`. `retry(id)`
 *     and `discard(id)` are the member's choices for a failed item;
 *   - a 409 means the server already has it: the item counts as sent.
 *
 * Node-safe: no React, no native module. `useOutbox` is on `@buddynext/mobile-core/offline`.
 */

import { scopedKey } from '../api/siteKey';
import { createSerialQueue } from '../session/serial';
import type { KeyValueStorage } from '../storage/keyValueStorage';
import { isTerminalStatus, nextRetryDelay } from './backoff';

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
}

export type OutboxHandler<P = any> = (payload: P, context: SendContext) => Promise<unknown>;

export interface OutboxOptions {
  storage: KeyValueStorage;
  /** Where the queue is stored: `outboxKey(siteUrl, memberId)`. */
  key: string;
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
  enqueue<P>(item: { kind: string; payload: P }): Promise<OutboxItem<P>>;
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
export function outboxKey(siteUrl: string, memberId?: string | number): string {
  return scopedKey('bn-outbox', siteUrl, memberId);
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

function messageOf(error: unknown): string {
  const data = (error as { response?: { data?: { message?: unknown } } })?.response?.data;
  if (typeof data?.message === 'string') {
    return data.message;
  }
  return error instanceof Error ? error.message : String(error);
}

export function createOutbox({
  storage,
  key,
  handlers,
  isOnline = () => true,
  onSent,
  maxAttempts = 8,
  now = Date.now,
  newKey = newIdempotencyKey,
}: OutboxOptions): Outbox {
  let items: OutboxItem[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let current: Promise<void> | null = null;
  let again = false;
  let stopped = false;
  const listeners = new Set<(state: OutboxState) => void>();
  const writes = createSerialQueue();

  const emit = () => {
    const state = { items };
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
      if (head.nextAttemptAt > now()) {
        schedule(head.nextAttemptAt);
        return;
      }
      const attempt = head.attempts + 1;
      await patch(head.id, { status: 'sending', attempts: attempt });
      try {
        const result = await handler(head.payload, {
          idempotencyKey: head.idempotencyKey,
          headers: { [IDEMPOTENCY_HEADER]: head.idempotencyKey },
          attempt,
        });
        await sent(head, result);
      } catch (error) {
        const status = statusOf(error);
        if (status === 409) {
          // The server already has this key's write: it was sent.
          await sent(head, (error as { response?: { data?: unknown } }).response?.data);
          continue;
        }
        if (!items.some((item) => item.id === head.id)) {
          continue; // discarded or cleared while sending
        }
        const failure = { status, message: messageOf(error) };
        if (isTerminalStatus(status) || attempt >= maxAttempts) {
          await patch(head.id, { status: 'failed', error: failure });
          continue; // set aside; the next item may go
        }
        const at = now() + nextRetryDelay(attempt);
        await patch(head.id, { status: 'pending', nextAttemptAt: at, error: failure });
        schedule(at);
        return; // ordered: later items wait behind the head
      }
    }
  };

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
      const stored = raw ? (JSON.parse(raw) as OutboxItem[]) : [];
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

  return {
    ready,
    async enqueue({ kind, payload }) {
      await ready;
      const item = {
        id: newKey(),
        kind,
        payload,
        idempotencyKey: newKey(),
        status: 'pending' as const,
        attempts: 0,
        nextAttemptAt: 0,
        createdAt: now(),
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
    getState: () => ({ items }),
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
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      listeners.clear();
    },
  };
}
