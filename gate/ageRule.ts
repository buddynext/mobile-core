/**
 * The age rule: 16 or older, in every app. Pure, so each case is tested in node; `AgeGate` (`/ui`) draws it.
 *
 * What is kept is one word, and for a refusal its day: "passed" or "refused:2026-12-26". Never a birth date.
 */

export const MIN_AGE = 16;

export type AgeAnswer = 'passed' | 'refused';

/** True when someone born in `month` (1-12) of `year` is surely old enough. In the birthday month itself: not yet, the day is not asked. */
export function oldEnough(year: number, month: number, now: Date = new Date()): boolean {
  const years = now.getFullYear() - year;
  return years > MIN_AGE || (years === MIN_AGE && now.getMonth() + 1 > month);
}

/** A month and year someone alive can be born in. */
export function validBirth(year: number, month: number, now: Date = new Date()): boolean {
  const past = year < now.getFullYear() || (year === now.getFullYear() && month <= now.getMonth() + 1);
  return Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12 && year >= 1900 && past;
}

/**
 * Which field of a half-typed answer can never become a valid birth, so the form says why Continue stays off.
 * Null while the answer may still be fine: an empty field, or a year not yet four digits.
 */
export function birthProblem(month: string, year: string, now: Date = new Date()): 'month' | 'year' | 'future' | null {
  const m = Number(month);
  if (month !== '' && !(m >= 1 && m <= 12)) return 'month';
  if (year.length !== 4) return null;
  const y = Number(year);
  if (y < 1900 || y > now.getFullYear()) return 'year';
  return month !== '' && !validBirth(y, m, now) ? 'future' : null;
}

/** What the phone's age range says. Null when it does not settle it, for example after the region changed the ages asked for. */
export function answerFromRange(range: { lowerBound?: number | null; upperBound?: number | null } | null | undefined): AgeAnswer | null {
  const lower = range?.lowerBound ?? null;
  const upper = range?.upperBound ?? null;
  if (lower !== null && lower >= MIN_AGE) return 'passed';
  return upper !== null && upper <= MIN_AGE ? 'refused' : null;
}

/** Below iOS 26 the module answers "18 or older" for everyone, so there its answer must not count. */
export function phoneKnowsAge(os: string, version: string | number): boolean {
  return os === 'ios' && parseInt(String(version), 10) >= 26;
}

/** The phone may stay silent (its age sheet closed itself on a phone without an account): after this long the member can go on without it. */
export const PHONE_PATIENCE_MS = 10_000;

/** Waits for `asked`, however long it takes, and calls `onSlow` once when it has not ended after `ms`. */
export async function whileSlow<T>(asked: Promise<T>, onSlow: () => void, ms = PHONE_PATIENCE_MS): Promise<T> {
  const timer = setTimeout(onSlow, ms);
  try {
    return await asked;
  } finally {
    clearTimeout(timer);
  }
}

export function storedAnswer(answer: AgeAnswer, now: Date = new Date()): string {
  return answer === 'passed' ? answer : `refused:${now.toISOString().slice(0, 10)}`;
}

/** A refusal ends after 12 months. One without a day comes from an older rule with a higher age: asked again. */
export function readAnswer(stored: string | null | undefined, now: Date = new Date()): AgeAnswer | null {
  if (stored === 'passed') return 'passed';
  const day = /^refused:(\d{4})(-\d{2}-\d{2})$/.exec(stored ?? '');
  return day && now.toISOString().slice(0, 10) < `${Number(day[1]) + 1}${day[2]}` ? 'refused' : null;
}
