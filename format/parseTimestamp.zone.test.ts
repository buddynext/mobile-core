/** Zone-less server times are UTC, whatever the device timezone is (jest.config.js sets TZ=America/Los_Angeles). */
import { parseTimestamp } from './relativeTime';

const UTC = Date.UTC(2026, 7, 31, 21, 0, 0);

it('runs with a non-UTC device timezone', () => {
  expect(new Date(2026, 7, 31, 21, 0, 0).getTime()).not.toBe(UTC);
});

it.each([
  ['zone-less T-form (mysql_to_rfc3339)', '2026-08-31T21:00:00', UTC],
  ['space form', '2026-08-31 21:00:00', UTC],
  ['Z', '2026-08-31T21:00:00Z', UTC],
  ['+05:30 offset keeps its zone', '2026-08-31T21:00:00+05:30', UTC - (5 * 60 + 30) * 60_000],
  ['fractional seconds, zone-less', '2026-08-31T21:00:00.250', UTC + 250],
  ['fractional seconds, space form', '2026-08-31 21:00:00.250', UTC + 250],
  ['date-only stays UTC midnight', '2026-08-31', Date.UTC(2026, 7, 31)],
])('%s', (_name, input, expected) => {
  expect(parseTimestamp(input)).toBe(expected);
});
