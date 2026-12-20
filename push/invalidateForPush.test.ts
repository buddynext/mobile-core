import { invalidateForPush, pushQueryKeys } from './invalidateForPush';

const map = {
  keys: { 'messages.new_message': (id: string) => [['dm', 'thread', id]] },
  fallback: [['notifications'], ['badge']],
};

describe('invalidateForPush', () => {
  it('a message push refreshes that conversation and the counts only', () => {
    const seen: unknown[] = [];
    invalidateForPush({ invalidateQueries: ({ queryKey }) => seen.push(queryKey) }, { type: 'messages.new_message', id: '7' }, map);
    expect(seen).toEqual([['notifications'], ['badge'], ['dm', 'thread', '7']]);
  });

  it('an unknown type refreshes the notifications list only', () => {
    expect(pushQueryKeys({ type: 'mystery', id: '1' }, map)).toEqual([['notifications'], ['badge']]);
  });
});
