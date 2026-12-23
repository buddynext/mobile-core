import { isTerminalStatus, nextRetryDelay, retryAfterMs } from './backoff';

describe('nextRetryDelay', () => {
  const top = { random: () => 1 };
  it('doubles from the base and caps', () => {
    expect([1, 2, 3, 4, 5].map((n) => nextRetryDelay(n, top))).toEqual([2000, 4000, 8000, 16000, 32000]);
    expect(nextRetryDelay(30, top)).toBe(300000);
  });
  it('jitters within the top half', () => {
    expect(nextRetryDelay(3, { random: () => 0 })).toBe(4000);
    expect(nextRetryDelay(3, { random: () => 0.5 })).toBe(6000);
  });
});

describe('isTerminalStatus', () => {
  it.each([400, 401, 403, 404, 410, 413, 422])('%i is terminal', (status) => {
    expect(isTerminalStatus(status)).toBe(true);
  });
  it.each([undefined, 408, 409, 429, 500, 502, 503])('%s is retried or handled', (status) => {
    expect(isTerminalStatus(status)).toBe(false);
  });
});

describe('retryAfterMs', () => {
  const of = (response: unknown) => retryAfterMs({ response });
  it('reads the body, else the header, on a 429 only', () => {
    expect(of({ status: 429, data: { data: { retry_after: 70464 } } })).toBe(70_464_000);
    expect(of({ status: 429, headers: { 'retry-after': '30' }, data: {} })).toBe(30_000);
    expect(of({ status: 503, headers: { 'retry-after': '3600' } })).toBe(0);
  });
  it('is 0 when the site does not say, or says it in another form', () => {
    for (const r of [undefined, { status: 429 }, { status: 429, headers: { 'retry-after': 'Wed, 23 Dec 2026 12:00:00 GMT' } }, { status: 429, data: { data: { retry_after: -5 } } }]) {
      expect(of(r)).toBe(0);
    }
  });
});
