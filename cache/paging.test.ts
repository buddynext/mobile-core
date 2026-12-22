import { createNextPageAsker, uniqueRows } from './paging';

describe('paging', () => {
  it('waits for a refresh, then asks once; a page already loading is not asked again', () => {
    const fetchNextPage = jest.fn(async () => undefined);
    const query = { hasNextPage: true, fetchNextPage };
    const asker = createNextPageAsker();

    asker.ask({ ...query, isFetching: true });
    asker.settled({ ...query, isFetching: true });
    expect(fetchNextPage).not.toHaveBeenCalled();
    asker.settled({ ...query, isFetching: false });
    asker.settled({ ...query, isFetching: false });
    expect(fetchNextPage).toHaveBeenCalledTimes(1);

    asker.ask({ ...query, isFetching: true, isFetchingNextPage: true });
    asker.settled({ ...query, isFetching: false });
    expect(fetchNextPage).toHaveBeenCalledTimes(1);

    asker.ask({ ...query, isFetching: false });
    expect(fetchNextPage).toHaveBeenCalledTimes(2);
    asker.ask({ ...query, hasNextPage: false });
    expect(fetchNextPage).toHaveBeenCalledTimes(2);
  });

  it('a row on two pages shows once, in its first place', () => {
    expect(uniqueRows([[{ id: 3 }, { id: 2 }], [{ id: 2 }, { id: 1 }]])).toEqual([{ id: 3 }, { id: 2 }, { id: 1 }]);
    expect(uniqueRows(undefined)).toEqual([]);
  });
});
