/**
 * The decision behind shareLink, with its effects injected so it is testable without
 * react-native. See shareLink.ts for the wired version and the url/message rule.
 */

import { externalUrl } from '../web/resolveWebsiteUrl';

export interface ShareLinkDeps {
  share: (content: { message: string; url: string }) => Promise<unknown>;
  /** Shown when the sheet failed (never on cancel). */
  notify: (text: string) => void;
  openPage: (url: string) => Promise<unknown>;
  strings: { shareFailed: string; shareOpeningPage: string; unknownError: string };
}

/** "Could not open the share sheet: <reason>. Opening the page instead." */
export function shareFailureText(error: unknown, s: ShareLinkDeps['strings']): string {
  const raw = (error as { message?: unknown } | null)?.message;
  const reason = (typeof raw === 'string' && raw ? raw : s.unknownError).replace(/[.\s]+$/, '');
  return `${s.shareFailed}: ${reason}. ${s.shareOpeningPage}`;
}

export async function runShareLink(url: string, message: string, d: ShareLinkDeps): Promise<void> {
  // http(s) only: a javascript:, file: or malformed url is refused before the sheet and before the browser.
  const safe = externalUrl(url);
  if (!safe) {
    return;
  }
  try {
    // The result is never read: on web navigator.share resolves with nothing.
    await d.share({ message, url: safe });
  } catch (e) {
    // The member closed the web share sheet: a cancel, not a failure.
    if ((e as { name?: unknown } | null)?.name === 'AbortError') {
      return;
    }
    d.notify(shareFailureText(e, d.strings));
    await d.openPage(safe).catch(() => {});
  }
}
