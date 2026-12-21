/**
 * Check an address before saving it (K7-2): does it answer with this product's app config,
 * and is the app on? Reads the same public `/app/config` the gate reads, so the login
 * screen gets the site's name, logo and sign-in doors from one request.
 */

import { sanitizeAuthBlock, type AuthConfig } from '../auth/authConfig';
import { readProductConfig, type ProductProfile } from '../config/productConfig';
import { fetchProductConfig, type FetchProductConfigOptions } from '../gate/productGate';
import { normalizeSiteUrl } from '../api/siteKey';

export type SiteVerdict =
  | { kind: 'ok'; siteUrl: string; name: string; logo?: string; accent?: string; auth: AuthConfig; legal: unknown }
  /** The site answered, but not with this product's app config. */
  | { kind: 'wrong-site' }
  /** Offline, timeout, a host that does not resolve, or a server error (`serverError`): try again. */
  | { kind: 'unreachable'; serverError?: boolean }
  /** The app is off on this site; `message` is the plugin's reason when it gives one. */
  | { kind: 'app-off'; message: string | null };

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

export async function verifySite(
  siteUrl: string,
  profile: ProductProfile,
  options: FetchProductConfigOptions = {}
): Promise<SiteVerdict> {
  const fetched = await fetchProductConfig(siteUrl, profile, options);
  if (!fetched.reachable) {
    return fetched.serverError ? { kind: 'unreachable', serverError: true } : { kind: 'unreachable' };
  }
  const config = fetched.status >= 200 && fetched.status < 300 ? readProductConfig(fetched.body, profile) : null;
  if (!config) {
    return { kind: 'wrong-site' };
  }
  if (!config.app_enabled) {
    return { kind: 'app-off', message: config.disabled?.message || null };
  }
  const site = normalizeSiteUrl(siteUrl);
  const branding = (config.raw.branding ?? {}) as Record<string, unknown>;
  return {
    kind: 'ok',
    siteUrl: site,
    name: text(branding.app_name) ?? text(branding.site_name) ?? text(config.raw.site_name) ?? text(config.raw.name) ?? site.replace(/^https?:\/\//, ''),
    logo: text(branding.logo_url) ?? text(branding.logo),
    accent: text(branding.accent_color) ?? text(branding.accent),
    auth: sanitizeAuthBlock(config.raw),
    // The site's `legal` block, raw; the login screen normalises it with `legalLinks` (1.11.1).
    legal: config.raw.legal ?? null,
  };
}
