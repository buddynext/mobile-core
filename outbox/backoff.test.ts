import { isTerminalStatus, nextRetryDelay } from './backoff';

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
