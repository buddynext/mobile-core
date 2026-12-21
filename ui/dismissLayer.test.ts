/**
 * A sheet's full-screen tap-to-dismiss layer is hidden from screen readers. Left accessible, it is
 * one element the size of the screen and VoiceOver can't reach the controls on top of it
 * (ConfirmSheet 1.2.2, ReactionPicker: BuddyNext App card 10624986209).
 */
import fs from 'fs';
import path from 'path';

const UI = __dirname;
const files = fs.readdirSync(UI).filter((f) => f.endsWith('.tsx'));

test('every absoluteFill Pressable is accessible={false}', () => {
  const bad = files.flatMap((f) =>
    fs
      .readFileSync(path.join(UI, f), 'utf8')
      .split('\n')
      .map((line, i) => ({ line, at: `${f}:${i + 1}` }))
      .filter(({ line }) => /<Pressable[^>]*StyleSheet\.absoluteFill/.test(line) && !line.includes('accessible={false}'))
      .map(({ at }) => at)
  );
  expect(bad).toEqual([]);
});
