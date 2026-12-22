/**
 * A form question shows its choices as pills only when they surely fit one line on a phone: up to
 * four, 28 letters together. Anything longer is a row that opens a list.
 */
export function fitsAsPills(options: { label: string }[]): boolean {
  return options.length <= 4 && options.reduce((sum, o) => sum + o.label.length, 0) <= 28;
}
