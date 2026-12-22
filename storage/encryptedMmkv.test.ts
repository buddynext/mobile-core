const platform = { OS: 'ios' };
jest.mock('react-native', () => ({ Platform: platform }), { virtual: true });
const store = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
}), { virtual: true });
const randomBytes = jest.fn((n: number) => Uint8Array.from({ length: n }, (_, i) => i * 17));
jest.mock('expo-crypto', () => ({ getRandomBytes: (n: number) => randomBytes(n) }), { virtual: true });

import { openEncryptedMmkv } from './encryptedMmkv';

const files = new Map<string, { data: Map<string, string>; key?: string }>();
class FakeMmkv {
  private f;
  constructor(private cfg: { id: string; encryptionKey?: string }) {
    this.f = files.get(cfg.id) ?? { data: new Map<string, string>() };
    files.set(cfg.id, this.f);
  }
  get config() { return this.cfg; }
  getString(k: string) { return this.f.data.get(k); }
  set(k: string, v: string) { this.f.data.set(k, v); }
  delete(k: string) { this.f.data.delete(k); }
  getAllKeys() { return [...this.f.data.keys()]; }
  clearAll() { this.f.data.clear(); }
  recrypt(key: string | undefined) { this.f.key = key; }
}

beforeEach(() => { platform.OS = 'ios'; store.clear(); files.clear(); randomBytes.mockClear(); });

it('makes one 16-char key, stores it, and reuses it', () => {
  openEncryptedMmkv(FakeMmkv, 'a');
  openEncryptedMmkv(FakeMmkv, 'b');
  expect(randomBytes).toHaveBeenCalledTimes(1);
  const key = store.get('bn-mmkv-key')!;
  expect(key).toHaveLength(16);
  expect(files.get('a')!.key).toBe(key);
  expect(files.get('b')!.key).toBe(key);
});

it('converts an existing plaintext store in place, keeping its data', () => {
  files.set('a', { data: new Map([['feed', 'cached']]) });
  const m = openEncryptedMmkv(FakeMmkv, 'a');
  expect(m.getString('feed')).toBe('cached');
  expect(files.get('a')!.key).toBe(store.get('bn-mmkv-key'));
});

it('opens an already-converted store with the key and does not recrypt it', () => {
  openEncryptedMmkv(FakeMmkv, 'a');
  const m = openEncryptedMmkv(FakeMmkv, 'a') as unknown as FakeMmkv;
  expect(m.config.encryptionKey).toBe(store.get('bn-mmkv-key'));
});

it('clears only that cache instance when conversion fails', () => {
  files.set('a', { data: new Map([['feed', 'x']]) });
  files.set('other', { data: new Map([['k', 'v']]) });
  let calls = 0;
  const Flaky = class extends FakeMmkv {
    recrypt(key: string | undefined) { if (calls++ === 0) throw new Error('corrupt'); super.recrypt(key); }
  };
  const m = openEncryptedMmkv(Flaky, 'a');
  expect(m.getAllKeys()).toEqual([]);
  expect(files.get('other')!.data.get('k')).toBe('v');
});

it('fails closed to memory when the keychain throws, leaving the file untouched', () => {
  files.set('enc', { data: new Map([['k', 'v']]), key: 'old' });
  const ss = require('expo-secure-store');
  const orig = ss.getItem;
  ss.getItem = () => { throw new Error('keychain locked'); };
  try {
    const m = openEncryptedMmkv(FakeMmkv, 'enc');
    expect(m.getString('k')).toBeUndefined();
    m.set('x', 'y');
    expect(files.get('enc')!.data.has('x')).toBe(false);
    expect(files.get('enc')!.key).toBe('old');
  } finally {
    ss.getItem = orig;
  }
});

it('on the web, where the keychain functions exist but throw, keeps saved content across a reload', () => {
  platform.OS = 'web';
  const ss = require('expo-secure-store');
  const orig = ss.getItem;
  ss.getItem = () => { throw new TypeError('getValueWithKeySync is not a function'); };
  try {
    openEncryptedMmkv(FakeMmkv, 'a').set('feed', 'cached');
    expect(openEncryptedMmkv(FakeMmkv, 'a').getString('feed')).toBe('cached');
    expect(files.get('a')!.key).toBeUndefined();
  } finally {
    ss.getItem = orig;
  }
});
