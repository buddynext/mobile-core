import { createGatedStorage, createMemoryStorage } from './keyValueStorage';

describe('createGatedStorage', () => {
  it('passes writes through until closed, then drops them', async () => {
    const inner = createMemoryStorage();
    const gated = createGatedStorage(inner);
    await gated.setItem('a', '1');
    gated.close();
    await gated.setItem('b', '2');
    expect(inner.snapshot()).toEqual({ a: '1' });
  });

  it('still reads and removes after close', async () => {
    const inner = createMemoryStorage({ a: '1' });
    const gated = createGatedStorage(inner);
    gated.close();
    expect(await gated.getItem('a')).toBe('1');
    await gated.removeItem('a');
    expect(await inner.getItem('a')).toBeNull();
  });
});
