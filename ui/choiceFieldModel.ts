/**
 * A form question shows its choices as pills only when they surely fit one line on a phone: up to
 * four, 28 letters together. Anything longer is a row that opens a list.
 */
export function fitsAsPills(options: { label: string }[]): boolean {
  return options.length <= 4 && options.reduce((sum, o) => sum + o.label.length, 0) <= 28;
}

/** More choices than this get a search box over the list. */
export const SEARCH_FROM = 12;

/** The choices whose label holds the typed words, in their order; all of them for an empty query. */
export function matchChoices<T extends { label: string }>(options: T[], query: string): T[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return options;
  return options.filter((o) => {
    const label = o.label.toLocaleLowerCase();
    return words.every((w) => label.includes(w));
  });
}

/**
 * Remember the label of every choice the field has shown, so a picked value keeps its name after a site
 * search sends other choices. Returns the same map.
 */
export function rememberLabels<V extends string>(labels: Map<V, string>, options: { value: V; label: string }[]): Map<V, string> {
  for (const o of options) labels.set(o.value, o.label);
  return labels;
}

/**
 * The rows the list shows: picked choices missing from what is listed first (multiple: so they can be
 * unticked), then the listed ones. A label never seen falls back to the value.
 */
export function withPicked<V extends string>(listed: { value: V; label: string }[], picked: V[], labels: Map<V, string>, multiple: boolean): { value: V; label: string }[] {
  if (!multiple) return listed;
  const missing = picked.filter((v) => !listed.some((o) => o.value === v));
  return [...missing.map((value) => ({ value, label: labels.get(value) ?? value })), ...listed];
}

/**
 * What the closed row shows: the picked choices' names, in the order they were picked. A value the field never
 * showed has no name to show (a slug or id means nothing to the member), so it is left out and, alone, the
 * placeholder shows.
 */
export function pickedText<V extends string>(picked: V[], labels: Map<V, string>): string {
  return picked.filter((v) => labels.has(v)).map((v) => labels.get(v)).join(', ');
}
