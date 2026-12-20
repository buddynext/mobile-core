import { countdown, formatInSiteZone, serverNow, weekStart } from './siteTime';

const OPTS: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };

describe('formatInSiteZone', () => {
  it('uses the named zone: Asia/Kolkata is a half-hour zone', () => {
    const time = { site_timezone: 'Asia/Kolkata', gmt_offset: 0 };
    expect(formatInSiteZone('2026-12-20T10:00:00Z', time, OPTS, 'en-GB')).toBe('15:30');
  });

  it('follows DST in the named zone', () => {
    const time = { site_timezone: 'America/New_York', gmt_offset: -5 };
    expect(formatInSiteZone('2026-03-08T06:59:00Z', time, OPTS, 'en-GB')).toBe('01:59');
    expect(formatInSiteZone('2026-03-08T07:00:00Z', time, OPTS, 'en-GB')).toBe('03:00');
  });

  it('uses a bare gmt_offset of 5.5 when there is no zone name', () => {
    expect(formatInSiteZone('2026-12-20T10:00:00Z', { site_timezone: '', gmt_offset: 5.5 }, OPTS, 'en-GB')).toBe('15:30');
  });

  it('falls back to the offset when the engine does not know the zone', () => {
    expect(formatInSiteZone('2026-12-20T10:00:00Z', { site_timezone: 'Mars/Olympus', gmt_offset: 1 }, OPTS, 'en-GB')).toBe(
      '11:00'
    );
  });

  it('is UTC when config has not loaded, and empty for a junk instant', () => {
    expect(formatInSiteZone('2026-12-20T10:00:00Z', null, OPTS, 'en-GB')).toBe('10:00');
    expect(formatInSiteZone('nope', null)).toBe('');
  });
});

describe('server clock', () => {
  it('a device clock set a year wrong does not move the countdown', () => {
    const receivedAt = Date.parse('2025-01-01T00:00:00Z'); // the device thinks it is 2025
    const now = serverNow('2026-12-20T10:00:00Z', receivedAt, receivedAt + 90_000);
    expect(new Date(now).toISOString()).toBe('2026-12-20T10:01:30.000Z');
    expect(countdown('2026-12-21T11:02:31Z', now)).toEqual({
      totalMs: 90_061_000,
      days: 1,
      hours: 1,
      minutes: 1,
      seconds: 1,
      past: false,
    });
  });

  it('a past target is zero and past', () => {
    expect(countdown('2026-01-01T00:00:00Z', Date.parse('2026-12-20T00:00:00Z'))).toMatchObject({ totalMs: 0, past: true });
  });

  it('an unparsable server time falls back to the device clock', () => {
    expect(serverNow('', 0, 1234)).toBe(1234);
  });
});

describe('weekStart', () => {
  it.each([
    ['en-US', 0],
    ['de-DE', 1],
    ['ar-SA', 0],
    ['ar-EG', 6],
    ['en_GB', 1],
    ['zh-Hant-TW', 0],
    ['fr', 1],
  ])('%s -> %i', (locale, day) => {
    expect(weekStart(locale)).toBe(day);
  });
});

describe('total over missing input', () => {
  it('formatInSiteZone, serverNow and countdown never throw on null/undefined/garbage', () => {
    for (const bad of [undefined, null, '', 'garbage']) {
      expect(formatInSiteZone(bad, null)).toBe('');
      expect(serverNow(bad, 0, 5)).toBe(5);
      expect(countdown(bad, 1000)).toMatchObject({ totalMs: 0, past: true });
    }
    expect(countdown('2026-01-01T00:00:00Z', NaN).past).toBe(true);
  });
});
