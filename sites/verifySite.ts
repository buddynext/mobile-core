/**
 * Check an address before saving it (K7-2): does it answer with this product's app config,
 * and is the app on? Reads the same public `/app/config` the gate reads, so the login
 * screen gets the site's name, logo and sign-in doors from one request.
 */

import { sanitizeAuthBlock, type AuthConfig } from '../auth/authConfig';
import { readProductConfig, type ProductProfile } from '../config/productConfig';
import { fetchProductConfig, type FetchProductConfigOptions } from '../gate/productGate';
import { meetsMinimum } from '../gate/semver';
import { normalizeSiteUrl } from '../api/siteKey';
import { decodeEntities } from '../ui/richTextModel';
import { siteBrandFrom } from '../ui/siteLogoModel';

export type SiteVerdict =
  | { kind: 'ok'; siteUrl: string; name: string; logo?: string; logoDark?: string; icon?: string; accent?: string; auth: AuthConfig; legal: unknown }
  /** The site answered, but not with this product's app config. */
  | { kind: 'wrong-site' }
  /** Offline, timeout, a host that does not resolve, or a server error (`serverError`): try again. */
  | { kind: 'unreachable'; serverError?: boolean }
  /** This build is older than the site's `min_app_version`: the update screen, before any sign-in door. */
  | { kind: 'app-too-old'; minAppVersion: string }
  /** The app is off on this site; `message` is the plugin's reason when it gives one. */
  | { kind: 'app-off'; message: string | null };

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/**
 * The name and pictures a saved site shows, from its app-config: the owner's app name, else the
 * Site Title; the light and dark logos and the square icon. `name` is absent when the config
 * names nothing, so a caller keeps what it had.
 */
export function savedSiteBrand(raw: Record<string, unknown>): { name?: string; logo?: string; logoDark?: string; icon?: string } {
  const branding = (raw.branding ?? {}) as Record<string, unknown>;
  const brand = siteBrandFrom(branding, '');
  const name = text(branding.app_name) ?? text(branding.site_name) ?? text(raw.site_name) ?? text(raw.name);
  return {
    // WordPress stores a site title escaped ("Tom &amp; Jerry").
    name: name === undefined ? undefined : decodeEntities(name),
    logo: brand.logoUrl,
    logoDark: brand.logoDarkUrl,
    icon: brand.iconUrl,
  };
}

/** Long enough for a slow phone network, short enough not to stall a site that has no https. */
const HTTPS_TRY_MS = 5_000;

/**
 * An address typed as `http://` is tried on https first, and kept on https when this product
 * answers there: the site's sign-in reply names its https address, and a credential should not
 * travel over plain http. A site with a port of its own (a dev server) is taken as typed.
 */
export interface VerifySiteOptions extends FetchProductConfigOptions {
  /** This build's version. Given, a site whose `min_app_version` is newer answers `app-too-old` (fails open like the gate). */
  appVersion?: string;
}

export async function verifySite(
  siteUrl: string,
  profile: ProductProfile,
  options: VerifySiteOptions = {}
): Promise<SiteVerdict> {
  const typed = normalizeSiteUrl(siteUrl);
  if (/^http:\/\/[^/:]+(\/|$)/.test(typed)) {
    const secure = await verifyAt(typed.replace('http:', 'https:'), profile, { timeoutMs: HTTPS_TRY_MS, ...options });
    if (secure.kind === 'ok' || secure.kind === 'app-off' || secure.kind === 'app-too-old') {
      return secure;
    }
  }
  return verifyAt(typed, profile, options);
}

async function verifyAt(
  siteUrl: string,
  profile: ProductProfile,
  options: VerifySiteOptions
): Promise<SiteVerdict> {
  const fetched = await fetchProductConfig(siteUrl, profile, options);
  if (!fetched.reachable) {
    return fetched.serverError ? { kind: 'unreachable', serverError: true } : { kind: 'unreachable' };
  }
  const config = fetched.status >= 200 && fetched.status < 300 ? readProductConfig(fetched.body, profile) : null;
  if (!config) {
    return { kind: 'wrong-site' };
  }
  // The same order as the app gate: an update is the member's own fix, so it is said before "the app is off".
  if (options.appVersion && !meetsMinimum(options.appVersion, config.min_app_version)) {
    return { kind: 'app-too-old', minAppVersion: config.min_app_version };
  }
  if (!config.app_enabled) {
    return { kind: 'app-off', message: config.disabled?.message || null };
  }
  const site = normalizeSiteUrl(siteUrl);
  const branding = (config.raw.branding ?? {}) as Record<string, unknown>;
  const brand = savedSiteBrand(config.raw);
  return {
    kind: 'ok',
    siteUrl: site,
    name: brand.name ?? site.replace(/^https?:\/\//, ''),
    // The light logo (`logo_light_url`, or `logo_url` from an older plugin), the dark one and the square icon.
    logo: brand.logo,
    logoDark: brand.logoDark,
    icon: brand.icon,
    accent: text(branding.accent_color) ?? text(branding.accent),
    auth: sanitizeAuthBlock(config.raw),
    // The site's `legal` block, raw; the login screen normalises it with `legalLinks` (1.11.1).
    legal: config.raw.legal ?? null,
  };
}
