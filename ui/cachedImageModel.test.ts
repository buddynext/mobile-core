/** CachedImage prop mapping: expo-image props, the react-native fallback, and the a11y rules. */
import { boxStyle, toExpoImageProps, toNativeImageProps } from './cachedImageModel';

const base = { uri: 'https://x.test/a.jpg', aspectRatio: 16 / 9 };

it('maps to expo-image with the cache policy, cover and a fade by default', () => {
  const p = toExpoImageProps(base);
  expect(p).toMatchObject({ source: { uri: base.uri }, cachePolicy: 'memory-disk', contentFit: 'cover', transition: 150 });
  expect(p.style).toEqual({ aspectRatio: 16 / 9, width: '100%' });
});

it('passes placeholder, recyclingKey and contentFit through', () => {
  const p = toExpoImageProps({ ...base, placeholder: 'LEHV6nWB', recyclingKey: 'row-9', contentFit: 'contain' });
  expect(p).toMatchObject({ placeholder: 'LEHV6nWB', recyclingKey: 'row-9', contentFit: 'contain' });
  expect('placeholder' in toExpoImageProps(base)).toBe(false);
});

it('uses a fixed box and radius when width and height are given', () => {
  expect(boxStyle({ uri: null, width: 64, height: 48, borderRadius: 8 })).toEqual({ width: 64, height: 48, borderRadius: 8 });
});

it('exposes a label to screen readers, and hides decorative or unlabelled images', () => {
  expect(toExpoImageProps({ ...base, accessibilityLabel: 'Course cover' })).toMatchObject({ accessible: true, accessibilityLabel: 'Course cover' });
  expect(toExpoImageProps({ ...base, accessibilityLabel: 'x', decorative: true })).toMatchObject({ accessible: false });
  expect(toExpoImageProps(base)).toMatchObject({ accessible: false });
  expect('accessibilityLabel' in toExpoImageProps(base)).toBe(false);
});

it('has no source for an empty uri', () => {
  expect(toExpoImageProps({ ...base, uri: null }).source).toBeUndefined();
});

it('fallback maps contentFit to resizeMode and keeps the box and a11y', () => {
  expect(toNativeImageProps(base)).toMatchObject({ resizeMode: 'cover', source: { uri: base.uri, cache: 'force-cache' }, accessible: false });
  expect(toNativeImageProps({ ...base, contentFit: 'fill' }).resizeMode).toBe('stretch');
  expect(toNativeImageProps({ ...base, contentFit: 'scale-down' }).resizeMode).toBe('contain');
  expect(toNativeImageProps({ ...base, accessibilityLabel: 'Cover' })).toMatchObject({ accessible: true, accessibilityLabel: 'Cover' });
  expect(toNativeImageProps(base).style).toEqual(toExpoImageProps(base).style);
});

it('passes onError to both expo-image and the RN fallback, and omits it when absent', () => {
  const onError = () => undefined;
  expect(toExpoImageProps({ uri: 'https://x/a.jpg', width: 10, height: 10, onError }).onError).toBe(onError);
  expect(toNativeImageProps({ uri: 'https://x/a.jpg', width: 10, height: 10, onError }).onError).toBe(onError);
  expect('onError' in toExpoImageProps({ uri: 'https://x/a.jpg', width: 10, height: 10 })).toBe(false);
});

it('fills its parent with `fill` or percentage sides, and keeps onError on both renderers', () => {
  const onError = () => {};
  expect(boxStyle({ uri: null, fill: true })).toEqual({ width: '100%', height: '100%' });
  expect(boxStyle({ uri: null, width: '100%', height: '100%' })).toEqual({ width: '100%', height: '100%' });
  expect(toExpoImageProps({ uri: 'https://x.test/a.jpg', fill: true, onError })).toMatchObject({ style: { width: '100%', height: '100%' }, onError });
  expect(toNativeImageProps({ uri: 'https://x.test/a.jpg', fill: true, onError })).toMatchObject({ style: { width: '100%', height: '100%' }, onError });
});
