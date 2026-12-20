/**
 * A push refreshes exactly the data it names (1.9.0, K9-3): no polling. The app maps a push
 * type to the query keys it touches; an unknown type refreshes only the `fallback` keys
 * (the notifications list and its badge). Pure, with the one QueryClient method it needs.
 */

export interface InvalidatingClient {
  invalidateQueries(filters: { queryKey: readonly unknown[] }): unknown;
}

export interface PushKeyMap {
  /** Push type (or object type) → the keys it names, given the object id. */
  keys: Record<string, (id: string) => readonly (readonly unknown[])[]>;
  /** Always refreshed, and all that is refreshed for an unknown type. */
  fallback: readonly (readonly unknown[])[];
}

/** The query keys one push names. */
export function pushQueryKeys(data: Record<string, unknown> | undefined, { keys, fallback }: PushKeyMap): (readonly unknown[])[] {
  const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
  const id = str(data?.object_id) || str(data?.id);
  const lookup = (type: string) => (Object.prototype.hasOwnProperty.call(keys, type) ? keys[type] : undefined);
  const named = lookup(str(data?.type).toLowerCase()) ?? lookup(str(data?.object_type).toLowerCase());
  return [...fallback, ...(named && id ? named(id) : [])];
}

export function invalidateForPush(client: InvalidatingClient, data: Record<string, unknown> | undefined, map: PushKeyMap): void {
  for (const queryKey of pushQueryKeys(data, map)) {
    void client.invalidateQueries({ queryKey });
  }
}
