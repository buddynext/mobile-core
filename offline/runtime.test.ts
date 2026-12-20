jest.mock('@react-native-async-storage/async-storage', () => ({ default: { tag: 'async' } }), { virtual: true });

function pickWith(MMKV: unknown): string {
  jest.resetModules();
  jest.doMock('react-native-mmkv', () => ({ MMKV }), { virtual: true });
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const runtime = require('./runtime') as typeof import('./runtime');
  return runtime.pickStorageBackend().kind;
}

describe('offline runtime picks', () => {
  it('falls back to AsyncStorage when MMKV cannot load (Expo Go)', () => {
    const Throws = class {
      constructor() {
        throw new Error('The native MMKV Module could not be found');
      }
    };
    expect(pickWith(Throws)).toBe('async-storage');
  });

  it('uses MMKV when it loads', () => {
    expect(pickWith(class {})).toBe('mmkv');
  });

  it('keeps app storage outside every site namespace, so a site sign-out keeps it (1.11.1)', async () => {
    const data = new Map<string, string>();
    const asyncStorage = {
      getItem: async (k: string) => data.get(k) ?? null,
      setItem: async (k: string, v: string) => void data.set(k, v),
      removeItem: async (k: string) => void data.delete(k),
      getAllKeys: async () => [...data.keys()],
    };
    jest.resetModules();
    jest.doMock('react-native-mmkv', () => { throw new Error('no mmkv'); }, { virtual: true });
    jest.doMock('@react-native-async-storage/async-storage', () => ({ default: asyncStorage }), { virtual: true });
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const runtime = require('./runtime') as typeof import('./runtime');
    const app = runtime.openAppStorage();
    const site = runtime.openSiteStorage('https://site.com');
    await app.setItem('kit.terms.x', 'https://site.com/t');
    await site.setItem('q', '1');
    await site.clear();
    expect(await app.getItem('kit.terms.x')).toBe('https://site.com/t');
    expect([...data.keys()]).toEqual(['bn-app:kit.terms.x']);
  });

  it('reports false when the HTTP cache module is not in the build', async () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { clearHttpCache } = require('./runtime') as typeof import('./runtime');
    await expect(clearHttpCache()).resolves.toBe(false);
  });
});
