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
  strings: { shareFailed: string; shareOpeningPage: string; shareUnavailable: string; unknownError: string };
}

/** "Could not open the share sheet: <reason>. Opening the page instead." */
export function shareFailureText(error: unknown, s: ShareLinkDeps['strings']): string {
  const raw = (error as { message?: unknown } | null)?.message;
  const reason = (typeof raw === 'string' && raw ? raw : s.unknownError).replace(/[.\s]+$/, '');
  return `${s.shareFailed}: ${reason}. ${s.shareOpeningPage}`;
}

export type ShareOutcome = 'shared' | 'dismissed' | 'failed';

/**
 * Resolves with what happened so apps count a share only when one happened.
 * Native Share.share gives { action: 'sharedAction' | 'dismissedAction' } (iOS may add activityType, ignored);
 * web navigator.share resolves with nothing on success, so no action means shared.
 */
export async function runShareLink(url: string, message: string, d: ShareLinkDeps): Promise<ShareOutcome> {
  // http(s) only: a javascript:, file: or malformed url is refused before the sheet and before the browser.
  const safe = externalUrl(url);
  if (!safe) {
    d.notify(d.strings.shareUnavailable);
    return 'failed';
  }
  try {
    const result = (await d.share({ message, url: safe })) as { action?: unknown } | null | undefined;
    return result?.action === 'dismissedAction' ? 'dismissed' : 'shared';
  } catch (e) {
    // The member closed the web share sheet: a cancel, not a failure.
    if ((e as { name?: unknown } | null)?.name === 'AbortError') {
      return 'dismissed';
    }
    d.notify(shareFailureText(e, d.strings));
    await d.openPage(safe).catch(() => {});
    return 'failed';
  }
}
