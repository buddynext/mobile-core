/**
 * The one rule for "is this layout right-to-left?", pure so node tests cover both platforms.
 * Native: I18nManager.isRTL is the layout. Web: react-native-web's I18nManager.isRTL is always
 * false, so the direction comes from the nearest View `dir` / locale context, then the document.
 */
export function resolveIsRTL(i: {
  os: string;
  nativeIsRTL: boolean;
  contextDirection?: string | null;
  documentDir?: string | null;
}): boolean {
  if (i.os !== 'web') return i.nativeIsRTL;
  return i.contextDirection === 'rtl' || i.documentDir === 'rtl';
}

/** `dir` on <html> (or <body>) in a browser; null off the web. */
export function documentDirection(): string | null {
  const d = (globalThis as { document?: { documentElement?: { dir?: string }; dir?: string } }).document;
  return d?.documentElement?.dir || d?.dir || null;
}
