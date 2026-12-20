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

  it('reports false when the HTTP cache module is not in the build', async () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { clearHttpCache } = require('./runtime') as typeof import('./runtime');
    await expect(clearHttpCache()).resolves.toBe(false);
  });
});
