/** WebFrame: on a desktop browser the app is one phone-width column, and toasts and sheets live inside it. */
import fs from 'fs';
import path from 'path';

const read = (file: string) => fs.readFileSync(path.join(__dirname, file), 'utf8');

it('is one 440px column on web and nothing on native', () => {
  const src = read('WebFrame.tsx');
  expect(src).toMatch(/Platform\.OS !== 'web'\) return <>\{children\}<\/>/);
  expect(src.match(/maxWidth: 440/g)?.length).toBe(1);
});

// webColumn too: an app's own sheet (a Modal of its own) takes the same column width.
it('is exported from the ui entry, with the column rule', () => {
  expect(read('index.ts')).toMatch(/export \{ WebFrame, webColumn \} from '\.\/WebFrame'/);
});

// Modal renders into document.body on web, outside WebFrame: each bottom sheet takes the column width itself
// (a sheet was as wide as a 1280px window, Learnomy card 10642693000).
it.each([
  ['FormSheet.tsx', /style=\{\[styles\.limit, webColumn\]\}/],
  ['ActionSheet.tsx', /style=\{\[styles\.sheet, webColumn, /],
  ['PromptSheet.tsx', /<KeyboardAvoidingView behavior="padding" style=\{webColumn\}>/],
])('%s is as wide as the web column', (file, sheet) => {
  expect(read(file)).toMatch(sheet);
});

it('the column is one rule, null on native', () => {
  expect(read('WebFrame.tsx')).toMatch(/export const webColumn = Platform\.OS === 'web' \? \(\{ width: '100%', maxWidth: 440, alignSelf: 'center' \} as const\) : null;/);
});
