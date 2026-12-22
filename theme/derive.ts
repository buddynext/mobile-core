/**
 * Accent derivation — the site owner's brand colour turned into usable tokens.
 *
 * The rule, and the reason this file exists at all:
 *
 *   The owner's brand is never repainted on a whim.
 *   Everything DERIVED from it is ours to correct, hue preserved, and reported. That
 *   includes the `accent` fill itself: it is darkened only when a white label cannot
 *   read on it at AA.
 *
 * The four shipped apps all took `accent` and painted it wherever accent was wanted —
 * as a fill, as text, as an icon, in both schemes, unmeasured. That produced three
 * distinct shipped bugs (F2/F3/F4 in UX.md) which are really one mistake: treating a
 * brand token as a palette.
 */

import {
  adjustLightness,
  contrastRatio,
  minContrast,
  mix,
  parseHex,
  readableForeground,
  toHex,
  type RGB,
} from './primitives';

const WHITE: RGB = { r: 255, g: 255, b: 255 };
const BLACK: RGB = { r: 0, g: 0, b: 0 };

/** WCAG AA for body text and icons that carry meaning. */
export const AA_TEXT = 4.5;
/** WCAG AA for UI boundaries, focus rings, and large text. */
export const AA_UI = 3.0;

/**
 * BuddyNext violet. Also what Free's `Theme/Appearance.php` treats as "unset".
 */
export const DEFAULT_ACCENT = '#7C3AED';

export interface Correction {
  /** The token that had to move. Never `accent`. */
  token: string;
  /** What the owner's accent would have produced. */
  requested: string;
  /** What actually ships. */
  shipped: string;
  /** Human-readable why, for Settings > About > Theme diagnostics. */
  reason: string;
}

export interface AccentTokens {
  /** The fill for filled controls: the owner's brand, or the same hue darkened until white reads on it at AA. */
  accent: string;
  /** The label on a filled accent control. Always white (see whiteLabelFill). */
  accentFg: string;
  /** The accent as text/icon on a background. Lightness-corrected, hue kept. */
  accentInk: string;
  /** The accent as a 3:1 boundary. Outlines, focus rings, dividers that carry meaning. */
  accentBorder: string;
  /**
   * Can the accent carry a FILLED treatment on this scheme's surfaces?
   *
   * False means the fill is invisible as a shape, NOT
   * that its label is unreadable — `accentFg` guarantees the label always works. The
   * answer to a failing fill is an OUTLINED control, which is why this is a token the
   * Button reads and not an error. On the surfaces we ship it is always true: a fill that is
   * too dark is lightened first.
   */
  accentMeetsAA: boolean;
}

export interface AccentDerivation {
  tokens: AccentTokens;
  corrections: Correction[];
  usedFallback: boolean;
}

/**
 * A fill that carries a WHITE label: the colour itself when white already reads on it at
 * AA, else the same hue darkened just until it does. One rule for every filled token in the
 * scheme (accent buttons, danger badges): a filled control never carries a dark label.
 */
export function whiteLabelFill(fill: RGB): RGB {
  if (contrastRatio(WHITE, fill) >= AA_TEXT) {
    return fill;
  }
  for (let keep = 0.99; keep >= 0.4; keep -= 0.01) {
    const candidate = mix(fill, BLACK, keep);
    if (contrastRatio(WHITE, candidate) >= AA_TEXT) {
      return candidate;
    }
  }
  return fill;
}

/**
 * Derive the accent tokens for one scheme.
 *
 * `backgrounds` must list EVERY surface these tokens can land on — page, card, sunken.
 * Deriving against one background ships a token that fails on the others: in dark,
 * `surface` is lighter than `bg`; in light, `surfaceSunken` is darker. Both directions
 * have bitten us.
 */
export function deriveAccent(input: string, backgrounds: RGB[]): AccentDerivation {
  const parsed = parseHex(input);
  const usedFallback = parsed === null;
  const accent = parsed ?? parseHex(DEFAULT_ACCENT)!;

  const corrections: Correction[] = [];

  /**
   * Move a derived token to `target` only if it does not already clear it. The guard
   * matters: without it, a perfectly good accent gets snapped to the nearest scan step
   * and the owner's brand is quietly nudged for no reason.
   */
  const derive = (token: string, target: number, reason: string): string => {
    if (minContrast(accent, backgrounds) >= target) {
      return toHex(accent);
    }

    const corrected = adjustLightness(accent, backgrounds, target);
    if (!corrected) {
      // Unreachable for the surfaces we ship, but a null here would mean shipping an
      // unreadable token. Fall back to a guaranteed-readable neutral and say so.
      const fallback = readableForeground(backgrounds[0]!);
      corrections.push({
        token,
        requested: toHex(accent),
        shipped: toHex(fallback),
        reason: `${reason} No lightness of this hue could reach ${target}:1; fell back to a neutral.`,
      });
      return toHex(fallback);
    }

    corrections.push({
      token,
      requested: toHex(accent),
      shipped: toHex(corrected),
      reason,
    });
    return toHex(corrected);
  };

  const accentInk = derive(
    'accentInk',
    AA_TEXT,
    'The accent is not readable as text on this scheme\'s surfaces. Lightness rotated, hue preserved.'
  );

  const accentBorder = derive(
    'accentBorder',
    AA_UI,
    'The accent is not distinguishable as a boundary on this scheme\'s surfaces. Lightness rotated, hue preserved.'
  );

  // Every scheme: a filled accent carries a WHITE label (owner, 2026-12-21: black on a mid-blue
  // fill read as unreadable on iPhone in light, and as dark-on-dark in dark). If white cannot
  // reach AA on the brand, the FILL alone is darkened, hue kept, just until it can; ink and
  // border still come from the brand above.
  // A fill too dark to stand out from a dark page is lightened, hue kept, just until it does. At
  // that point (3:1) a white label still has well over 4.5:1, so a main button is always filled.
  const labelled = whiteLabelFill(accent);
  const visible = minContrast(labelled, backgrounds) >= AA_UI ? labelled : adjustLightness(labelled, backgrounds, AA_UI);
  const fill = visible && contrastRatio(WHITE, visible) >= AA_TEXT ? visible : labelled;
  if (fill !== accent) {
    corrections.push({
      token: 'accent',
      requested: toHex(accent),
      shipped: toHex(fill),
      reason:
        fill === labelled
          ? `Your accent was darkened to ${toHex(fill)} for readable buttons: white labels need 4.5:1 on filled controls. Hue preserved; links, icons and borders still derive from your accent.`
          : `Your accent was lightened to ${toHex(fill)} on this scheme: a filled control needs 3:1 against the page to be seen. Hue preserved.`,
    });
  }

  return {
    tokens: {
      accent: toHex(fill),
      // whiteLabelFill reaches AA on every sRGB colour (white itself ends at #747474, 4.67:1);
      // fillPairs.test.ts measures it across the accent corpus.
      accentFg: toHex(WHITE),
      accentInk,
      accentBorder,
      accentMeetsAA: minContrast(fill, backgrounds) >= AA_UI,
    },
    corrections,
    usedFallback,
  };
}
