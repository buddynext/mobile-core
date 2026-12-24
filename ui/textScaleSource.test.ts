/** Source scan: kit headings carry a font-size ceiling; text inside fixed shapes never scales. */
import fs from 'fs';
import path from 'path';

const read = (f: string) => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');

it('avatar initials and badge counts ignore the system text size', () => {
  expect(read('ui/Avatar.tsx')).toMatch(/<Text style=\{\[styles\.text[^>]*maxFontSizeMultiplier=\{1\}/);
  expect(read('ui/Badge.tsx')).toMatch(/<Text style=\{styles\.badgeText\} maxFontSizeMultiplier=\{1\}/);
});

it.each([
  ['ui/ScreenHeader.tsx', 3],
  ['ui/states.tsx', 3],
  ['ui/ActionSheet.tsx', 1],
  ['ui/ConfirmSheet.tsx', 1],
  ['ui/PromptSheet.tsx', 1],
  ['ui/FormSheet.tsx', 1],
  ['ui/GateScreen.tsx', 1],
  ['login/LoginScreen.tsx', 2],
])('%s caps its headings with headingMaxScale', (file, count) => {
  const hits = read(file).match(/maxFontSizeMultiplier=\{(?:headingMaxScale\(\d+\)|BAR_TITLE_MAX_SCALE)\}/g) ?? [];
  expect(hits).toHaveLength(count);
});
