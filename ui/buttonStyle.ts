/**
 * Button treatment resolution — the F2 fix, as a pure function.
 *
 * F2 in the shipped apps: `accentMeetsAA` was computed, exported, documented, and then
 * never read. Button always filled with the accent, so a pale-yellow brand shipped a
 * filled button with an unreadable-as-a-shape fill. The fix is not more colour maths —
 * the theme already tells us whether the accent can carry a fill — it is WIRING that
 * answer into the one place that draws a button.
 *
 * So this reads `colors.accentMeetsAA` and picks filled vs outlined. Pure and node-tested
 * because the F2 regression is exactly "the component stopped reading the flag", and a
 * unit test on this function catches that where a screenshot might not.
 */

import type { Colors } from '../theme';
import { contrastRatio, mix, parseHex, toHex } from '../theme/primitives';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonTreatment {
  backgroundColor: string;
  /** Text/icon colour. Always AA against backgroundColor by construction. */
  color: string;
  borderColor: string;
  borderWidth: number;
}

const OUTLINE_WIDTH = 1.5;

/**
 * Resolve the visual treatment for a button variant against a theme.
 *
 * primary — FILLED with the brand accent when the accent can carry a fill
 * (`accentMeetsAA`), so the owner's colour is the button. When it cannot, the button
 * renders OUTLINED with `accentInk` text on `accentBorder` — the non-destructive answer
 * that keeps the brand hue and stays readable, instead of a filled shape nobody can see.
 *
 * secondary — always a neutral outline; it is not competing for attention.
 *
 * ghost — text only, in `accentInk` (readable accent-as-ink, never raw accent — that is
 * the F3 invisible-retry-button bug).
 */
export function resolveButtonTreatment(
  variant: ButtonVariant,
  colors: Colors,
  disabled = false
): ButtonTreatment {
  const t = enabledTreatment(variant, colors);
  return disabled ? dimTreatment(t, colors.bg) : t;
}

/** A disabled label still reads (3:1, the large-text/UI floor); it just reads as quieter. */
const DISABLED_MIN_CONTRAST = 3;
const DISABLED_FILL_KEEP = 0.45;
const DISABLED_LABEL_KEEP = 0.75;
const DISABLED_INK_KEEP = 0.6;

/**
 * Disabled = the same treatment faded toward the page in solid colours, never a layer
 * opacity. Opacity on the whole button blends a white label into a dark fill and reads as
 * dark text on a dark-mode fill (the dimmed Sign in, 2026-12-21). Here a filled label keeps
 * most of its own colour (dimmed white in dark) and the fill fades only as far as the label
 * still clears 3:1; outlined text and borders fade toward the page with the same floor.
 */
function dimTreatment(t: ButtonTreatment, pageHex: string): ButtonTreatment {
  const page = parseHex(pageHex);
  const fade = (hex: string, keep: number) => {
    const c = parseHex(hex);
    return c && page ? toHex(mix(c, page, keep)) : hex;
  };
  const reads = (fg: string, bg: string) => {
    const a = parseHex(fg);
    const b = parseHex(bg);
    return !a || !b || contrastRatio(a, b) >= DISABLED_MIN_CONTRAST;
  };
  // The least fade from `keep` up that still reads; full colour when nothing fainter does.
  const settle = (keep: number, pick: (k: number) => boolean) => {
    for (let k = keep; k < 1; k += 0.05) {
      if (pick(k)) return k;
    }
    return 1;
  };

  if (t.backgroundColor !== 'transparent') {
    const color = fade(t.color, DISABLED_LABEL_KEEP);
    const keep = settle(DISABLED_FILL_KEEP, (k) => reads(color, fade(t.backgroundColor, k)));
    const backgroundColor = fade(t.backgroundColor, keep);
    return { ...t, backgroundColor, color, borderColor: fade(t.borderColor, keep) };
  }
  const keep = settle(DISABLED_INK_KEEP, (k) => reads(fade(t.color, k), pageHex));
  return {
    ...t,
    color: fade(t.color, keep),
    borderColor: t.borderColor === 'transparent' ? t.borderColor : fade(t.borderColor, keep),
  };
}

function enabledTreatment(variant: ButtonVariant, colors: Colors): ButtonTreatment {
  switch (variant) {
    case 'primary':
      return colors.accentMeetsAA
        ? {
            backgroundColor: colors.accent,
            color: colors.accentFg,
            borderColor: colors.accent,
            borderWidth: 0,
          }
        : {
            backgroundColor: 'transparent',
            color: colors.accentInk,
            borderColor: colors.accentBorder,
            borderWidth: OUTLINE_WIDTH,
          };

    case 'secondary':
      return {
        backgroundColor: 'transparent',
        color: colors.ink,
        borderColor: colors.lineStrong,
        borderWidth: OUTLINE_WIDTH,
      };

    case 'ghost':
      return {
        backgroundColor: 'transparent',
        color: colors.accentInk,
        borderColor: 'transparent',
        borderWidth: 0,
      };

    case 'danger':
      // Outlined, never filled: `danger` is a dark red in light scheme but a LIGHT red
      // in dark scheme, so no single fill/text pairing passes AA in both. Outline with
      // danger ink reads as destructive in either — and a destructive CTA gains nothing
      // from a fill except accidental tappability.
      return {
        backgroundColor: 'transparent',
        color: colors.danger,
        borderColor: colors.danger,
        borderWidth: OUTLINE_WIDTH,
      };
  }
}
