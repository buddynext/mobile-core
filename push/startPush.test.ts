/** iOS fires the token listener after every request for the device token, as this fake does. */

const mockAsked = jest.fn();
let mockListener: ((device: { type: string; data: string }) => void) | undefined;
const mockRegister = jest.fn(async (..._args: unknown[]) => undefined);

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('react', () => ({}));
jest.mock('./registerPush', () => ({ registerPush: (...args: unknown[]) => mockRegister(...args), unregisterPush: jest.fn() }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: async () => ({ granted: true, canAskAgain: true }),
  getExpoPushTokenAsync: async ({ devicePushToken }: { devicePushToken?: { data: string } }) => {
    mockAsked();
    if (!devicePushToken && mockAsked.mock.calls.length < 50) mockListener?.({ type: 'ios', data: 'device-1' });
    return { data: `Expo[${devicePushToken?.data ?? 'device-1'}]` };
  },
  addPushTokenListener: (fn: typeof mockListener) => {
    mockListener = fn;
    return { remove: () => undefined };
  },
}));

import { startPush } from './index';

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

it('a new device token is registered once, without asking for it again', async () => {
  await startPush({ siteUrl: 'https://a.test', push: {} as never, appId: 'app', projectId: 'p' });
  expect(mockRegister).toHaveBeenCalledTimes(1);

  mockListener?.({ type: 'ios', data: 'device-2' });
  await settle();
  expect(mockAsked).toHaveBeenCalledTimes(2);
  expect(mockRegister).toHaveBeenCalledTimes(2);
  expect(mockRegister.mock.calls[1]?.[0]).toMatchObject({ token: 'Expo[device-2]' });

  mockListener?.({ type: 'ios', data: 'device-2' });
  await settle();
  expect(mockRegister).toHaveBeenCalledTimes(2);
});
