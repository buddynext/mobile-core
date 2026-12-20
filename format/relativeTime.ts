/**
 * Relative time for feed timestamps — pure, so "now" is an argument, not a global.
 *
 * `Date.now()` inside a formatter makes it untestable and non-deterministic; passing the
 * current time in keeps it a pure function of its inputs. The component reads the clock
 * once and passes it down.
 *
 * The scale is the social-feed convention (X/Instagram): seconds -> "now", minutes -> "5m",
 * hours -> "3h", days -> "4d", then a calendar date. No "ago" suffix — the column context
 * already says these are timestamps, and the shorter form scans faster in a dense list.
 *
 * Units and "now" come from uiStrings (translated through createI18n); the date uses the app's locale.
 *
 * The relative buckets are timezone-independent (elapsed time is absolute). The calendar-date
 * fallback is rendered in the SITE timezone (the owner's WP setting), not the device's — we're
 * self-hosted, not SaaS — via an optional `gmtOffsetMinutes` (0 = UTC, the default).
 */

import { getUiLocale, getUiStrings, uiCount } from '../ui/uiStrings';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;


/**
 * Parse a timestamp into epoch ms. Accepts an ISO 8601 string, a MySQL `Y-m-d H:i:s`
 * datetime (which WordPress stores and which `new Date()` treats inconsistently across
 * engines — so it is normalised to ISO UTC here), or an epoch-ms number.
 *
 * Returns null for anything unparseable; the caller shows nothing rather than "NaN".
 */
export function parseTimestamp(input: string | number | null | undefined): number | null {
  if (typeof input === 'number') {
    return Number.isFinite(input) ? input : null;
  }
  // A partial row (missing field, null, an object) is not a time: '' upstream, never a throw.
  if (typeof input !== 'string') {
    return null;
  }

  const value = input.trim();

  // Zone-less "2026-07-16 12:34:56" (MySQL) or "2026-07-16T12:34:56[.fff]" (WordPress mysql_to_rfc3339)
  // is UTC. Without this, Date.parse reads the T-form as device-local, and Hermes and V8 disagree
  // on the space form. Z / offset strings keep their zone; date-only "2026-07-16" is left to
  // Date.parse (UTC midnight per ECMAScript).
  const zoneless = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d+)?)$/.exec(value);
  const iso = zoneless ? `${zoneless[1]}T${zoneless[2]}Z` : value;

  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Format `when` relative to `nowMs`.
 *
 * A future timestamp (clock skew between phone and server) clamps to "now" rather than
 * showing a negative — a "-3m" in the feed reads as a bug.
 */
export function relativeTime(when: string | number | null | undefined, nowMs: number, gmtOffsetMinutes = 0, locale?: string): string {
  const then = parseTimestamp(when);
  if (then === null || !Number.isFinite(nowMs)) {
    return '';
  }

  const delta = nowMs - then;

  // Future or sub-minute -> "now".
  if (delta < MINUTE) {
    return getUiStrings().timeNow;
  }
  if (delta < HOUR) {
    return uiCount('timeMinutes', Math.floor(delta / MINUTE));
  }
  if (delta < DAY) {
    return uiCount('timeHours', Math.floor(delta / HOUR));
  }
  if (delta < WEEK) {
    return uiCount('timeDays', Math.floor(delta / DAY));
  }

  // Older than a week -> a calendar date, in the SITE timezone. Shift the instant by the
  // site's UTC offset, then read UTC parts, so the wall-clock date is the community's — not
  // the device's, and not raw UTC (offset 0 leaves it at UTC, the default). Include the year
  // only if it differs from now (compared in the same shifted frame).
  const shift = gmtOffsetMinutes * 60_000;
  const date = new Date(then + shift);
  const now = new Date(nowMs + shift);
  const withYear = date.getUTCFullYear() !== now.getUTCFullYear();
  const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' };
  // The app's chosen language (from createI18n), never the device locale; English until one is set.
  try {
    return new Intl.DateTimeFormat(locale ?? getUiLocale() ?? 'en', options).format(date);
  } catch {
    try {
      return new Intl.DateTimeFormat('en', options).format(date); // a locale tag this engine rejects
    } catch {
      return ''; // a date beyond Date's range
    }
  }
}
