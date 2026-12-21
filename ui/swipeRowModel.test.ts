/** SwipeRow decisions: RTL mirroring, gesture capture, clamping, settling, screen-reader actions and tone colours. */
import {
  clampOffset,
  findSwipeAction,
  settleOffset,
  shouldCaptureSwipe,
  swipeA11yActions,
  swipeActionColors,
  toPhysical,
  type SwipeAction,
} from './swipeRowModel';
import type { Colors } from '../theme/semantic';

describe('SwipeRow model', () => {
  it('mirrors offsets under RTL only', () => {
    expect(toPhysical(30, false)).toBe(30);
    expect(toPhysical(30, true)).toBe(-30);
  });

  it('captures a clear horizontal drag, never a vertical scroll or a jitter', () => {
    expect(shouldCaptureSwipe(30, 5)).toBe(true);
    expect(shouldCaptureSwipe(-30, 5)).toBe(true);
    expect(shouldCaptureSwipe(8, 0)).toBe(false);
    expect(shouldCaptureSwipe(20, 18)).toBe(false);
  });

  it('clamps to the revealed actions, and to 0 on a side with none', () => {
    expect(clampOffset(500, 80, 160)).toBe(80);
    expect(clampOffset(-500, 80, 160)).toBe(-160);
    expect(clampOffset(40, 0, 160)).toBe(0);
    expect(clampOffset(-40, 80, 0)).toBe(0);
  });

  it('settles open past half or on a flick, else closed', () => {
    expect(settleOffset(50, 0, 80, 160)).toBe(80);
    expect(settleOffset(20, 0, 80, 160)).toBe(0);
    expect(settleOffset(20, 0.9, 80, 160)).toBe(80);
    expect(settleOffset(-90, 0, 80, 160)).toBe(-160);
    expect(settleOffset(-30, -0.9, 80, 160)).toBe(-160);
    expect(settleOffset(-30, 0.9, 80, 160)).toBe(0);
    expect(settleOffset(50, 0, 0, 160)).toBe(0);
  });

  it('gives screen readers every action, with names that cannot clash with activate', () => {
    const del = jest.fn();
    const actions: SwipeAction[] = [{ key: 'activate', label: 'Pin', onPress: jest.fn() }, { key: 'delete', label: 'Delete', onPress: del }];
    expect(swipeA11yActions(actions)).toEqual([{ name: 'swipe:activate', label: 'Pin' }, { name: 'swipe:delete', label: 'Delete' }]);
    expect(findSwipeAction(actions, 'swipe:delete')?.onPress).toBe(del);
    expect(findSwipeAction(actions, 'activate')).toBeUndefined();
  });

  it('colours each tone from tokens', () => {
    const c = { accent: 'A', accentFg: 'AF', dangerBg: 'DB', danger: 'D', surfaceSunken: 'S', ink: 'I' } as unknown as Colors;
    expect(swipeActionColors(undefined, c)).toEqual({ bg: 'A', fg: 'AF' });
    expect(swipeActionColors('destructive', c)).toEqual({ bg: 'DB', fg: 'D' });
    expect(swipeActionColors('neutral', c)).toEqual({ bg: 'S', fg: 'I' });
  });
});
