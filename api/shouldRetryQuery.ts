/**
 * shouldRetryQuery — the one retry rule for every app's QueryClient
 * (`retry: shouldRetryQuery`). A definite answer from the site (403, 404, ...) is never
 * repeated; only failures that may succeed on a second try are, and only once.
 */

import { errorStatus } from '../ui/describeApiError';

const RETRYABLE_STATUS = new Set([408, 429]);

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= 1) return false;
  const status = errorStatus(error);
  // No status = the request never got an answer (network error, timeout, abort).
  return status === undefined || status >= 500 || RETRYABLE_STATUS.has(status);
}
