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
  /**
   * App icon: path from the app root to a 1024x1024 PNG, e.g. "./brand/acme/icon.png".
   * Unset keeps app.json's `icon`.
   */
  icon?: string;
  /** Android adaptive icon. Replaces app.json's `android.adaptiveIcon` whole, so no default-brand layer leaks in. */
  adaptiveIcon?: { foregroundImage: string; backgroundColor?: string; monochromeImage?: string };
  /**
   * Splash screen, written into the `expo-splash-screen` plugin entry (other options on that
   * entry, such as `resizeMode`, are kept; the entry is added when app.json has none).
   */
  splash?: { image: string; backgroundColor?: string; imageWidth?: number };
}

export function defineBrand<T extends BrandProfile>(profile: T): T;
export function resolveBrand<T extends BrandProfile>(
  env: Record<string, string | undefined>,
  profiles: Record<string, T>
): T;
/**
 * The splash (mark 200 wide; dark mode: the same mark on the dark page colour) and Android's notification icon (the
 * adaptive monochrome mark, tinted `accent`), made the same in every app. brandExpoConfig applies it; an app with its
 * own app.config calls it last.
 */
export function withNativeMarks<C extends object>(config: C, accent?: string): C;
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
