/** The site check hands this build's version to verifySite, and an outdated build gets the update screen, not the doors. */
import fs from 'fs';
import path from 'path';

const src = fs.readFileSync(path.join(__dirname, 'LoginScreen.tsx'), 'utf8');

it('asks verifySite with the build version and shows the update gate for app-too-old', () => {
  expect(src).toMatch(/verifySite\(siteUrl, product, \{ appVersion: APP_VERSION \}\)/);
  expect(src).toMatch(/const APP_VERSION = Constants\.expoConfig\?\.version/);
  expect(src).toMatch(/<GateScreen status=\{\{ ok: false, reason: 'app-too-old', minAppVersion: tooOld \}\}/);
});
