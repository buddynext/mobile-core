import { buildTheme, withAccent } from './index';

describe('withAccent', () => {
  const app = buildTheme('#2563EB', 'dark');

  it("takes the site's colour and keeps light or dark", () => {
    expect(withAccent(app, '#B45309')).toEqual(buildTheme('#B45309', 'dark'));
  });

  it('keeps the app theme when the site sends no colour, or something else', () => {
    for (const sent of [undefined, '', 'orange', 'var(--x)']) {
      expect(withAccent(app, sent)).toBe(app);
    }
  });
});
