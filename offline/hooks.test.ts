import { createMemoryStorage } from '../storage/keyValueStorage';
import { createOutbox } from '../outbox/outbox';
import { useOutbox } from './hooks';

// Render-free: capture the getSnapshot that useOutbox hands to useSyncExternalStore.
let getSnapshot: () => unknown = () => undefined;
jest.mock('react', () => ({
  useSyncExternalStore: (_subscribe: unknown, get: () => unknown) => {
    getSnapshot = get;
    return get();
  },
}));

describe('1.8.3: useOutbox snapshot is stable', () => {
  it('returns the same reference with no change, a new one after a change', async () => {
    const outbox = createOutbox({ storage: createMemoryStorage(), siteUrl: 'https://site.example', memberId: 'alice', isCurrent: () => true, isOnline: () => false, handlers: { post: async () => ({}) } });
    await outbox.ready;
    useOutbox(outbox);
    const before = getSnapshot();
    expect(getSnapshot()).toBe(before);
    await outbox.enqueue({ kind: 'post', payload: 'one' });
    expect(getSnapshot()).not.toBe(before);
    expect(getSnapshot()).toBe(getSnapshot());
    outbox.stop();
  });

  it('is stable for a null outbox', () => {
    useOutbox(null);
    expect(getSnapshot()).toBe(getSnapshot());
  });
});
