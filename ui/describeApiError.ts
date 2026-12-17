/**
 * describeApiError — turn a failed request into ErrorState copy.
 *
 * Pure (no react-native) so it is unit-tested and usable outside components. It is the
 * default `describeError` of AsyncBoundary. Reads the HTTP status from an axios-style
 * error (`error.response.status`) or a fetch-style one (`error.status`).
 * - 401, 403, 404: fixed copy and no Retry (retrying cannot fix them).
 * - anything else: the server's own `message` when it sent one, with Retry.
 */

import { getUiStrings, type UiStrings } from './uiStrings';

export interface ErrorCopy {
  title?: string;
  message?: string;
  retry?: boolean;
}

type ErrorLike = {
  status?: unknown;
  message?: unknown;
  response?: { status?: unknown; data?: { message?: unknown } };
};

export function errorStatus(error: unknown): number | undefined {
  const e = (error ?? {}) as ErrorLike;
  const s = e.response?.status ?? e.status;
  return typeof s === 'number' ? s : undefined;
}

export function describeApiError(error: unknown, strings: UiStrings = getUiStrings()): ErrorCopy {
  switch (errorStatus(error)) {
    case 401:
      return { title: strings.signedOutTitle, message: strings.signedOutMessage, retry: false };
    case 403:
      return { title: strings.forbiddenTitle, message: strings.forbiddenMessage, retry: false };
    case 404:
      return { title: strings.notFoundTitle, message: strings.notFoundMessage, retry: false };
  }
  const serverMessage = ((error ?? {}) as ErrorLike).response?.data?.message;
  return typeof serverMessage === 'string' && serverMessage.trim()
    ? { message: serverMessage, retry: true }
    : { retry: true };
}
