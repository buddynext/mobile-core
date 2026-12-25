import { afterRestart, restartAt } from './navigation';

let pages: string[] = [];
/** How long a page with unsaved work holds the closing; Infinity never lets go. */
let holdMs = 0;

const close = () => (pages = pages.slice(0, 1));
const router = {
  canDismiss: () => pages.length > 1,
  dismissAll: () => {
    if (holdMs === 0) close();
    else if (holdMs < Infinity) setTimeout(close, holdMs);
  },
  replace: (href: string) => {
    pages = [...pages.slice(0, -1), href];
  },
};

beforeEach(() => {
  holdMs = 0;
});

it('leaves only the new page', async () => {
  pages = ['old home', 'settings'];
  await restartAt(router, '/sign-in');
  expect(pages).toEqual(['/sign-in']);
});

it('waits for a page with unsaved work, so the new page is not closed with it', async () => {
  pages = ['old home', 'new post', 'switch'];
  holdMs = 120;
  await restartAt(router, '/');
  expect(pages).toEqual(['/']);
});

it('still goes on when a page never lets go', async () => {
  pages = ['old home', 'stuck'];
  holdMs = Infinity;
  await restartAt(router, '/');
  expect(pages).toEqual(['old home', '/']);
});

it('opens a tapped notification after the switch', async () => {
  pages = ['old home', 'new post'];
  holdMs = 120;
  setTimeout(() => void restartAt(router, '/'), 10); // the layout, one draw later
  await afterRestart();
  pages.push('topic');
  await new Promise((done) => setTimeout(done, 200));
  expect(pages).toEqual(['/', 'topic']);
});
