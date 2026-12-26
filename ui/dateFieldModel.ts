/** Calendar dates as 'YYYY-MM-DD' text, never a Date with a clock: a birthday has no timezone. */

export function parseDate(value: unknown): { y: number; m: number; d: number } | null {
  const match = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return match ? { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) } : null;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** 31 February becomes the last day of February. */
export function formatDate(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(Math.min(d, daysInMonth(y, m))).padStart(2, '0')}`;
}

function show(locale: string, options: Intl.DateTimeFormatOptions, date: Date): string {
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' }).format(date); // a locale tag this engine rejects
  }
}

/** '2026-03-05' as "5 Mar 2026" in the app's language; anything that is not a date comes back as it is. */
export function dateText(value: string, locale: string): string {
  const p = parseDate(value);
  return p ? show(locale, { day: 'numeric', month: 'short', year: 'numeric' }, new Date(Date.UTC(p.y, p.m - 1, p.d))) : value;
}

/** A month of birth in words: "June 1990". */
export function birthText(year: number, month: number, locale: string): string {
  return show(locale, { month: 'long', year: 'numeric' }, new Date(Date.UTC(year, month - 1, 1)));
}

export function monthText(month: number, locale: string): string {
  return show(locale, { month: 'short' }, new Date(Date.UTC(2000, month - 1, 1)));
}
