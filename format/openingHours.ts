/**
 * Is a place open now, by the clock of ITS timezone, never the phone's. A span may run past midnight
 * (18:00 to 01:00), so just after midnight yesterday's row decides. A day's flags win over its times.
 * No hours, no zone, or a zone this engine cannot read: null, so the caller says nothing.
 */

export interface OpeningHoursDay {
  /** 0 is Sunday. */
  day: number;
  /** "18:00" or "18:00:00". */
  open_time?: string | null;
  close_time?: string | null;
  is_closed?: boolean;
  is_24h?: boolean;
  timezone?: string | null;
}

export interface OpenNow {
  isOpen: boolean;
  timezone: string;
  /** Minutes after midnight there. Only while open; left out for a 24 hour day. */
  closesAt?: number;
  /** Minutes after midnight there. Only while closed; left out when no day of the week opens. */
  opensAt?: number;
}

/** "06:30" or "06:30:00" as 390. Null for anything else. */
export function minutesOfDay(value: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value?.trim() ?? '');
  if (!m || Number(m[1]) > 24 || Number(m[2]) > 59) {
    return null;
  }
  return Number(m[1]) * 60 + Number(m[2]);
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function clockIn(timezone: string, now: Date): { day: number; minutes: number } | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour12: false, weekday: 'short', hour: '2-digit', minute: '2-digit' }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const day = WEEKDAYS.indexOf(get('weekday'));
    // Some engines write midnight as 24.
    const minutes = (Number(get('hour')) % 24) * 60 + Number(get('minute'));
    return day < 0 || Number.isNaN(minutes) ? null : { day, minutes };
  } catch {
    return null;
  }
}

/**
 * `zones`: where the place's timezone may be, best first, the site's own last. A bare "UTC" is what the
 * site stores for a place without a zone of its own, so a real zone further on wins over it.
 */
export function openNow(week: OpeningHoursDay[] | null | undefined, zones: (string | null | undefined)[], now: Date): OpenNow | null {
  const given = zones.filter((zone): zone is string => !!zone);
  const timezone = given.find((zone) => zone !== 'UTC') ?? given[0];
  const clock = timezone && week?.length ? clockIn(timezone, now) : null;
  if (!timezone || !week || !clock) {
    return null;
  }

  const span = (day: number) => {
    const row = week.find((r) => r.day === day % 7);
    const open = minutesOfDay(row?.open_time);
    const close = minutesOfDay(row?.close_time);
    return { shut: !row || !!row.is_closed, allDay: !!row?.is_24h, open, close };
  };

  const yesterday = span(clock.day + 6);
  if (!yesterday.shut && !yesterday.allDay && yesterday.open !== null && yesterday.close !== null && yesterday.close < yesterday.open && clock.minutes < yesterday.close) {
    return { isOpen: true, timezone, closesAt: yesterday.close };
  }

  const today = span(clock.day);
  if (!today.shut && today.allDay) {
    return { isOpen: true, timezone };
  }
  // Equal times are no opening: a full day has its own flag.
  if (!today.shut && today.open !== null && today.close !== null && today.open !== today.close) {
    if (clock.minutes < today.open) {
      return { isOpen: false, timezone, opensAt: today.open };
    }
    if (today.close < today.open || clock.minutes < today.close) {
      return { isOpen: true, timezone, closesAt: today.close };
    }
  }

  for (let ahead = 1; ahead <= 7; ahead++) {
    const next = span(clock.day + ahead);
    if (!next.shut && next.allDay) {
      return { isOpen: false, timezone, opensAt: 0 };
    }
    if (!next.shut && next.open !== null && next.open !== next.close) {
      return { isOpen: false, timezone, opensAt: next.open };
    }
  }
  return { isOpen: false, timezone };
}
