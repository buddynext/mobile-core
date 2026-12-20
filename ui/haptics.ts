/**
 * `haptic(kind)` (1.10.0): one tap of feedback over `expo-haptics`.
 *
 * `light` for a small confirmation (a vote, opening the reaction picker, picking a reaction),
 * `success` for a finished action (send, join, accept), `warning` for an error toast.
 * `expo-haptics` is an optional peer, loaded at runtime: without it this does nothing. It is
 * also silent when the OS reports Reduce Motion is on, and never throws or rejects, so a
 * caller can fire it without awaiting or catching.
 */

export type HapticKind = 'light' | 'success' | 'warning';

interface ExpoHapticsModule {
  impactAsync(style: unknown): Promise<void>;
  notificationAsync(type: unknown): Promise<void>;
  ImpactFeedbackStyle?: { Light?: unknown };
  NotificationFeedbackType?: { Success?: unknown; Warning?: unknown };
}

interface AccessibilityModule {
  AccessibilityInfo?: { isReduceMotionEnabled?: () => Promise<boolean> };
}

function load<T>(name: 'expo-haptics' | 'react-native'): T | null {
  // Optional peers: required lazily so an app without them still bundles and runs.
  if (name === 'expo-haptics') {
    try {
      return require('expo-haptics') as T;
    } catch {
      return null;
    }
  }
  try {
    return require('react-native') as T;
  } catch {
    return null;
  }
}

async function reduceMotionOn(): Promise<boolean> {
  try {
    return (await load<AccessibilityModule>('react-native')?.AccessibilityInfo?.isReduceMotionEnabled?.()) === true;
  } catch {
    return false;
  }
}

export async function haptic(kind: HapticKind): Promise<void> {
  const haptics = load<ExpoHapticsModule>('expo-haptics');
  if (!haptics || (await reduceMotionOn())) {
    return;
  }
  try {
    if (kind === 'light') {
      await haptics.impactAsync(haptics.ImpactFeedbackStyle?.Light ?? 'light');
    } else {
      const types = haptics.NotificationFeedbackType;
      await haptics.notificationAsync(kind === 'success' ? types?.Success ?? 'success' : types?.Warning ?? 'warning');
    }
  } catch {
    // A device without a haptic engine, or the OS turned haptics off: nothing to do.
  }
}
