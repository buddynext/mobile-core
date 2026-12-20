import { mergeSince, sinceParam } from './since';

describe('sinceParam', () => {
  it('turns a last visit into a UTC ISO param', () => {
    expect(sinceParam('2026-12-20T10:00:00+05:30')).toEqual({ since: '2026-12-20T04:30:00.000Z' });
    expect(sinceParam(0)).toEqual({ since: '1970-01-01T00:00:00.000Z' });
  });
  it('sends nothing without a last visit or with junk', () => {
    expect(sinceParam(null)).toEqual({});
    expect(sinceParam('not a date')).toEqual({});
  });
});

describe('mergeSince', () => {
  const id = (x: { id: number }) => x.id;
  it('puts new items first, replaces changed ones in place, drops duplicates', () => {
    const old = [{ id: 3, v: 'a' }, { id: 2, v: 'a' }, { id: 1, v: 'a' }];
    const delta = [{ id: 5, v: 'n' }, { id: 2, v: 'edited' }, { id: 4, v: 'n' }, { id: 5, v: 'dup' }];
    expect(mergeSince(old, delta, id)).toEqual([
      { id: 5, v: 'n' },
      { id: 4, v: 'n' },
      { id: 3, v: 'a' },
      { id: 2, v: 'edited' },
      { id: 1, v: 'a' },
    ]);
  });
  it('an empty delta keeps the list', () => {
    expect(mergeSince([{ id: 1 }], [], id)).toEqual([{ id: 1 }]);
  });
});
