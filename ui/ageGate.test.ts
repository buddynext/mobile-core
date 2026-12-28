/** AgeGate reads the phone through an optional module: it must sit in its own try, and only after the version check. */
const src = require('fs').readFileSync(require('path').join(__dirname, 'AgeGate.tsx'), 'utf8') as string;

it('asks the phone only after the version check, and falls back to the question', () => {
  const ask = src.slice(src.indexOf('async function askPhone'), src.indexOf('async function readSaved'));
  expect(ask.indexOf('phoneKnowsAge(')).toBeGreaterThan(-1);
  expect(ask.indexOf('phoneKnowsAge(')).toBeLessThan(ask.indexOf("require('expo-age-range')"));
  expect(ask).toMatch(/try\s*\{[^}]*require\('expo-age-range'\)/);
  expect(ask).toMatch(/catch \{\s*return null;/);
});

it('ends a refusal early only on the word of the phone', () => {
  const again = src.slice(src.indexOf('const checkAgain'), src.indexOf('const page ='));
  expect(again).toContain("(await whileSlow(askPhone(), () => setAsking(false))) === 'passed'");
  expect(again).not.toContain("'question'");
});

it('says on the field why Continue stays off', () => {
  expect(src).toMatch(/strings\.ageMonth}[^>]*error={monthError}/);
  expect(src).toMatch(/strings\.ageYear}[^>]*error={yearError}/);
});
