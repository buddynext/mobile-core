/**
 * The key-value storage seam (K7-2). AsyncStorage satisfies it as-is; 1.8.0 swaps in MMKV
 * behind the same interface. `getAllKeys` is optional because only sign-out needs it, to
 * find every member's cache under one site.
 */

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  getAllKeys?(): Promise<readonly string[]>;
}

/** An in-memory storage, for tests and for builds that keep nothing on disk. */
export function createMemoryStorage(initial: Record<string, string> = {}): KeyValueStorage & {
  snapshot(): Record<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
    getAllKeys: async () => [...data.keys()],
    snapshot: () => Object.fromEntries(data),
  };
}

/**
 * Wrap a storage so writes can be shut off. A query persister throttles its writes, so one
 * can land after the persister was unsubscribed; once `close()` is called every later
 * `setItem` is dropped, which is what keeps a signed-out member's cache from being written
 * back after sign-out removed it.
 */
export function createGatedStorage(inner: KeyValueStorage): KeyValueStorage & { close(): void } {
  let open = true;
  return {
    getItem: (key) => inner.getItem(key),
    setItem: async (key, value) => {
      if (open) {
        await inner.setItem(key, value);
      }
    },
    removeItem: (key) => inner.removeItem(key),
    getAllKeys: inner.getAllKeys ? () => inner.getAllKeys!() : undefined,
    close: () => {
      open = false;
    },
  };
}
