/** The decision the error boundary renders: a thrown render error gets Retry and never its raw text. */
import { describeApiError } from './describeApiError';

it('a render error shows generic copy with Retry, not the exception text', () => {
  const copy = describeApiError(new TypeError("Cannot read properties of undefined (reading 'name')"));
  expect(copy).toEqual({ retry: true });
});

it('a 401 thrown into the boundary reads as signed out, without Retry', () => {
  expect(describeApiError({ response: { status: 401 } })).toMatchObject({ retry: false });
});
