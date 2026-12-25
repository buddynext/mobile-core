/** Render-free: state and effects are kept by the fake below, so one call is one render. */
let mockCovered = true;
let mockCleanup: (() => void) | undefined;

jest.mock('react', () => ({
  useState: () => [mockCovered, (next: boolean) => (mockCovered = next)],
  useEffect: (fn: () => (() => void) | undefined) => {
    mockCleanup?.();
    mockCleanup = fn();
  },
}));

import { useStartCover } from './useStartCover';

beforeEach(() => {
  jest.useFakeTimers();
  mockCovered = true;
  mockCleanup = undefined;
});
afterEach(() => jest.useRealTimers());

it('stays while the app moves, however long that takes', () => {
  expect(useStartCover(true)).toBe(true);
  jest.advanceTimersByTime(60_000);
  expect(useStartCover(true)).toBe(true);
});

it('stays a moment after the move, so the new page is drawn first', () => {
  useStartCover(false);
  jest.advanceTimersByTime(50);
  expect(mockCovered).toBe(true);
  jest.advanceTimersByTime(100);
  expect(mockCovered).toBe(false);
});

it('a second move in that moment keeps it', () => {
  useStartCover(false);
  jest.advanceTimersByTime(50);
  useStartCover(true);
  jest.advanceTimersByTime(1000);
  expect(mockCovered).toBe(true);
});

it('once gone it never comes back: a later sign-out has no splash', () => {
  mockCovered = false;
  expect(useStartCover(true)).toBe(false);
  jest.advanceTimersByTime(1000);
  expect(mockCovered).toBe(false);
});
