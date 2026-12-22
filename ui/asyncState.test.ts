/**
 * selectAsyncState — the six states and the precedence between them.
 *
 * The two tests that encode real shipped bugs: offline-with-cache must NOT hide content
 * (stale, not a blank offline screen), and offline-without-cache must NOT read as an error
 * (a doomed "try again" while the radio is off).
 */

import { isGone, resolveStaleBar, selectAsyncState, setStaleBarDefault, type AsyncInputs } from './asyncState';

const inputs = (over: Partial<AsyncInputs>): AsyncInputs => ({
  status: 'pending',
  hasData: false,
  isEmpty: false,
  isOffline: false,
  ...over,
});

describe('the happy path', () => {
  it('loading before any data arrives', () => {
    expect(selectAsyncState(inputs({ status: 'pending' }))).toBe('loading');
  });

  it('ready once data is in hand', () => {
    expect(selectAsyncState(inputs({ status: 'success', hasData: true }))).toBe('ready');
  });

  it('empty only when loaded AND zero items', () => {
    expect(selectAsyncState(inputs({ status: 'success', hasData: true, isEmpty: true }))).toBe(
      'empty'
    );
  });
});

describe('offline is not error', () => {
  it('offline with nothing cached is OFFLINE, not error', () => {
    // The shipped bug: same red error screen with a retry that cannot work while offline.
    expect(selectAsyncState(inputs({ isOffline: true }))).toBe('offline');
  });

  it('a genuine failure with nothing cached is ERROR', () => {
    expect(selectAsyncState(inputs({ status: 'error' }))).toBe('error');
  });

  it('an error while offline still reads as OFFLINE (the actionable cause)', () => {
    // If both are true with no data, offline is the useful message — reconnecting fixes it.
    expect(selectAsyncState(inputs({ status: 'error', isOffline: true }))).toBe('offline');
  });
});

describe('content wins over connectivity', () => {
  it('offline WITH cached data shows it as stale, never a blank offline screen', () => {
    // UX.md §9: never hide content because we are offline.
    expect(selectAsyncState(inputs({ status: 'success', hasData: true, isOffline: true }))).toBe(
      'stale'
    );
  });

  it('stale beats empty — cached data under an offline bar, even if a refetch would be empty', () => {
    expect(
      selectAsyncState(inputs({ status: 'success', hasData: true, isEmpty: true, isOffline: true }))
    ).toBe('stale');
  });

  it('renders cached data even mid-error (background refetch failed)', () => {
    // Have data, a background refetch errored, online: keep showing what we have.
    expect(selectAsyncState(inputs({ status: 'error', hasData: true }))).toBe('ready');
  });
});

describe('resolveStaleBar', () => {
  afterEach(() => setStaleBarDefault(true));
  it('draws the bar by default, so apps that do nothing are unchanged', () => {
    expect(resolveStaleBar(undefined)).toBe(true);
  });
  it('the kit default turns it off for every boundary', () => {
    setStaleBarDefault(false);
    expect(resolveStaleBar(undefined)).toBe(false);
  });
  it('the prop beats the kit default in both directions', () => {
    setStaleBarDefault(false);
    expect(resolveStaleBar(true)).toBe(true);
    setStaleBarDefault(true);
    expect(resolveStaleBar(false)).toBe(false);
  });
});

describe('an item the site removed', () => {
  const failed = (status: number, code: string) => ({ status: 'error', error: { status, code, message: '' } });

  it('is gone on a detail screen, whatever was saved', () => {
    expect(isGone(failed(404, 'bn_post_not_found'), 'error')).toBe(true);
  });

  it('is not gone when the plugin is off, the server fails, access is refused or the read worked', () => {
    expect(isGone(failed(404, 'rest_no_route'), 'error')).toBe(false);
    expect(isGone(failed(500, 'server'), 'error')).toBe(false);
    expect(isGone(failed(403, 'forbidden'), 'error')).toBe(false);
    expect(isGone({ status: 'error', error: new Error('Network Error') }, 'error')).toBe(false);
    expect(isGone({ status: 'success', error: null }, 'error')).toBe(false);
  });

  it('keeps the rows of a list', () => {
    expect(isGone(failed(404, 'bn_post_not_found'), 'empty')).toBe(false);
  });
});
