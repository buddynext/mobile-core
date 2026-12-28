import { answerFromRange, birthProblem, oldEnough, PHONE_PATIENCE_MS, phoneKnowsAge, readAnswer, storedAnswer, validBirth, whileSlow } from './ageRule';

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

it('says once that the phone is slow, and still takes a late answer', async () => {
  jest.useFakeTimers();
  try {
    const slow = jest.fn();
    let answer: (value: string) => void = () => undefined;
    const asked = whileSlow(new Promise<string>((resolve) => { answer = resolve; }), slow);
    jest.advanceTimersByTime(PHONE_PATIENCE_MS - 1);
    expect(slow).not.toHaveBeenCalled();
    jest.advanceTimersByTime(60_000);
    expect(slow).toHaveBeenCalledTimes(1);
    answer('passed');
    expect(await asked).toBe('passed');

    expect(await whileSlow(Promise.resolve('refused'), slow)).toBe('refused');
    jest.advanceTimersByTime(60_000);
    expect(slow).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it('names the field that can never pass, and stays quiet while the answer may still be fine', () => {
  const now = new Date('2026-06-15T12:00:00Z');
  expect(birthProblem('13', '1990', now)).toBe('month');
  expect(birthProblem('0', '', now)).toBe('month');
  expect(birthProblem('13', '', now)).toBe('month');
  expect(birthProblem('5', '1899', now)).toBe('year');
  expect(birthProblem('', '2027', now)).toBe('year');
  expect(birthProblem('7', '2026', now)).toBe('future');
  for (const [m, y] of [['', ''], ['1', ''], ['5', '199'], ['5', '1990'], ['6', '2026'], ['', '1990']]) expect(birthProblem(m, y, now)).toBeNull();
});
