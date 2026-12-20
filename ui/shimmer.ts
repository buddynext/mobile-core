/**
 * The skeleton shimmer decision (1.10.0): a slow opacity pulse, or a still block when the
 * member has Reduce Motion on. Pure so the rule is tested without a renderer.
 */

export type ShimmerPlan = { animate: false; opacity: number } | { animate: true; from: number; to: number; durationMs: number };

export function shimmerPlan(motionEnabled: boolean): ShimmerPlan {
  return motionEnabled ? { animate: true, from: 1, to: 0.5, durationMs: 800 } : { animate: false, opacity: 1 };
}
