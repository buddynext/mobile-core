/**
 * The three starts, render-free: React's effect runs at once and expo-notifications is a fake
 * that lets the test fire a cold-start tap, a warm tap and a push that arrives in front.
 */

const listeners: { tap?: (r: unknown) => void; received?: (n: unknown) => void } = {};
let lastResponse: unknown = null;
const cleared = jest.fn();

/** Refs kept between renders: set to a list to render the same hook twice, null for a fresh one each time. */
let mockRefs: { current: unknown }[] | null = null;
let mockSlot = 0;

jest.mock('react', () => ({
  useRef: (value: unknown) => (mockRefs ? (mockRefs[mockSlot++] ??= { current: value }) : { current: value }),
  useEffect: (fn: () => void) => fn(),
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-notifications', () => ({
  getLastNotificationResponseAsync: async () => lastResponse,
  clearLastNotificationResponseAsync: async () => cleared(),
  addNotificationResponseReceivedListener: (fn: (r: unknown) => void) => {
    listeners.tap = fn;
    return { remove: () => undefined };
  },
  addNotificationReceivedListener: (fn: (n: unknown) => void) => {
    listeners.received = fn;
    return { remove: () => undefined };
  },
  getPermissionsAsync: async () => ({ granted: false, canAskAgain: false }),
  requestPermissionsAsync: jest.fn(),
}));

import { askPushPermission, usePushTaps } from './index';

const push = (data: Record<string, unknown>) => ({ request: { content: { title: 'New reply', body: 'Hi', data } } });

describe('usePushTaps', () => {
  it('cold start: the launching tap is routed once and cleared', async () => {
    lastResponse = { notification: push({ type: 'post', id: '1' }) };
    const onTap = jest.fn();
    usePushTaps({ onTap });
    await new Promise((r) => setTimeout(r, 0));
    expect(onTap).toHaveBeenCalledWith({ type: 'post', id: '1' });
    expect(cleared).toHaveBeenCalled();
  });

  it('a tap while the app starts waits until it is ready, then is handled once', async () => {
    lastResponse = { notification: push({ type: 'post', id: '4' }) };
    const onTap = jest.fn();
    const render = (ready: boolean) => {
      mockSlot = 0;
      usePushTaps({ onTap, ready });
    };
    mockRefs = [];
    render(false);
    await new Promise((r) => setTimeout(r, 0));
    expect(onTap).not.toHaveBeenCalled();

    lastResponse = null;
    render(true);
    render(true);
    await new Promise((r) => setTimeout(r, 0));
    mockRefs = null;
    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onTap).toHaveBeenCalledWith({ type: 'post', id: '4' });
  });

  it('warm tap routes; a push in front goes to the banner, never to navigation', async () => {
    lastResponse = null;
    const onTap = jest.fn();
    const onForeground = jest.fn();
    usePushTaps({ onTap, onForeground });
    await new Promise((r) => setTimeout(r, 0));

    listeners.received!(push({ type: 'post', id: '2' }));
    expect(onTap).not.toHaveBeenCalled();
    expect(onForeground).toHaveBeenCalledWith({ title: 'New reply', body: 'Hi', data: { type: 'post', id: '2' } });

    listeners.tap!({ notification: push({ type: 'post', id: '3' }) });
    expect(onTap).toHaveBeenCalledWith({ type: 'post', id: '3' });
  });
});

describe('askPushPermission', () => {
  it('a denial the OS will not ask again resolves denied without prompting or throwing', async () => {
    await expect(askPushPermission()).resolves.toBe('denied');
  });
});
