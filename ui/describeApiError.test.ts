import { describeApiError, errorStatus } from './describeApiError';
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
  expect(describeApiError({ message: 'Request failed with status code 500', response: { status: 500, data: {} } })).toEqual({ retry: true });
  expect(describeApiError({ status: 404, code: 'rest_no_route', message: 'No route was found matching the URL and request method.' })).toEqual({
    title: s.notFoundTitle,
    message: s.notFoundMessage,
    retry: false,
  });
});

test('401 ignores the server text (it is technical)', () => {
  expect(describeApiError({ status: 401, message: 'rest_not_logged_in' })).toMatchObject({ message: s.signedOutMessage });
});
