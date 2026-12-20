/**
 * relativeTime — the feed clock, deterministic because now is passed in.
 */

import { parseTimestamp, relativeTime } from './relativeTime';

// A fixed "now": 2026-07-16 12:00:00 UTC.
const NOW = Date.UTC(2026, 6, 16, 12, 0, 0);
const ago = (ms: number) => NOW - ms;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('the social-feed scale', () => {
  it('sub-minute is "now"', () => {
    expect(relativeTime(ago(0), NOW)).toBe('now');
    expect(relativeTime(ago(30_000), NOW)).toBe('now');
  });

  it('minutes', () => {
    expect(relativeTime(ago(5 * MIN), NOW)).toBe('5m');
    expect(relativeTime(ago(59 * MIN), NOW)).toBe('59m');
  });

  it('hours', () => {
    expect(relativeTime(ago(1 * HOUR), NOW)).toBe('1h');
    expect(relativeTime(ago(23 * HOUR), NOW)).toBe('23h');
  });

  it('days', () => {
    expect(relativeTime(ago(1 * DAY), NOW)).toBe('1d');
    expect(relativeTime(ago(6 * DAY), NOW)).toBe('6d');
  });

  it('older than a week is a calendar date, no year when it is this year', () => {
    expect(relativeTime(Date.UTC(2026, 6, 4, 9, 0, 0), NOW)).toBe('Jul 4');
  });

  it('includes the year when it differs from now', () => {
    expect(relativeTime(Date.UTC(2025, 11, 25, 9, 0, 0), NOW)).toBe('Dec 25, 2025');
  });

  it('renders the calendar date in the site timezone via the offset', () => {
    // 01:06 UTC on Jul 8 is still Jul 7 at a UTC-5 (-300 min) site offset.
    const earlyMorningUtc = Date.UTC(2026, 6, 8, 1, 6, 0);
    expect(relativeTime(earlyMorningUtc, NOW)).toBe('Jul 8'); // default: UTC
    expect(relativeTime(earlyMorningUtc, NOW, -300)).toBe('Jul 7'); // site tz UTC-5

    // 22:00 UTC on Jul 8 crosses forward to Jul 9 at a +5h site offset.
    const lateEveningUtc = Date.UTC(2026, 6, 8, 22, 0, 0);
    expect(relativeTime(lateEveningUtc, NOW, 5 * 60)).toBe('Jul 9');

    // The relative buckets are timezone-independent — the offset must not touch them.
    expect(relativeTime(ago(3 * HOUR), NOW, -300)).toBe('3h');
  });
});

describe('robustness', () => {
  it('clamps a future timestamp to "now" rather than showing negative', () => {
    // Phone clock ahead of the server; a "-3m" reads as a bug.
    expect(relativeTime(NOW + 3 * MIN, NOW)).toBe('now');
  });

  it('parses a MySQL datetime as UTC (engine-independent)', () => {
    // The exact shape WordPress stores. Space-separated, treated as UTC.
    expect(parseTimestamp('2026-07-16 11:00:00')).toBe(Date.UTC(2026, 6, 16, 11, 0, 0));
    expect(relativeTime('2026-07-16 11:00:00', NOW)).toBe('1h');
  });

  it('accepts ISO 8601 and epoch ms', () => {
    expect(parseTimestamp('2026-07-16T11:00:00Z')).toBe(Date.UTC(2026, 6, 16, 11, 0, 0));
    expect(parseTimestamp(NOW)).toBe(NOW);
  });

  it('returns empty string for an unparseable timestamp rather than NaN', () => {
    expect(relativeTime('not a date', NOW)).toBe('');
    expect(parseTimestamp('garbage')).toBeNull();
  });
});

describe('translated through the kit i18n runtime', () => {
  jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'es', languageCode: 'es' }] }), { virtual: true });
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createI18n } = require('../i18n') as typeof import('../i18n');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ui = require('../ui/uiStrings') as typeof import('../ui/uiStrings');

  afterEach(() => {
    ui.setUiLocale(null);
    ui.setUiPlural(null);
    ui.setUiStrings({ timeNow: 'now', timeMinutes: '{count}m', timeHours: '{count}h', timeDays: '{count}d' });
  });

  const es = {
    ui: {
      timeNow: 'ahora',
      timeMinutes: '{{count}} min',
      timeHours: '{{count}} h',
      timeDays_one: '{{count}} día',
      timeDays_other: '{{count}} días',
    },
  };

  it('an es overlay translates now, minutes, hours', () => {
    createI18n({ resources: { en: {}, es } });
    expect(relativeTime(ago(0), NOW)).toBe('ahora');
    expect(relativeTime(ago(5 * MIN), NOW)).toBe('5 min');
    expect(relativeTime(ago(3 * HOUR), NOW)).toBe('3 h');
  });

  it('uses plural forms where the catalog has them', () => {
    createI18n({ resources: { en: {}, es } });
    expect(relativeTime(ago(1 * DAY), NOW)).toBe('1 día');
    expect(relativeTime(ago(4 * DAY), NOW)).toBe('4 días');
  });

  it('the date follows the app locale, in the site timezone', () => {
    createI18n({ resources: { en: {}, es } });
    expect(relativeTime(Date.UTC(2026, 6, 4, 9, 0, 0), NOW)).toBe('4 jul');
    expect(relativeTime(Date.UTC(2025, 11, 25, 9, 0, 0), NOW)).toBe('25 dic 2025');
    expect(relativeTime(Date.UTC(2026, 6, 8, 1, 6, 0), NOW, -300)).toBe('7 jul');
  });

  it('keeps English without a runtime and ignores a bad locale tag', () => {
    expect(relativeTime(ago(5 * MIN), NOW)).toBe('5m');
    expect(relativeTime(Date.UTC(2026, 6, 4, 9, 0, 0), NOW, 0, 'not_a_locale!!')).toBe('Jul 4');
  });
});

describe('total over a partial row', () => {
  it.each([undefined, null, '', '   ', 'garbage', NaN, {}, []])('%p gives an empty label, never a throw', (bad) => {
    expect(parseTimestamp(bad as never)).toBeNull();
    expect(relativeTime(bad as never, NOW)).toBe('');
  });

  it('a non-finite now gives an empty label', () => {
    expect(relativeTime(NOW, NaN)).toBe('');
  });
});
