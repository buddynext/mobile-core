/** Pure Toast helpers, unit-tested in node. */

export const TOAST_MARGIN = 32;

/**
 * Bottom offset: clear the home indicator, a bar the app pinned to the bottom (its tab bar,
 * `useToastClearance`) or the open keyboard, whichever is tallest, plus the margin.
 */
export function toastBottom(safeAreaBottom: number, keyboardHeight: number, clearance = 0): number {
  return Math.max(safeAreaBottom, keyboardHeight, clearance) + TOAST_MARGIN;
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
