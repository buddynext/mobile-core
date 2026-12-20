/**
 * Time in the SITE's timezone, anchored to the SERVER's clock (the timestamp standard:
 * UTC on the wire, the owner's WordPress timezone on screen, the device clock never trusted).
 *
 * The zone comes from the config `time` block: `site_timezone` (a WordPress timezone string)
 * when set, else the bare `gmt_offset` in hours. A bare offset is applied by shifting the
 * instant and formatting in UTC, which works on every JS engine; `Intl` offset zones do not.
 */

import type { AppTime } from '../config/configStore';

type SiteTime = Pick<AppTime, 'site_timezone' | 'gmt_offset'>;

/** Format a UTC instant as the site's wall clock. Returns '' for an unparsable instant. */
export function formatInSiteZone(
  utcIso: string | null | undefined,
  time: SiteTime | null,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' },
  locale?: string
): string {
  // new Date(null) is the epoch, so only a string is a candidate.
  const instant = new Date(typeof utcIso === 'string' ? utcIso : NaN);
  if (Number.isNaN(instant.getTime())) {
    return '';
  }
  if (time?.site_timezone) {
    try {
      return new Intl.DateTimeFormat(locale, { ...options, timeZone: time.site_timezone }).format(instant);
    } catch {
      // An unknown zone name on this engine: fall through to the offset.
    }
  }
  const shifted = new Date(instant.getTime() + Math.round((time?.gmt_offset ?? 0) * 60) * 60_000);
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(shifted);
  } catch {
    return ''; // a locale tag or date this engine rejects
  }
}

/**
 * The server's "now", from the `server_utc` the config carried and how long ago (by the
 * device's monotonic-enough clock) it arrived. A device set to the wrong date cancels out:
 * only the elapsed time is read from it.
 */
export function serverNow(serverUtc: string | null | undefined, receivedAtMs: number, deviceNowMs: number = Date.now()): number {
  const anchor = typeof serverUtc === 'string' ? Date.parse(serverUtc) : NaN;
  return Number.isNaN(anchor) ? deviceNowMs : anchor + (deviceNowMs - receivedAtMs);
}

export interface Countdown {
  /** Milliseconds left; 0 once the target has passed. */
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  past: boolean;
}

/** Time left until `targetUtc`, measured from `nowMs` (pass `serverNow(...)`). */
export function countdown(targetUtc: string | null | undefined, nowMs: number): Countdown {
  const target = typeof targetUtc === 'string' ? Date.parse(targetUtc) : NaN;
  const left = Number.isNaN(target) || !Number.isFinite(nowMs) ? 0 : Math.max(0, target - nowMs);
  const seconds = Math.floor(left / 1000);
  return {
    totalMs: left,
    days: Math.floor(seconds / 86_400),
    hours: Math.floor((seconds % 86_400) / 3600),
    minutes: Math.floor((seconds % 3600) / 60),
    seconds: seconds % 60,
    past: left === 0,
  };
}

// CLDR firstDay by region. Monday is the default for every region not listed.
const SUNDAY = new Set(
  'AG AS BD BR BS BT BW BZ CA CN CO DM DO ET GT GU HK HN ID IL IN JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW'.split(
    ' '
  )
);
const SATURDAY = new Set('AE AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY'.split(' '));

/** First day of the week for a locale: 0 Sunday, 1 Monday, 6 Saturday. */
export function weekStart(locale: string): 0 | 1 | 6 {
  const region = locale.replace('_', '-').split('-').slice(1).find((part) => /^[A-Za-z]{2}$/.test(part));
  const code = region?.toUpperCase() ?? '';
  if (SUNDAY.has(code)) {
    return 0;
  }
  return SATURDAY.has(code) ? 6 : 1;
}
