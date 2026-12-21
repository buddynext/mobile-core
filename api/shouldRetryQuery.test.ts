import { shouldRetryQuery } from './shouldRetryQuery';

const axiosErr = (status: number) => ({ response: { status } });

describe('shouldRetryQuery', () => {
  it('retries network errors and timeouts (no status) once', () => {
    expect(shouldRetryQuery(0, new Error('Network Error'))).toBe(true);
    expect(shouldRetryQuery(0, { code: 'ECONNABORTED' })).toBe(true);
    expect(shouldRetryQuery(0, undefined)).toBe(true);
  });
  it('treats status 0 (a network drop reported by XHR/fetch wrappers) as no answer, retried once', () => {
    expect(shouldRetryQuery(0, { status: 0, message: 'x' })).toBe(true);
    expect(shouldRetryQuery(0, axiosErr(0))).toBe(true);
    expect(shouldRetryQuery(1, { status: 0 })).toBe(false);
  });
  it('retries 408, 429 and 5xx once, axios or fetch shaped', () => {
    for (const s of [408, 429, 500, 502, 503, 504]) {
      expect(shouldRetryQuery(0, axiosErr(s))).toBe(true);
      expect(shouldRetryQuery(0, { status: s, message: 'x' })).toBe(true);
    }
  });
  it('never retries a definite 4xx answer', () => {
    for (const s of [400, 401, 403, 404, 405, 409, 410, 422]) {
      expect(shouldRetryQuery(0, axiosErr(s))).toBe(false);
      expect(shouldRetryQuery(0, { status: s })).toBe(false);
    }
  });
  it('retries at most once', () => {
    expect(shouldRetryQuery(1, axiosErr(503))).toBe(false);
    expect(shouldRetryQuery(1, new Error('Network Error'))).toBe(false);
  });
});
