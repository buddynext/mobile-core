import { errorView } from './asyncState';
import { describeApiError, errorStatus, isNotFound, thrownMessage } from './describeApiError';
import { getUiStrings } from './uiStrings';

const s = getUiStrings();

test.each([
  [401, s.signedOutTitle],
  [403, s.forbiddenTitle],
  [404, s.notFoundTitle],
])('HTTP %i has fixed copy and no retry', (status, title) => {
  expect(describeApiError({ response: { status } })).toMatchObject({ title, retry: false });
});

test('fetch-style status is read too', () => {
  expect(errorStatus({ status: 404 })).toBe(404);
});

test('other errors show the server message with retry', () => {
  expect(describeApiError({ response: { status: 500, data: { message: 'Quota reached' } } })).toEqual({
    message: 'Quota reached',
    retry: true,
  });
});

test('network error with no status falls back to generic copy with retry', () => {
  expect(describeApiError(new Error('Network Error'))).toEqual({ retry: true });
  expect(describeApiError(undefined)).toEqual({ retry: true });
});

test('normalized client error ({ status, message }) shows the server text', () => {
  expect(describeApiError({ status: 500, message: 'Upload quota reached' })).toEqual({ message: 'Upload quota reached', retry: true });
});

test('403/404 keep the fixed title but show the server reason, still no retry', () => {
  expect(describeApiError({ status: 403, message: 'Only space admins can edit this.' })).toEqual({
    title: s.forbiddenTitle,
    message: 'Only space admins can edit this.',
    retry: false,
  });
  expect(describeApiError({ response: { status: 404, data: { message: 'This space is private.' } } })).toMatchObject({
    title: s.notFoundTitle,
    message: 'This space is private.',
  });
});

test('axios own message and rest_no_route are never shown', () => {
  expect(describeApiError({ message: 'Request failed with status code 500', response: { status: 500, data: {} } })).toEqual({ message: s.featureUnavailable, retry: true });
  expect(describeApiError({ status: 404, code: 'rest_no_route', message: 'No route was found matching the URL and request method.' })).toEqual({
    message: s.featureUnavailable,
    retry: true,
  });
});

test('rest_no_route 404 is an error with Retry, whether the code sits on the error or in the body', () => {
  expect(describeApiError({ response: { status: 404, data: { code: 'rest_no_route', message: 'No route was found' } } })).toEqual({ message: s.featureUnavailable, retry: true });
});

test('isNotFound: a 404 with any other code is not found; rest_no_route, 5xx and network errors are not', () => {
  expect(isNotFound({ response: { status: 404, data: { code: 'bn_not_found' } } })).toBe(true);
  expect(isNotFound({ status: 404 })).toBe(true);
  expect(isNotFound({ response: { status: 404, data: { code: 'rest_no_route' } } })).toBe(false);
  expect(isNotFound({ status: 404, code: 'rest_no_route' })).toBe(false);
  expect(isNotFound({ response: { status: 500 } })).toBe(false);
  expect(isNotFound(new Error('Network Error'))).toBe(false);
  expect(isNotFound(undefined)).toBe(false);
});

test('errorView: list screens map not-found to empty, detail screens and every other error stay errors', () => {
  const notFound = { response: { status: 404, data: { code: 'bn_not_found' } } };
  expect(errorView(notFound, 'empty')).toBe('empty');
  expect(errorView(notFound, 'error')).toBe('error');
  expect(errorView({ status: 404, code: 'rest_no_route' }, 'empty')).toBe('error');
  expect(errorView({ response: { status: 503 } }, 'empty')).toBe('error');
  expect(errorView(new Error('Network Error'), 'empty')).toBe('error');
});

test('401 ignores the server text (it is technical)', () => {
  expect(describeApiError({ status: 401, message: 'rest_not_logged_in' })).toMatchObject({ message: s.signedOutMessage });
});

describe('friendly copy instead of raw server text (1.12.1)', () => {
  const friendly = { message: s.featureUnavailable, retry: true };
  const raw = 'No route was found matching the URL and request method.';

  test('rest_no_route 404 (raw body) is friendly with Retry', () => {
    expect(describeApiError({ response: { status: 404, data: { code: 'rest_no_route', message: raw } } })).toEqual(friendly);
  });

  test('rest_no_route 404 (normalized client error) is friendly with Retry', () => {
    expect(describeApiError({ status: 404, code: 'rest_no_route', message: raw })).toEqual(friendly);
  });

  test('a crashed site sends HTML as its message: friendly, raw or normalized', () => {
    const crash = { code: 'internal_server_error', message: '<p>There has been a critical error on this website.</p>' };
    expect(describeApiError({ response: { status: 500, data: crash } })).toEqual(friendly);
    expect(describeApiError({ status: 500, ...crash })).toEqual(friendly);
  });

  test('5xx with no message is friendly with Retry', () => {
    expect(describeApiError({ response: { status: 502, data: {} } })).toEqual(friendly);
    expect(describeApiError({ status: 500 })).toEqual(friendly);
  });

  test('5xx with a real message still shows it', () => {
    expect(describeApiError({ response: { status: 500, data: { message: 'Quota reached' } } })).toEqual({ message: 'Quota reached', retry: true });
  });
});

describe('status 0 is no answer', () => {
  it('errorStatus reads 0 as no status, so a network drop is not a client error', () => {
    expect(errorStatus({ status: 0 })).toBeUndefined();
    expect(errorStatus({ response: { status: 0 } })).toBeUndefined();
    expect(describeApiError({ status: 0, message: 'Network Error' })).toEqual(describeApiError(undefined));
  });
});

describe('a form that was refused', () => {
  const failed = (over: object) => Object.assign(new Error('Request failed with status code 403'), { isAxiosError: true }, over);

  it("shows the site's sentence, never axios's own", () => {
    expect(thrownMessage(failed({ response: { status: 403, data: { message: 'Only an admin can rename this.' } } }))).toBe('Only an admin can rename this.');
    expect(thrownMessage(failed({ response: { status: 403 } }))).toBeUndefined();
    expect(thrownMessage(failed({ message: 'Network Error' }))).toBeUndefined();
  });

  it('shows what the app threw itself', () => {
    expect(thrownMessage(new Error('Type a name.'))).toBe('Type a name.');
    expect(thrownMessage({ status: 409, message: 'That name is taken.' })).toBe('That name is taken.');
    expect(thrownMessage(undefined)).toBeUndefined();
  });
});
