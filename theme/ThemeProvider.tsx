/**
 * ThemeProvider — the React glue over the pure theme.
 *
 * Everything hard already happened elsewhere and is tested: `buildTheme` derives the
 * palette (contrast.test.ts), `resolveScheme` decides light vs dark (scheme.test.ts).
 * This file only wires those to the device: it reads the system scheme, the writing
 * direction, and the reduce-motion setting, and re-renders when any of them changes.
 *
 * Kept deliberately thin. The temptation in the shipped apps was to compute colours in
 * the provider; here the provider computes NOTHING it could get wrong — it calls
 * buildTheme(accent, resolveScheme(...)) and hands the result down. If a colour is wrong,
 * the bug is in the tested pure layer, not in a component nobody tests.
 *
 * NOTE: this is the one `mobile-core` file that imports React + react-native, so the
 * node jest suite never imports it (it would pull the RN runtime into a node env). It is
 * verified on-device, following the same split the app scaffold uses.
 */

import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import {
  Appearance,
  Platform,
  useColorScheme,
  useWindowDimensions,
  AccessibilityInfo,
} from 'react-native';

import { buildTheme, withAccent, type Theme } from './index';
import {
  hasChosenScheme,
  nativeScheme,
  resolveScheme,
  type ColorSchemePref,
  type ServerSchemeDefault,
} from './scheme';
import { useReducedMotion } from './useReducedMotion';
import { useIsRTL } from '../ui/useIsRTL';

export interface ThemeContextValue {
  theme: Theme;
  /** The member's stored preference — null means never chosen. */
  schemePref: ColorSchemePref;
  /** True once the member has made any explicit choice. */
  schemeChosen: boolean;
  /**
   * Whether animation should play. Driven by the OS reduce-motion setting — an
   * accessibility need, honoured app-wide, never a per-screen decision.
   */
  motionEnabled: boolean;
  /** RTL is a device/locale fact, surfaced here so components read it from one place. */
  isRTL: boolean;
  /** The OS text size. Read it from here so a change in Settings re-renders at once. */
  fontScale: number;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  /** The site's brand accent from app-config. Empty string ⇒ buildTheme uses its default. */
  accent: string;
  /** app-config `branding.color_scheme_default`. */
  serverDefault: ServerSchemeDefault;
  /** The member's stored preference (from the session store). */
  schemePref: ColorSchemePref;
  children: ReactNode;
}

export function ThemeProvider({
  accent,
  serverDefault,
  schemePref,
  children,
}: ThemeProviderProps) {
  // useColorScheme re-renders on the OS light/dark switch. It can briefly be null during
  // a transition; treat that as light, the safer default surface.
  const systemScheme = useColorScheme() ?? 'light';
  const reducedMotion = useReducedMotion();
  const isRTL = useIsRTL();

  // fontScale is part of the value so a text-size change in iOS Settings re-renders every
  // consumer at once; without it, isLargeText and clampLines stayed stale until a relaunch.
  const { fontScale } = useWindowDimensions();

  // The keyboard, date pickers and alerts are drawn by the phone, in the phone's own scheme: without this
  // they stay light in an app set to Dark. Following the phone hands the decision back to it.
  const native = nativeScheme(schemePref, serverDefault);
  useEffect(() => {
    if (Platform.OS !== 'web') Appearance.setColorScheme(native);
  }, [native]);

  const value = useMemo<ThemeContextValue>(() => {
    const scheme = resolveScheme(schemePref, serverDefault, systemScheme);
    return {
      theme: buildTheme(accent, scheme),
      schemePref,
      schemeChosen: hasChosenScheme(schemePref),
      motionEnabled: !reducedMotion,
      isRTL,
      fontScale,
    };
  }, [accent, serverDefault, schemePref, systemScheme, reducedMotion, isRTL, fontScale]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** The current theme in another site's colour, light or dark unchanged. No colour, or not a hex one: the current theme. */
export function AccentTheme({ accent, children }: { accent: string | undefined; children: ReactNode }) {
  const parent = useTheme();
  const value = useMemo(() => ({ ...parent, theme: withAccent(parent.theme, accent) }), [parent, accent]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Read the theme. Throws if used outside a provider — a component rendering without a
 * theme is a wiring bug that should fail loudly at dev time, not paint with undefined
 * colours.
 */
export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error('useTheme must be used within a <ThemeProvider>.');
  }
  return value;
}

/** Convenience for the common case — just the colours. */
export function useColors() {
  return useTheme().theme.colors;
}

// Re-exported so a consumer needs only this module for the accessibility helper too.
export { AccessibilityInfo };
