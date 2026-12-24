/** Every web page opens through openPage, so none covers the status bar. Sign-in sessions are Apple's own sheet. */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..');

it('only openPage calls openBrowserAsync, as a page sheet', () => {
  const callers = ['auth', 'login', 'ui', 'web'].flatMap((dir) =>
    fs.readdirSync(path.join(ROOT, dir)).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.')).map((f) => path.join(dir, f))
  ).filter((f) => fs.readFileSync(path.join(ROOT, f), 'utf8').includes('openBrowserAsync('));
  expect(callers).toEqual([path.join('web', 'openOnWebsite.ts')]);
  expect(fs.readFileSync(path.join(ROOT, callers[0]!), 'utf8')).toMatch(/PAGE_SHEET/);
});
