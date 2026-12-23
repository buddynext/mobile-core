/**
 * describeApiError — turn a failed request into ErrorState copy.
 *
 * Pure (no react-native) so it is unit-tested and usable outside components. It is the
 * default `describeError` of AsyncBoundary. Reads the HTTP status from an axios-style
 * error (`error.response.status`) or a fetch-style one (`error.status`).
 * - 401: fixed copy, no Retry.
 * - 403, 404 (not rest_no_route): fixed title; the server's reason when it gave one ("This space is
 *   private."), else fixed copy; no Retry (retrying cannot fix them). A rest_no_route 404 is an error with Retry.
 * - rest_no_route 404, a crashed site (internal_server_error), or a 5xx with no message: friendly `featureUnavailable` copy with Retry, never server text.
 * - anything else: the server's message when it gave one, with Retry.
 *
 * The server's message is `response.data.message` (raw axios error) or `message` (an
 * app client that normalizes errors to { status, message }). A raw axios error's own
 * `message` ("Request failed with status code 500", "Network Error") is never shown, and
 * neither is WordPress's rest_no_route text (an older plugin without the route).
 */

import { getUiStrings, type UiStrings } from './uiStrings';

export interface ErrorCopy {
  title?: string;
  message?: string;
  retry?: boolean;
}

type ErrorLike = {
  status?: unknown;
  code?: unknown;
  message?: unknown;
  response?: { status?: unknown; data?: { message?: unknown; code?: unknown } };
};

/**
 * A 404 that means the object (or a list's owner) does not exist: not a retryable failure.
 * WordPress's `rest_no_route` 404 means the route itself is missing (plugin or module absent),
 * so it stays an error with Retry. The code is read from the body or a normalized client error.
 */
export function isNotFound(error: unknown): boolean {
  const e = (error ?? {}) as ErrorLike & { response?: { data?: { code?: unknown } } };
  return errorStatus(error) === 404 && (e.response?.data?.code ?? e.code) !== 'rest_no_route';
}

function isRouteMissing(error: unknown): boolean {
  const e = (error ?? {}) as ErrorLike;
  return errorStatus(error) === 404 && (e.response?.data?.code ?? e.code) === 'rest_no_route';
}

export function errorStatus(error: unknown): number | undefined {
  const e = (error ?? {}) as ErrorLike;
  const s = e.response?.status ?? e.status;
  // 0 is XHR/fetch wrappers' "no answer" (network drop): same as no status at all.
  return typeof s === 'number' && s > 0 ? s : undefined;
}

/** The server's own explanation, or undefined when there is none worth showing. */
export function serverMessage(error: unknown): string | undefined {
  const e = (error ?? {}) as ErrorLike;
  const code = e.response?.data?.code ?? e.code;
  // When PHP crashes, WordPress sends internal_server_error with a piece of HTML as the message.
  if (code === 'rest_no_route' || code === 'internal_server_error') return undefined;
  // Raw axios error: only the body's message is the server's; e.message is axios's own.
  const m = e.response ? e.response.data?.message : errorStatus(error) !== undefined ? e.message : undefined;
  return typeof m === 'string' && m.trim() ? m.trim() : undefined;
}

/**
 * What to show under a form whose submit threw: the site's own sentence, or the text of an Error the app threw
 * itself. Undefined for a failed request without one: axios's "Request failed with status code 403" is never shown.
 */
export function thrownMessage(error: unknown): string | undefined {
  const own = error instanceof Error && !('isAxiosError' in error) && !('response' in error) && errorStatus(error) === undefined;
  return serverMessage(error) ?? (own ? error.message.trim() || undefined : undefined);
}

export function describeApiError(error: unknown, strings: UiStrings = getUiStrings()): ErrorCopy {
  const message = serverMessage(error);
  switch (errorStatus(error)) {
    case 401:
      return { title: strings.signedOutTitle, message: strings.signedOutMessage, retry: false };
    case 403:
      return { title: strings.forbiddenTitle, message: message ?? strings.forbiddenMessage, retry: false };
    case 404:
      if (isNotFound(error)) {
        return { title: strings.notFoundTitle, message: message ?? strings.notFoundMessage, retry: false };
      }
  }
  const status = errorStatus(error);
  if (isRouteMissing(error) || (!message && status !== undefined && status >= 500)) {
    return { message: strings.featureUnavailable, retry: true };
  }
  return message ? { message, retry: true } : { retry: true };
}
