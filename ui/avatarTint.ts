/**
 * The initials tint for an Avatar fallback: a soft per-name background and a text colour
 * searched, not guessed, until it clears WCAG AA (4.5:1) on it. Hue alone decides how
 * bright a tint looks (yellow-greens are far brighter than blues), so a fixed lightness
 * cannot hold the ratio across all 360 hues.
 */

import { contrastRatio, toHex, type RGB } from '../theme/primitives';

const AA = 4.5;

/** Stable hue from the name, so each member's fallback is consistent and distinguishable. */
export function hueFor(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) % 360;
  }
  return h;
}

export function hslToRgb(h: number, s: number, l: number): RGB {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return { r: f(0), g: f(8), b: f(4) };
}

export function avatarTint(hue: number, dark: boolean): { backgroundColor: string; color: string; ratio: number } {
  const bg = hslToRgb(hue, 0.45, dark ? 0.22 : 0.88);
  // Walk the text lightness away from the background one step at a time until AA holds.
  for (let step = 0; step <= 100; step++) {
    const l = dark ? 0.8 + step / 100 : 0.32 - step / 100;
    const fg = hslToRgb(hue, 0.55, Math.min(1, Math.max(0, l)));
    const ratio = contrastRatio(fg, bg);
    if (ratio >= AA || step === 100) {
      return { backgroundColor: toHex(bg), color: toHex(fg), ratio };
    }
  }
  /* istanbul ignore next */
  throw new Error('unreachable');
}

/** One or two letters for a name, or '' when it has none. Marks and emoji are left out: "[deleted]" is DE, not "[D". */
export function initials(name: string): string {
  const parts = name.split(/\s+/).map((part) => part.match(/[\p{L}\p{N}]/gu) ?? []).filter((letters) => letters.length > 0);
  if (parts.length === 0) return '';
  const picked = parts.length === 1 ? parts[0]!.slice(0, 2) : [parts[0]![0]!, parts[parts.length - 1]![0]!];
  return picked.join('').toUpperCase();
}
