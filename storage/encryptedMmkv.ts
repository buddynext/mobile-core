/**
 * The one place that opens an MMKV instance (storage/siteStorage and offline/runtime both
 * go through it), so every on-device cache (feed, messages, courses) is encrypted at rest.
 *
 * One random key per install lives in the OS keychain (expo-secure-store), made on first use.
 * An instance that already holds plaintext from an older build is converted in place with
 * `recrypt` the first time it is opened; a per-instance keychain flag records that, because
 * opening an encrypted file without its key would make MMKV discard its contents.
 * Sign-in credentials are not in MMKV (they are in the keychain), so a failed conversion
 * clears only that cache instance and never signs anyone out.
 *
 * Web: react-native-mmkv's web build is localStorage and ignores `encryptionKey`, and
 * expo-secure-store has no web build, so there the instance opens plain, unchanged.
 */

import type { MmkvLike } from './siteStorage';

type MmkvCtor = new (config: { id: string; encryptionKey?: string }) => MmkvLike;
interface SecureSync {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const KEY_NAME = 'bn-mmkv-key';
const FLAG_PREFIX = 'bn-mmkv-enc.';
// 64 symbols: a random byte masked to 6 bits picks one, so 16 chars = 96 bits (MMKV's AES-128 key is at most 16 bytes).
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function secureStore(): SecureSync | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const store = require('expo-secure-store') as Partial<SecureSync>;
    return typeof store.getItem === 'function' && typeof store.setItem === 'function' ? (store as SecureSync) : null;
  } catch {
    return null;
  }
}

function randomBytes(count: number): Uint8Array | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return (require('expo-crypto') as { getRandomBytes(count: number): Uint8Array }).getRandomBytes(count);
  } catch {
    return null;
  }
}

/** The install's key: read from the keychain, or made and stored on first use. */
function installKey(store: SecureSync): string {
  const existing = store.getItem(KEY_NAME);
  if (existing) {
    return existing;
  }
  const bytes = randomBytes(16);
  if (!bytes) {
    return '';
  }
  const key = Array.from(bytes, (byte) => ALPHABET[byte & 63]).join('');
  store.setItem(KEY_NAME, key);
  return key;
}

export function openEncryptedMmkv(MMKV: MmkvCtor, id: string): MmkvLike {
  let store: SecureSync | null = null;
  let key = '';
  try {
    store = secureStore();
    key = store ? installKey(store) : '';
  } catch {
    store = null; // keychain unavailable: open plain rather than lose the cache
  }
  if (!store || !key) {
    return new MMKV({ id });
  }
  const flag = FLAG_PREFIX + id;
  if (store.getItem(flag)) {
    return new MMKV({ id, encryptionKey: key });
  }
  // First open since encryption shipped: the file is plaintext (or new). Convert it in place.
  const mmkv = new MMKV({ id });
  if (typeof mmkv.recrypt !== 'function') {
    return mmkv; // no recrypt: stay plain, never flag a file we did not encrypt
  }
  try {
    mmkv.recrypt(key);
  } catch {
    try {
      mmkv.clearAll(); // cache only; never holds the session
      mmkv.recrypt(key);
    } catch {
      return mmkv; // still plain and unflagged: retried on next launch
    }
  }
  store.setItem(flag, '1');
  return mmkv;
}
