/**
 * Oldest-first eviction under a byte cap (K8-1). Pure: given entries with their sizes and
 * last-written times, return the keys to drop so what is left fits. The newest entry is
 * dropped last, and an entry bigger than the whole cap is dropped on its own.
 */

export interface EvictionEntry {
  key: string;
  /** Bytes the entry takes (string length is close enough for JSON). */
  size: number;
  /** When it was last written, any monotonic number (ms). */
  writtenAt: number;
}

export function planEviction(entries: readonly EvictionEntry[], capBytes: number): string[] {
  let total = entries.reduce((sum, entry) => sum + entry.size, 0);
  if (total <= capBytes) {
    return [];
  }
  // Oldest first; a tie drops the bigger one first, so fewer entries go.
  const order = [...entries].sort((a, b) => a.writtenAt - b.writtenAt || b.size - a.size);
  const drop: string[] = [];
  for (const entry of order) {
    if (total <= capBytes) {
      break;
    }
    drop.push(entry.key);
    total -= entry.size;
  }
  return drop;
}
