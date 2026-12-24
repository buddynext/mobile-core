// ui/draft.ts — a form over what the site last sent: only the fields the member changed are held, so a reload never takes typed text.

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Is any typed value different from what the site has? */
export function isDirty<T extends object>(saved: T, edits: Partial<T>): boolean {
  return (Object.keys(edits) as (keyof T)[]).some((k) => !same(edits[k], saved[k]));
}

/** The edits left after `sent` was saved: a field typed in again meanwhile stays. */
export function withoutSaved<T extends object>(edits: Partial<T>, sent: Partial<T>): Partial<T> {
  return Object.fromEntries(Object.entries(edits).filter(([k, v]) => !same(v, sent[k as keyof T]))) as Partial<T>;
}
