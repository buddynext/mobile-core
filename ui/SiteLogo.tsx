/**
 * The site's identity, drawn one way in every app (UX.md "Site identity").
 *
 * SiteLogo: the logo for this scheme. Its box follows the logo's own shape (measured when it
 * loads) within `maxWidth` x `maxHeight`, so a square logo gets a square box and a wordmark a
 * wide one. Dark mode shows the theme's dark logo when the site sends one, otherwise the logo on
 * a light tile that hugs it. No logo, or one that fails: `fallback` (usually the site name).
 *
 * SiteBrandTitle: the first tab's header title. The square site icon and the site name; with no
 * icon, the logo; with neither, the name. A picture that fails to load still leaves the name.
 *
 * AppBrandMark: before any site is known (the age question, "Connect to your community"), the
 * app's own icon and name, in the place and size of the sign-in logo.
 */

import { useState, type ReactNode } from 'react';
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import { radius, space, text } from '../theme/tokens';
import { CachedImage } from './CachedImage';
import { BAR_TITLE_MAX_SCALE } from './largeText';
import { brandHeaderParts, fitLogo, pickLogo, type LogoSize, type SiteBrand } from './siteLogoModel';

export interface SiteLogoProps {
  /** The logo drawn for a light page. */
  uri?: string | null;
  /** The theme's dark-mode logo, shown in dark mode with no tile. */
  darkUri?: string | null;
  /** What a screen reader says. Omit when the name is said next to it (the sign-in title). */
  label?: string;
  maxWidth?: number;
  maxHeight?: number;
  /** Default 'start' (the page margin, RTL-aware); 'center' on a centred page like sign-in. */
  align?: 'start' | 'center';
  /** Drawn when there is no logo or it fails to load. */
  fallback?: ReactNode;
}

/** The sign-in logo's height, and the app mark's that stands in its place before a site is known. */
export const LOGO_HEIGHT = 56;

export function SiteLogo({ uri, darkUri, label, maxWidth = 200, maxHeight = LOGO_HEIGHT, align = 'start', fallback = null }: SiteLogoProps) {
  const { scheme, colors } = useTheme().theme;
  const logo = pickLogo(scheme, uri, darkUri);
  const [failed, setFailed] = useState<string>();
  const [natural, setNatural] = useState<{ uri: string; size: LogoSize }>();
  if (!logo || failed === logo.uri) {
    return <>{fallback}</>;
  }
  const measured = natural?.uri === logo.uri ? natural.size : undefined;
  // Until it loads the box is a square of the max height, invisible, so no wrong tile flashes.
  const box = fitLogo(measured ?? { width: 1, height: 1 }, maxWidth, maxHeight);
  return (
    <View
      testID="site-logo"
      style={[
        { alignSelf: align === 'center' ? 'center' : 'flex-start', opacity: measured ? 1 : 0 },
        logo.tile && [styles.tile, { backgroundColor: colors.logoTile }],
      ]}
    >
      <CachedImage
        uri={logo.uri}
        width={box.width}
        height={box.height}
        contentFit="contain"
        decorative={!label}
        accessibilityLabel={label}
        onError={() => setFailed(logo.uri)}
        onLoad={(size) => setNatural({ uri: logo.uri, size })}
      />
    </View>
  );
}

/** The header mark's height: the icon, and the logo's max height when there is no icon. */
const MARK = 32;

export function SiteBrandTitle({ brand }: { brand: SiteBrand }) {
  const { scheme, colors } = useTheme().theme;
  const parts = brandHeaderParts(brand, scheme);
  const [iconFailed, setIconFailed] = useState<string>();
  const name = (
    <Text style={[styles.name, { color: colors.ink }]} numberOfLines={1} maxFontSizeMultiplier={BAR_TITLE_MAX_SCALE}>
      {brand.name}
    </Text>
  );
  const icon = 'icon' in parts && iconFailed !== parts.icon ? parts.icon : undefined;
  return (
    <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel={brand.name}>
      {'logo' in parts ? (
        <SiteLogo uri={brand.logoUrl} darkUri={brand.logoDarkUrl} maxHeight={MARK} maxWidth={200} fallback={name} />
      ) : (
        <>
          {icon ? <CachedImage uri={icon} width={MARK} height={MARK} borderRadius={radius.sm} decorative onError={() => setIconFailed(icon)} /> : null}
          {name}
        </>
      )}
    </View>
  );
}

/** The app's own mark (its brand-kit icon and name), from the app's brand profile; a white-label profile passes its own. */
export interface AppBrand {
  name: string;
  icon: ImageSourcePropType;
}

export function AppBrandMark({ brand }: { brand: AppBrand }) {
  const { colors } = useTheme().theme;
  return (
    <View style={styles.app} testID="app-brand">
      <Image source={brand.icon} style={styles.appIcon} accessible={false} />
      <Text style={[text.label, { color: colors.ink2 }]} numberOfLines={1}>
        {brand.name}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { padding: space.sm, borderRadius: radius.sm },
  // flexShrink lets a long name end in "…" instead of pushing the header's actions off screen.
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1, minWidth: 0 },
  name: { ...text.heroTitle, flexShrink: 1 },
  app: { alignSelf: 'center', alignItems: 'center', gap: space.xs },
  appIcon: { width: LOGO_HEIGHT, height: LOGO_HEIGHT, borderRadius: radius.md },
});
