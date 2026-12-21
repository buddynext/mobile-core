/**
 * Avatar — image with an initials fallback that ACTUALLY falls back.
 *
 * Two ways an avatar goes blank in RN, both handled here:
 *   1. SVG data URIs. The server sends `data:image/svg+xml;base64,…` avatars, and RN's
 *      <Image> silently renders NOTHING for SVG (it supports PNG/JPG data URIs only). So a
 *      truthy-but-unrenderable uri must be treated as "no image" up front — checking only
 *      `uri ? <Image> : <fallback>` is the bug that put a hole in every feed card.
 *   2. A real URL that 404s or times out. onError flips to the initials fallback so a dead
 *      gravatar link degrades instead of leaving a blank.
 *
 * Initials sit on a per-name colour so a wall of fallbacks is not a wall of identical
 * grey circles. Never crashes on an empty name.
 */

import { useColors, useTheme } from '../theme/ThemeProvider';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CachedImage } from './CachedImage';
import { avatarTint, hueFor } from './avatarTint';
import { isRenderable } from './avatarUri';

export interface AvatarProps {
  uri?: string | null;
  name: string;
  size?: number;
  /** Show a presence dot (online now) at the bottom-right. Omit/false = no dot. */
  online?: boolean;
}


function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

export function Avatar({ uri, name, size = 44, online = false }: AvatarProps) {
  const colors = useColors();
  const tint = avatarTint(hueFor(name), useTheme().theme.scheme === 'dark');
  const [failed, setFailed] = useState(false);

  // A new uri gets a fresh chance to load.
  useEffect(() => {
    setFailed(false);
  }, [uri]);

  const dimension = { width: size, height: size, borderRadius: size / 2 };
  const showImage = isRenderable(uri) && !failed;

  const face = showImage ? (
    <View style={[dimension, styles.clip, { backgroundColor: colors.surfaceSunken }]} accessibilityIgnoresInvertColors>
      <CachedImage uri={uri} width={size} height={size} borderRadius={size / 2} decorative recyclingKey={uri ?? undefined} onError={() => setFailed(true)} />
    </View>
  ) : (
    <View
      style={[dimension, styles.fallback, { backgroundColor: tint.backgroundColor }]}
      accessible={false}
    >
      <Text style={[styles.text, { color: tint.color, fontSize: size * 0.4 }]} maxFontSizeMultiplier={1}>
        {initials(name)}
      </Text>
    </View>
  );

  // No dot → return the face directly (no wrapper), so existing layouts are untouched.
  if (!online) {
    return face;
  }

  // Presence dot: a `success`-green disc ringed in the surface colour so it reads on any avatar.
  // Sized to the avatar and clamped so it stays legible on small ones (min 9px).
  const dot = Math.max(9, Math.round(size * 0.28));
  return (
    <View style={{ width: size, height: size }}>
      {face}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.dot,
          {
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: colors.success,
            borderColor: colors.surface,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  fallback: { alignItems: 'center', justifyContent: 'center' },
  text: { fontWeight: '700' },
  dot: { position: 'absolute', end: 0, bottom: 0, borderWidth: 2 },
});
