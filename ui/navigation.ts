/**
 * backOrHome — the one back action for every screen.
 *
 * A screen opened from a push notification or a deep link has no history, so a plain
 * router.back() does nothing and the back button is dead. This goes back when there is
 * somewhere to go, and replaces to home when there is not.
 *
 * Router-agnostic (no expo-router import): pass the app's router, which satisfies this shape.
 *   <ScreenHeader title="…" onBack={() => backOrHome(router)} />
 */

export interface BackRouter {
  canGoBack(): boolean;
  back(): void;
  replace(href: string): void;
}

export function backOrHome(router: BackRouter, home = '/'): void {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(home);
  }
}

/**
 * For `tabBarLabelStyle` in a bottom tab bar's screenOptions. The bar is 1pt shorter than its icon
 * plus label, so the label's box shrank and cut the letters ("Applications" lost the end of its p's).
 */
export const tabBarLabelStyle = { lineHeight: 13, flexShrink: 0 } as const;
