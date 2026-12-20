/**
 * Design tokens (1.8.1): spacing, radius, type scale and elevation. The values are the ones
 * the BuddyNext app already uses most (measured across its screens), so adopting them
 * changes no pixels. Colours stay in the semantic theme (useColors).
 */

export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 } as const;

/** Font size and line height per step; weights stay with the component. */
export const type = {
  caption: { fontSize: 12, lineHeight: 16 },
  footnote: { fontSize: 13, lineHeight: 18 },
  subhead: { fontSize: 14, lineHeight: 20 },
  body: { fontSize: 15, lineHeight: 22 },
  callout: { fontSize: 16, lineHeight: 22 },
  headline: { fontSize: 17, lineHeight: 24 },
  title3: { fontSize: 20, lineHeight: 26 },
  title2: { fontSize: 22, lineHeight: 28 },
  title1: { fontSize: 26, lineHeight: 32 },
} as const;

/** Shadows for floating surfaces (iOS shadow* plus Android elevation). */
export const elevation = {
  none: {},
  raised: { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
} as const;

export const tokens = { space, radius, type, elevation } as const;
export type Tokens = typeof tokens;
