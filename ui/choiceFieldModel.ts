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
