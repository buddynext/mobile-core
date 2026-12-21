/**
 * CachedImage (1.10.9): the one remote-image element for lists and cards.
 *
 * Uses `expo-image` (disk + memory cache, placeholder, fade, recycling) when the app has it,
 * and falls back to react-native's <Image> with the same props when it does not. `expo-image`
 * is an optional peer, required lazily like `expo-haptics`, so an app without it still bundles.
 * The box (`aspectRatio`, `width` + `height`, or `fill` for a parent that already has its size)
 * is required so nothing shifts when the image lands. Pass `recyclingKey` in recycled lists, `accessibilityLabel` for meaningful images and
 * `decorative` for the rest.
 */

import type { ReactElement } from 'react';
import { Image as NativeImage } from 'react-native';
import { toExpoImageProps, toNativeImageProps, type CachedImageProps } from './cachedImageModel';

export type { CachedImageProps } from './cachedImageModel';

type ExpoImageComponent = (props: ReturnType<typeof toExpoImageProps>) => ReactElement | null;

let expoImage: ExpoImageComponent | null | undefined;

function loadExpoImage(): ExpoImageComponent | null {
  if (expoImage === undefined) {
    try {
      expoImage = (require('expo-image') as { Image: ExpoImageComponent }).Image;
    } catch {
      expoImage = null;
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        console.warn(
          '[mobile-core] CachedImage: expo-image is not installed, using react-native Image (no disk cache or placeholder). Add expo-image and make a new build.'
        );
      }
    }
  }
  return expoImage;
}

export function CachedImage(props: CachedImageProps) {
  const Expo = loadExpoImage();
  return Expo ? <Expo {...toExpoImageProps(props)} /> : <NativeImage {...toNativeImageProps(props)} />;
}
