import { persistKey } from '../cache/persist';
import { createMemoryStorage } from './keyValueStorage';
import { createSiteStorage, siteStorageId, type AsyncStorageLike, type MmkvLike } from './siteStorage';

const A = 'https://a.example';
const B = 'https://b.example';

function fakeMmkv(): { open: (id: string) => MmkvLike; instances: Map<string, Map<string, string>> } {
  const instances = new Map<string, Map<string, string>>();
  return {
    instances,
    open: (id) => {
      const data = instances.get(id) ?? new Map<string, string>();
      instances.set(id, data);
      return {
        getString: (key) => data.get(key),
        set: (key, value) => void data.set(key, value),
        delete: (key) => void data.delete(key),
        getAllKeys: () => [...data.keys()],
        clearAll: () => data.clear(),
      };
    },
  };
}

function fakeAsync(): AsyncStorageLike & { snapshot(): Record<string, string> } {
  const memory = createMemoryStorage();
  return { ...memory, getAllKeys: () => memory.getAllKeys!() };
}

describe.each([
  ['mmkv', () => ({ kind: 'mmkv' as const, open: fakeMmkv().open })],
  ['async-storage', () => ({ kind: 'async-storage' as const, storage: fakeAsync() })],
])('createSiteStorage over %s', (kind, backend) => {
  it('keeps two members of one site apart and wipes only its own site', async () => {
    const shared = backend();
    const a = createSiteStorage(A, shared);
    const b = createSiteStorage(B, shared);
    expect(a.kind).toBe(kind);

    await a.setItem(persistKey(A, 'alice'), 'alice-cache');
    await a.setItem(persistKey(A, 'bob'), 'bob-cache');
    await b.setItem(persistKey(B, 'alice'), 'b-cache');

    expect(await a.getItem(persistKey(A, 'alice'))).toBe('alice-cache');
    expect(await a.getItem(persistKey(A, 'bob'))).toBe('bob-cache');
    expect([...(await a.getAllKeys())].sort()).toEqual([persistKey(A, 'alice'), persistKey(A, 'bob')].sort());

    await a.clear();
    expect(await a.getAllKeys()).toEqual([]);
    expect(await b.getItem(persistKey(B, 'alice'))).toBe('b-cache');
  });
});

it('uses one MMKV instance per site', async () => {
  const mmkv = fakeMmkv();
  await createSiteStorage(A, { kind: 'mmkv', open: mmkv.open }).setItem('k', 'v');
  expect([...mmkv.instances.keys()]).toEqual([siteStorageId(A)]);
});

it('prefixes AsyncStorage keys so other app keys are untouched', async () => {
  const inner = fakeAsync();
  await inner.setItem('bn.sites', 'keep');
  const site = createSiteStorage(A, { kind: 'async-storage', storage: inner });
  await site.setItem('k', 'v');
  await site.clear();
  expect(inner.snapshot()).toEqual({ 'bn.sites': 'keep' });
});
