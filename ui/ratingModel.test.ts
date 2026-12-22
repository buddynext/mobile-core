import { ratingText, starFill } from './ratingModel';

const fills = (v: number) => [0, 1, 2, 3, 4].map((i) => Number(starFill(v, i).toFixed(2)));

it.each([
  [0, [0, 0, 0, 0, 0]],
  [3, [1, 1, 1, 0, 0]],
  [4.3, [1, 1, 1, 1, 0.3]],
  [5, [1, 1, 1, 1, 1]],
  [7, [1, 1, 1, 1, 1]],
  [-1, [0, 0, 0, 0, 0]],
  [NaN, [0, 0, 0, 0, 0]],
])('stars for %s', (value, expected) => {
  expect(fills(value)).toEqual(expected);
});

it('reads one decimal, none when whole, and stays in range', () => {
  expect([4, 4.25, 4.96, 9, NaN].map(ratingText)).toEqual(['4', '4.3', '5', '5', '0']);
});
