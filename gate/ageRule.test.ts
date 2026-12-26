import { answerFromRange, oldEnough, phoneKnowsAge, readAnswer, storedAnswer, validBirth } from './ageRule';

const now = new Date(2026, 11, 26, 12);

it('lets in from the month after the 16th birthday', () => {
  expect(oldEnough(2010, 11, now)).toBe(true);
  expect(oldEnough(2010, 12, now)).toBe(false);
  expect(oldEnough(2011, 1, now)).toBe(false);
  expect(oldEnough(1990, 12, now)).toBe(true);
});

it('takes only a month and year someone can be born in', () => {
  expect(validBirth(2026, 12, now)).toBe(true);
  for (const [y, m] of [[2027, 1], [1899, 5], [1990, 0], [1990, 13], [NaN, 5]] as const) expect(validBirth(y, m, now)).toBe(false);
});

it.each([
  ['16 or older', { lowerBound: 16, upperBound: null }, 'passed'],
  ['older, a region with other ages', { lowerBound: 18, upperBound: null }, 'passed'],
  ['16 or 17, a region with other ages', { lowerBound: 16, upperBound: 17 }, 'passed'],
  ['no lower end', { lowerBound: null, upperBound: 15 }, 'refused'],
  ['13 to 15', { lowerBound: 13, upperBound: 15 }, 'refused'],
  ['under 18 only: may be 16', { lowerBound: null, upperBound: 17 }, null],
  ['13 to 17: may be 16', { lowerBound: 13, upperBound: 17 }, null],
  ['nothing', { lowerBound: null, upperBound: null }, null],
  ['no answer', null, null],
])('reads the phone: %s', (_name, range, want) => {
  expect(answerFromRange(range)).toBe(want);
});

it('asks only an iPhone on iOS 26 or newer', () => {
  expect(phoneKnowsAge('ios', '26.0')).toBe(true);
  expect(phoneKnowsAge('ios', '27.1')).toBe(true);
  expect(phoneKnowsAge('ios', '18.6')).toBe(false);
  expect(phoneKnowsAge('web', '26')).toBe(false);
  expect(phoneKnowsAge('android', 36)).toBe(false);
});

it('keeps one word, and ends a refusal after 12 months', () => {
  expect(storedAnswer('passed', now)).toBe('passed');
  const refused = storedAnswer('refused', new Date('2026-12-26T12:00:00Z'));
  expect(refused).toBe('refused:2026-12-26');
  expect(readAnswer(refused, new Date('2027-12-25T12:00:00Z'))).toBe('refused');
  expect(readAnswer(refused, new Date('2027-12-26T12:00:00Z'))).toBeNull();
  expect(readAnswer('passed')).toBe('passed');
  // From an app that asked for a higher age.
  expect(readAnswer('refused')).toBeNull();
  expect(readAnswer(null)).toBeNull();
});
