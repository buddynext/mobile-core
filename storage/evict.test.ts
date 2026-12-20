import { planEviction } from './evict';

describe('planEviction', () => {
  it('keeps everything under the cap', () => {
    expect(planEviction([{ key: 'a', size: 10, writtenAt: 1 }], 10)).toEqual([]);
  });

  it('drops the oldest until it fits', () => {
    const entries = [
      { key: 'new', size: 40, writtenAt: 3 },
      { key: 'old', size: 40, writtenAt: 1 },
      { key: 'mid', size: 40, writtenAt: 2 },
    ];
    expect(planEviction(entries, 80)).toEqual(['old']);
    expect(planEviction(entries, 50)).toEqual(['old', 'mid']);
  });

  it('breaks a time tie by dropping the bigger entry first', () => {
    const entries = [
      { key: 'small', size: 10, writtenAt: 1 },
      { key: 'big', size: 50, writtenAt: 1 },
      { key: 'keep', size: 10, writtenAt: 2 },
    ];
    expect(planEviction(entries, 30)).toEqual(['big']);
  });

  it('drops a single entry larger than the whole cap', () => {
    expect(planEviction([{ key: 'huge', size: 500, writtenAt: 9 }], 100)).toEqual(['huge']);
  });
});
