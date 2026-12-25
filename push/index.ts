/**
 * `@buddynext/mobile-core/push` (1.9.0): the React Native half of push. Needs the optional
 * peer `expo-notifications`; the decisions (`routePush`, `actOnPush`,
 * `registerPush`, `invalidateForPush`) are on the node barrel.
 *
 * - `askPushPermission()` never throws and never prompts once the OS says it cannot ask again.
 * - `startPush()` gets the Expo token, registers it, re-registers when it changes, and adds
 *   the `push-token` sign-out cleanup. Call it once per signed-in site.
 * - `usePushTaps()` handles the tap that cold-started the app, warm taps, and pushes that
 *   arrive while the app is in front (handed to `onForeground` for an in-app banner, never
 *   navigated to).
 */

import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { registerSignOutCleanup } from '../session/cleanup';
import { registerPush, unregisterPush, type PushRouteProfile } from './registerPush';

export type PushPermission = 'granted' | 'denied' | 'undetermined';

// The PermissionResponse fields, typed here: expo-modules-core (where they are declared) is the app's, not a kit dependency.
type Permission = { granted: boolean; canAskAgain: boolean };

/**
 * The OS permission, asking only when `ask` is true and the OS still allows a prompt. A
 * denial (or a simulator without push) resolves `denied`; it never throws.
 */
export async function askPushPermission({ ask = true }: { ask?: boolean } = {}): Promise<PushPermission> {
  try {
    const current = (await Notifications.getPermissionsAsync()) as unknown as Permission;
    if (current.granted) {
      return 'granted';
    }
    if (!ask || !current.canAskAgain) {
      return current.canAskAgain ? 'undetermined' : 'denied';
    }
    return ((await Notifications.requestPermissionsAsync()) as unknown as Permission).granted ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Show pushes that arrive in front as the app's own banner, not the system alert. Call once at startup. */
export function showForegroundPushInApp(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export interface StartPushOptions {
  siteUrl: string;
  push: PushRouteProfile;
  /** The app's name from the brand profile (`brand.slug`, e.g. 'buddynext'), never a per-install id. */
  appId: string;
  /** The EAS project id; without it no Expo token can be minted and push stays off. */
  projectId?: string;
  locale?: string;
  /** Prompt for permission now (default true). Pass false to register only when already allowed. */
  ask?: boolean;
}

/**
 * Register this device on `siteUrl` and keep it registered as the token changes. Resolves the
 * stop function, or null when push is off (denied, no project id, a simulator, a refused
 * request). Never throws.
 */
export async function startPush({ siteUrl, push, appId, projectId, locale, ask = true }: StartPushOptions): Promise<(() => void) | null> {
  // Before the app-password revoke: the delete needs the member's header to still work.
  registerSignOutCleanup('push-token', unregisterPush, { order: -1 });
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Default',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    if (!projectId || (await askPushPermission({ ask })) !== 'granted') {
      return null;
    }
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    let last = '';
    const register = async (devicePushToken?: Notifications.DevicePushToken) => {
      const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId, devicePushToken });
      if (token && token !== last) {
        last = token;
        await registerPush({ token, app_id: appId, platform, locale }, { siteUrl, push });
      }
    };
    await register();
    // The device token rotated (restore, reinstall of a dependency): mint and register again. Hand on the token
    // we were given: asking iOS for it fires this listener again, an endless loop that kept the processor busy.
    const sub = Notifications.addPushTokenListener((device) => void register(device).catch(() => undefined));
    return () => sub.remove();
  } catch {
    // getExpoPushTokenAsync throws on a simulator or without the push entitlement: no push.
    return null;
  }
}

type PushData = Record<string, unknown> | undefined;

export interface PushTapHandlers {
  /** The member tapped a push (warm, or the one that cold-started the app). */
  onTap(data: PushData): void;
  /** A push arrived while the app is in front: show a banner, refresh what it names. Never navigate. */
  onForeground?(content: { title: string | null; body: string | null; data: PushData }): void;
  /**
   * False while the app starts: a tap is held and handled once this turns true. Before the saved sign-in is read,
   * a member who is signed in would be told to sign in. Leave out when mounted in the signed-in shell.
   */
  ready?: boolean;
}

/** Wire the three starts. Mount once, in the signed-in shell. */
export function usePushTaps(handlers: PushTapHandlers): void {
  const latest = useRef(handlers);
  latest.current = handlers;
  const ready = handlers.ready !== false;
  const held = useRef<{ data: PushData } | null>(null);
  const tap = (data: PushData) => {
    if (latest.current.ready === false) held.current = { data };
    else latest.current.onTap(data);
  };

  useEffect(() => {
    if (!ready || !held.current) {
      return;
    }
    const { data } = held.current;
    held.current = null;
    latest.current.onTap(data);
  }, [ready]);

  useEffect(() => {
    // No push taps on web: expo-notifications throws UnavailabilityError there, which broke every app's web build.
    if (Platform.OS === 'web') {
      return;
    }
    let cancelled = false;
    // The tap that launched the app arrives before this listener exists: read it once, then clear it.
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!response || cancelled) {
        return;
      }
      void Notifications.clearLastNotificationResponseAsync();
      tap(response.notification.request.content.data as PushData);
    });
    const taps = Notifications.addNotificationResponseReceivedListener((response) => {
      void Notifications.clearLastNotificationResponseAsync();
      tap(response.notification.request.content.data as PushData);
    });
    const received = Notifications.addNotificationReceivedListener((notification) => {
      const { title, body, data } = notification.request.content;
      latest.current.onForeground?.({ title, body, data: data as PushData });
    });
    return () => {
      cancelled = true;
      taps.remove();
      received.remove();
    };
  }, []);
}
