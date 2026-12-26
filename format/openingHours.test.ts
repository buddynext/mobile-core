import { minutesOfDay, openNow, type OpeningHoursDay } from './openingHours';

const NY = 'America/New_York';
const week = (each: Partial<OpeningHoursDay>, thursday: Partial<OpeningHoursDay> = {}): OpeningHoursDay[] =>
  Array.from({ length: 7 }, (_, day) => ({ day, ...each, ...(day === 4 ? thursday : {}) }));
const night = { open_time: '06:00:00', close_time: '01:00:00' };
const office = { open_time: '09:00', close_time: '17:00' };

// 16 July 2026 is a Thursday; New York is four hours behind UTC.
it.each([
  ['past midnight span, afternoon', week(night), '18:00', { isOpen: true, closesAt: 60 }],
  ["past midnight span, 00:30 is yesterday's row", week(night), '04:30', { isOpen: true, closesAt: 60 }],
  ['past midnight span, 00:59', week(night), '04:59', { isOpen: true, closesAt: 60 }],
  ['past midnight span, shut at 01:00', week(night), '05:00', { isOpen: false, opensAt: 360 }],
  ['one minute before opening', week(night), '09:59', { isOpen: false, opensAt: 360 }],
  ['open at the opening minute', week(night), '10:00', { isOpen: true, closesAt: 60 }],
  ['office hours, inside', week(office), '18:00', { isOpen: true, closesAt: 1020 }],
  ['office hours, before', week(office), '12:00', { isOpen: false, opensAt: 540 }],
  ['office hours, after: the next day', week(office), '23:00', { isOpen: false, opensAt: 540 }],
  ['a closed day wins over its times', week(office, { is_closed: true }), '18:00', { isOpen: false, opensAt: 540 }],
  ['a 24 hour day wins over its times', week(office, { is_24h: true }), '07:00', { isOpen: true }],
  ['times that cannot be read', week({ open_time: 'nonsense', close_time: '' }), '18:00', { isOpen: false }],
  ['equal times are no opening', week({ open_time: '00:00', close_time: '00:00' }), '18:00', { isOpen: false }],
  ['closed all week', week({ ...office, is_closed: true }), '18:00', { isOpen: false }],
])('%s', (_name, days, utc, want) => {
  expect(openNow(days, [NY], new Date(`2026-07-16T${utc}:00Z`))).toEqual({ timezone: NY, ...want });
});

it('says nothing without hours, without a zone, or with a zone nobody knows', () => {
  const now = new Date('2026-07-16T18:00:00Z');
  expect(openNow([], [NY], now)).toBeNull();
  expect(openNow(null, [NY], now)).toBeNull();
  expect(openNow(week(office), [null, '', undefined], now)).toBeNull();
  expect(openNow(week(office), ['Mars/Olympus_Mons'], now)).toBeNull();
});

it('takes the first zone given; a bare UTC only when there is no other', () => {
  const zone = (...zones: (string | null)[]) => openNow(week(office), zones, new Date('2026-07-16T18:00:00Z'))?.timezone;
  expect(zone(null, 'UTC', 'Asia/Kolkata')).toBe('Asia/Kolkata');
  expect(zone(NY, 'Asia/Kolkata')).toBe(NY);
  expect(zone('UTC')).toBe('UTC');
});

it('reads a time of day', () => {
  expect([minutesOfDay('06:30'), minutesOfDay('24:00:00'), minutesOfDay('25:00'), minutesOfDay('6'), minutesOfDay(null)]).toEqual([390, 1440, null, null, null]);
});
