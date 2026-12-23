/**
 * Retry rules for the outbox (K8-3). Pure.
 */

/**
 * Delay before retry number `attempt` (1-based): doubling from `baseMs`, capped at `maxMs`,
 * with jitter in the top half so a fleet of phones coming back online does not retry in step.
 */
export function nextRetryDelay(
  attempt: number,
  { baseMs = 2_000, maxMs = 5 * 60_000, random = Math.random }: { baseMs?: number; maxMs?: number; random?: () => number } = {}
): number {
  const exp = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt - 1));
  return Math.round(exp / 2 + (exp / 2) * random());
}

/**
 * A status that will not change by sending the same request again: the write is refused,
 * gone, or malformed. These are not retried; the item is set aside as failed for the member.
 * 409 is not here: the outbox reads its error code (`_request_in_progress` retries, any other 409 fails).
 */
export function isTerminalStatus(status: number | undefined): boolean {
  return status === 400 || status === 401 || status === 403 || status === 404 || status === 410 || status === 413 || status === 422;
}

/** The longest wait the outbox sits out by itself. Longer than this is a "not now" the member must see. */
export const MAX_WAIT_MS = 60_000;

/** How long a 429 asks to wait, in ms: `data.retry_after` in the body, else the Retry-After header, in seconds. 0 when it does not say. */
export function retryAfterMs(error: unknown): number {
  const res = (error as { response?: { status?: unknown; headers?: Record<string, unknown>; data?: { data?: { retry_after?: unknown } } } })?.response;
  if (res?.status !== 429) {
    return 0;
  }
  const seconds = Number(res.data?.data?.retry_after ?? res.headers?.['retry-after']);
  return seconds > 0 ? seconds * 1000 : 0;
}
