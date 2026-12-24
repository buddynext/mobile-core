/**
 * The design lock (docs/UX.md) as checks on a screen's source. A finished screen composes the kit's
 * parts; it does not draw its own surfaces, text sizes or colours, so it cannot fall back to loose text on
 * the grey page.
 *
 *   // lib/uxLock.test.ts
 *   import { brokenRules } from '@buddynext/mobile-core/tooling/uxLock';
 *   it.each(DONE)('%s', (file) => expect(brokenRules(read(file))).toEqual([]));
 */

const SURFACE = /\b(ListSection|Section|inCard|inSheet|ObjectCard\w*|cardPage|Hero|EmptyState|OptionCard)\b/;

const RULES: [string, (src: string, ownSurfaces: RegExp) => boolean][] = [
  ['text sizes come from the text roles', (s) => /fontSize:\s*\d/.test(s)],
  ['weights come from the text roles', (s) => /fontWeight:\s*'/.test(s)],
  ['no colour codes', (s) => /#[0-9a-fA-F]{3,8}['"]/.test(s)],
  ['no uppercase headings', (s) => /textTransform:\s*'uppercase'/.test(s)],
  ['surfaces come from the kit', (s) => /borderRadius:|borderWidth:|borderBottomWidth:/.test(s)],
  ['a well never sits on the page', (s) => /backgroundColor:\s*colors\.surfaceSunken/.test(s)],
  ['the side space is 16', (s) => /(padding|margin)Horizontal:\s*(?!16\b|0\b)\d/.test(s)],
  ['content sits on a surface', (s, own) => !SURFACE.test(s) && !own.test(s)],
  ['rows sit in a card or a sheet', (s) => /<ListRow\b/.test(s) && !/\b(ListSection|inCard|inSheet)\b/.test(s)],
];

/** The rules this source breaks. `ownSurfaces`: the app's own cards that draw the kit's surfaces (JobCard, PostCard). */
export function brokenRules(src: string, ownSurfaces = /(?!)/): string[] {
  return RULES.filter(([, bad]) => bad(src, ownSurfaces)).map(([name]) => name);
}
