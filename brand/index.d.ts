import type { ProductProfile } from '../config/productConfig';

/** One store app, white-label app or custom build. The only place names, ids and colours live. */
export interface BrandProfile {
  /** Profile key, e.g. "default" or "acme". */
  id: string;
  /** App name on the home screen and in the stores. */
  name: string;
  /** Expo slug. */
  slug: string;
  /** URL scheme for deep links and the sign-in redirect, e.g. "buddynextapp". */
  scheme: string;
  /** iOS bundle id (reverse-DNS). */
  bundleId: string;
  /** Android package; defaults to `bundleId`. */
  androidPackage?: string;
  /** Default accent before the site's branding loads (#RRGGBB). */
  accent?: string;
  /** White-label build for one site: skips site connect. */
  lockedSiteUrl?: string;
  /** Module ids this build mounts, in order. No duplicates. */
  modules?: string[];
  /** Build-time feature defaults. */
  features?: Record<string, boolean>;
  /** The plugin this app talks to: namespace, config path and the optional `unwrap` hook. */
  product: ProductProfile;
}

export function defineBrand<T extends BrandProfile>(profile: T): T;
export function resolveBrand<T extends BrandProfile>(
  env: Record<string, string | undefined>,
  profiles: Record<string, T>
): T;
export function brandExpoConfig<C extends object>(
  brand: BrandProfile,
  base: C
): C & {
  name: string;
  slug: string;
  scheme: string;
  ios: { bundleIdentifier: string; [key: string]: unknown };
  android: { package: string; [key: string]: unknown };
  extra: { brand: string; [key: string]: unknown };
};
