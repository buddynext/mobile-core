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
