import { isRenderable } from './avatarUri';

test('real image urls render', () => {
  expect(isRenderable('https://site.test/uploads/a.jpg')).toBe(true);
  expect(isRenderable('https://secure.gravatar.com/avatar/abc?s=96&d=identicon')).toBe(true);
});

test('svg, empty and gravatar stand-ins fall back to initials', () => {
  expect(isRenderable(undefined)).toBe(false);
  expect(isRenderable('')).toBe(false);
  expect(isRenderable('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
  expect(isRenderable('<svg></svg>')).toBe(false);
  expect(isRenderable('https://secure.gravatar.com/avatar/abc?s=96&d=mm&r=g')).toBe(false);
  expect(isRenderable('https://secure.gravatar.com/avatar/00000000000000000000000000000000')).toBe(false);
});
