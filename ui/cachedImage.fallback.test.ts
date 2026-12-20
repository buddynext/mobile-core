/** CachedImage without the optional expo-image peer: renders react-native Image and warns once in dev. */
const nativeImage = jest.fn((_p: unknown) => null);
jest.mock('react-native', () => ({ Image: (p: unknown) => nativeImage(p) }));
jest.mock('expo-image', () => { throw new Error('Cannot find module'); }, { virtual: true });

import { CachedImage } from './CachedImage';

it('falls back to react-native Image and warns only once', () => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = true;
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const props = { uri: 'https://x.test/a.jpg', aspectRatio: 1 };
  const a = CachedImage(props) as unknown as { type: (p: unknown) => unknown; props: unknown };
  CachedImage(props);
  expect(a.type).toBeDefined();
  expect(a.props).toMatchObject({ resizeMode: 'cover', accessible: false });
  expect(warn).toHaveBeenCalledTimes(1);
  warn.mockRestore();
});
