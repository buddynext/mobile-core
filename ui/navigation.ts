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

type RestartRouter = {
  canDismiss: () => boolean;
  dismissAll: () => void;
  replace: (href: never) => void;
};

const STEP_MS = 50;
const MOST_STEPS = 20;
const step = () => new Promise<void>((done) => setTimeout(done, STEP_MS));
let running: Promise<void> = Promise.resolve();

/**
 * Leave an account or a community: close every open page, then open `href` in place of the last one, so swiping
 * back never shows a page of the old one.
 *
 * A page with unsaved work lets go a moment later (useLeaveGuard) and repeats the closing. `href` opened before
 * that would be closed with it, so wait for the page.
 */
export function restartAt(router: RestartRouter, href: string | object): Promise<void> {
  running = (async () => {
    if (router.canDismiss()) router.dismissAll();
    for (let i = 0; i < MOST_STEPS && router.canDismiss(); i += 1) await step();
    router.replace(href as never);
  })();
  return running;
}

/** Wait for the restart a community switch causes. A tapped notification opens its page after that. */
export async function afterRestart(): Promise<void> {
  await step(); // the root layout sees the switch on its next draw
  await running;
}
