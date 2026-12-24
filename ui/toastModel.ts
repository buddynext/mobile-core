/** Pure Toast helpers, unit-tested in node. */

export const TOAST_MARGIN = 32;

/** A bar toasts must clear. `aboveKeyboard`: it rides on top of the open keyboard (a message box); a tab bar stays under it. */
export interface ToastBar {
  height: number;
  aboveKeyboard?: boolean;
}

/**
 * Bottom offset: clear the home indicator, the open keyboard and every bar on screen
 * (`useToastClearance`), whichever reaches highest, plus the margin.
 */
export function toastBottom(safeAreaBottom: number, keyboardHeight: number, bars: Iterable<ToastBar> = []): number {
  let top = Math.max(safeAreaBottom, keyboardHeight);
  for (const { height, aboveKeyboard } of bars) {
    top = Math.max(top, height > 0 && aboveKeyboard ? keyboardHeight + height : height);
  }
  return top + TOAST_MARGIN;
}

/** How long a toast stays: ~60 ms a character, clamped to 3-8 s so a long refusal can be read. */
export function toastDuration(message: string): number {
  return Math.min(8000, Math.max(3000, message.length * 60));
}

/** Route an imperative toast to the mounted host; with none, warn in development only (release stays silent). */
export function routeToast(host: ((message: string) => void) | null, message: string, dev: boolean, warn: (text: string) => void): void {
  if (host) {
    host(message);
  } else if (dev) {
    warn('showToast: no ToastProvider is mounted, so the toast was dropped. Mount <ToastProvider> at the app root.');
  }
}

/** The mounted toast hosts. The last one mounted is on top; when it goes, the one under it takes over again. */
export function createToastHosts() {
  const hosts: ((message: string) => void)[] = [];
  return {
    top: () => hosts[hosts.length - 1] ?? null,
    add(host: (message: string) => void) {
      hosts.push(host);
      return () => {
        const at = hosts.indexOf(host);
        if (at >= 0) hosts.splice(at, 1);
      };
    },
  };
}
