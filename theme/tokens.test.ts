import { elevation, radius, space, tokens, type } from './tokens';

describe('design tokens', () => {
  it('spacing and radius climb', () => {
    const climbs = (values: number[]) => values.every((v, i) => i === 0 || v > values[i - 1]);
    expect(climbs(Object.values(space))).toBe(true);
    expect(climbs(Object.values(radius))).toBe(true);
  });

  it('every type step has a line height at least its size', () => {
    for (const step of Object.values(type)) {
      expect(step.lineHeight).toBeGreaterThanOrEqual(step.fontSize);
    }
  });

  it('keeps the values the BuddyNext app uses', () => {
    expect([space.sm, space.md, space.lg, radius.md, type.body.fontSize]).toEqual([8, 12, 16, 12, 15]);
    expect(elevation.raised.elevation).toBe(4);
    expect(tokens.space).toBe(space);
  });
});
