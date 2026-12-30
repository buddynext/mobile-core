/** SiteLogo's pure decisions (no react-native import, so node jest can test them). */

import { isRenderable } from './avatarUri';
import { decodeEntities } from './richTextModel';

export interface LogoSize {
  width: number;
  height: number;
}

/**
 * The box a logo of this shape gets: as tall as `maxHeight` allows, narrower when `maxWidth`
 * would be crossed. A square logo gets a square box, a wordmark a wide one, so whatever stands
 * behind it (the dark-mode tile) hugs the logo instead of a fixed wide slab.
 */
export function fitLogo(natural: LogoSize, maxWidth: number, maxHeight: number): LogoSize {
  const ratio = natural.width > 0 && natural.height > 0 ? natural.width / natural.height : 1;
  const width = Math.min(maxWidth, maxHeight * ratio);
  return { width: Math.round(width), height: Math.round(width / ratio) };
}

/**
 * Which picture to show and whether it needs the light tile. Logos are drawn for a light page:
 * in dark mode the site's own dark logo when it sends one, otherwise the logo on a light tile.
 * `null` when there is nothing to draw (the caller shows the site name instead).
 */
export function pickLogo(
  scheme: 'light' | 'dark',
  uri: string | null | undefined,
  darkUri: string | null | undefined
): { uri: string; tile: boolean } | null {
  if (scheme === 'dark' && isRenderable(darkUri)) {
    return { uri: darkUri, tile: false };
  }
  if (!isRenderable(uri)) {
    return null;
  }
  return { uri, tile: scheme === 'dark' };
}

/** The site's identity, as WordPress Settings > Site Identity and the theme hold it. */
export interface SiteBrand {
  name: string;
  /** The square site icon (`site_icon_url`). */
  iconUrl?: string;
  /** The logo drawn for a light page (`logo_light_url`, or the older `logo_url`). */
  logoUrl?: string;
  /** The dark-mode logo (`logo_dark_url`). */
  logoDarkUrl?: string;
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/**
 * Read an `/app/config` `branding` block. The name is the app name the owner set (`app_name`),
 * else `siteTitle` (WordPress Site Title), the same order as sign-in. A plugin older than the
 * site-identity fields sends only `logo_url`: that is the light logo.
 */
export function siteBrandFrom(branding: unknown, siteTitle: string): SiteBrand {
  const b = (branding && typeof branding === 'object' ? branding : {}) as Record<string, unknown>;
  const appName = str(b.app_name);
  return {
    // WordPress stores names escaped ("Tom &amp; Jerry").
    name: appName ? decodeEntities(appName) : siteTitle,
    iconUrl: str(b.site_icon_url),
    logoUrl: str(b.logo_light_url) ?? str(b.logo_url) ?? str(b.logo),
    logoDarkUrl: str(b.logo_dark_url),
  };
}

/**
 * What the first tab's header draws (UX.md "Site identity"): the square icon and the name; with
 * no icon, the logo for this scheme fitted to its shape (it carries the name); with neither, the name.
 */
export function brandHeaderParts(
  brand: SiteBrand,
  scheme: 'light' | 'dark'
): { icon: string } | { logo: { uri: string; tile: boolean } } | { name: true } {
  if (isRenderable(brand.iconUrl)) {
    return { icon: brand.iconUrl };
  }
  const logo = pickLogo(scheme, brand.logoUrl, brand.logoDarkUrl);
  return logo ? { logo } : { name: true };
}
