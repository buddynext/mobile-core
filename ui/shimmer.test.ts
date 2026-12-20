/** Skeleton shimmer: off under Reduce Motion, a gentle pulse otherwise. */
import { shimmerPlan } from './shimmer';

it('is a still block when Reduce Motion is on', () => {
  expect(shimmerPlan(false)).toEqual({ animate: false, opacity: 1 });
});

it('pulses between full and half opacity when motion is allowed', () => {
  expect(shimmerPlan(true)).toMatchObject({ animate: true, from: 1, to: 0.5 });
});
