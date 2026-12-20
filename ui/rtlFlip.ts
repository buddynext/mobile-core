/**
 * The transform that mirrors a directional icon in right-to-left layouts. Pure so it is
 * unit-tested in node. It must go on a wrapping View (see DirectionalIcon): scaleX(-1) set
 * directly on a lucide SVG makes the icon vanish.
 */
export function rtlFlip(isRTL: boolean): { transform: [{ scaleX: 1 | -1 }] } {
  return { transform: [{ scaleX: isRTL ? -1 : 1 }] };
}
