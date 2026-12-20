/** haptic(): fires the right expo-haptics call, and stays silent without it or under Reduce Motion. */

const impactAsync = jest.fn(async (_style: unknown) => undefined);
const notificationAsync = jest.fn(async (_type: unknown) => undefined);
let reduceMotion = false;

jest.mock(
  'expo-haptics',
  () => ({
    impactAsync,
    notificationAsync,
    ImpactFeedbackStyle: { Light: 'light' },
    NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
  }),
  { virtual: true }
);
jest.mock('react-native', () => ({
  AccessibilityInfo: { isReduceMotionEnabled: async () => reduceMotion },
}));

import { haptic } from './haptics';

beforeEach(() => {
  impactAsync.mockClear();
  notificationAsync.mockClear();
  reduceMotion = false;
});

it('light is an impact, success and warning are notifications', async () => {
  await haptic('light');
  await haptic('success');
  await haptic('warning');
  expect(impactAsync).toHaveBeenCalledWith('light');
  expect(notificationAsync.mock.calls).toEqual([['success'], ['warning']]);
});

it('is silent when Reduce Motion is on', async () => {
  reduceMotion = true;
  await haptic('light');
  await haptic('success');
  expect(impactAsync).not.toHaveBeenCalled();
  expect(notificationAsync).not.toHaveBeenCalled();
});

it('never rejects when the device refuses', async () => {
  impactAsync.mockRejectedValueOnce(new Error('no haptic engine'));
  await expect(haptic('light')).resolves.toBeUndefined();
});
