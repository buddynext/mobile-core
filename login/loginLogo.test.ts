/** The sign-in logo is the kit SiteLogo (hugging box, dark logo or tile), never a fixed 200x56 box on a fixed white slab. */
export {};
const loginSrc = require('fs').readFileSync(require('path').join(__dirname, 'LoginScreen.tsx'), 'utf8') as string;

it('draws the site logo with the kit SiteLogo, light and dark', () => {
  expect(loginSrc).toMatch(/<SiteLogo key=\{ready\.logo\} uri=\{ready\.logo\} darkUri=\{ready\.logoDark\} align="center" \/>/);
  expect(loginSrc).not.toMatch(/width=\{200\} height=\{56\}/);
  expect(loginSrc).not.toMatch(/#FFFFFF/i);
});

it('shows the app mark on the site step, from the app profile', () => {
  expect(loginSrc).toMatch(/<AppBrandMark brand=\{\{ name: product\.appName \?\? product\.name, icon: product\.brandIcon \}\} \/>/);
});

it('a slow site shows the app mark over the spinner, not a bare spinner on a blank page', () => {
  expect(loginSrc).toMatch(/\{checking && !ready \? \([\s\S]{0,200}<View style=\{styles\.block\} testID="login-checking">\s*\{appMark\}\s*<ActivityIndicator/);
});
