/** CachedImage's pure prop mapping (no react-native import, so node jest can test it). */

export type ContentFit = 'cover' | 'contain' | 'fill' | 'none' | 'scale-down';

/** A blurhash/thumbhash string, or an image source shown while the real one loads. */
export type ImagePlaceholder = string | { uri: string } | number;

/**
 * The box is required so a list never shifts when the image lands: an aspect ratio, both sides,
 * or `fill` (100% of a parent that already has its size, e.g. a fixed tile or a hero).
 */
export type ImageBox =
  | { aspectRatio: number; width?: number }
  | { width: number | `${number}%`; height: number | `${number}%` }
  | { fill: true };

export type CachedImageProps = ImageBox & {
  uri?: string | null;
  placeholder?: ImagePlaceholder;
  /** Default 'cover'. */
  contentFit?: ContentFit;
  /** What a screen reader says. Without it (or with `decorative`) the image is hidden from it. */
  accessibilityLabel?: string;
  decorative?: boolean;
  /** Pass the row id in a recycled list so a reused cell never flashes the previous image. */
  recyclingKey?: string;
  /** Fade-in ms (expo-image only). Default 150. */
  transition?: number;
  borderRadius?: number;
  /** Load failed (404, bad file): lets a caller fall back, e.g. Avatar to initials. */
  onError?: () => void;
  /** Loaded, with the picture's own pixel size: lets a caller size its box to the shape (SiteLogo). */
  onLoad?: (size: { width: number; height: number }) => void;
};

type LoadEvent = { source?: { width?: number; height?: number }; nativeEvent?: { source?: { width?: number; height?: number } } };

/** expo-image hands `{ source }`, react-native's Image `{ nativeEvent: { source } }`: one size either way. */
function loadHandler(onLoad: NonNullable<CachedImageProps['onLoad']>) {
  return (e: LoadEvent) => {
    // A platform that reports no size still says "loaded" (0 x 0), so the caller never waits forever.
    const source = e?.source ?? e?.nativeEvent?.source;
    onLoad({ width: source?.width ?? 0, height: source?.height ?? 0 });
  };
}

export function boxStyle(p: CachedImageProps): Record<string, number | string> {
  const style: Record<string, number | string> = {};
  if ('fill' in p) {
    style.width = '100%';
    style.height = '100%';
  } else if ('aspectRatio' in p) {
    style.aspectRatio = p.aspectRatio;
    style.width = p.width ?? '100%';
  } else {
    style.width = p.width;
    style.height = p.height;
  }
  if (p.borderRadius !== undefined) {
    style.borderRadius = p.borderRadius;
  }
  return style;
}

function a11y(p: CachedImageProps) {
  const labelled = !p.decorative && !!p.accessibilityLabel;
  return labelled
    ? { accessible: true, accessibilityLabel: p.accessibilityLabel }
    : { accessible: false };
}

/** Props for `expo-image`'s <Image>. */
export function toExpoImageProps(p: CachedImageProps) {
  return {
    source: p.uri ? { uri: p.uri } : undefined,
    style: boxStyle(p),
    contentFit: p.contentFit ?? 'cover',
    cachePolicy: 'memory-disk' as const,
    transition: p.transition ?? 150,
    ...(p.placeholder !== undefined ? { placeholder: p.placeholder } : {}),
    ...(p.recyclingKey ? { recyclingKey: p.recyclingKey } : {}),
    ...(p.onError ? { onError: p.onError } : {}),
    ...(p.onLoad ? { onLoad: loadHandler(p.onLoad) } : {}),
    ...a11y(p),
  };
}

const RESIZE: Record<ContentFit, 'cover' | 'contain' | 'stretch' | 'center'> = {
  cover: 'cover',
  contain: 'contain',
  fill: 'stretch',
  none: 'center',
  'scale-down': 'contain',
};

/** Props for react-native's <Image> when expo-image is not installed (no disk cache, no placeholder, no fade). */
export function toNativeImageProps(p: CachedImageProps) {
  return {
    source: p.uri ? { uri: p.uri, cache: 'force-cache' as const } : undefined,
    style: boxStyle(p),
    resizeMode: RESIZE[p.contentFit ?? 'cover'],
    ...(p.onError ? { onError: p.onError } : {}),
    ...(p.onLoad ? { onLoad: loadHandler(p.onLoad) } : {}),
    ...a11y(p),
  };
}
