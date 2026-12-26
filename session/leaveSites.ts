/**
 * Sign out of every saved community, for `AgeGate`: someone refused must not keep getting notifications,
 * and their community's content must not stay on the phone.
 */

import { unregisterPush } from '../push/registerPush';
import { registerSignOutCleanup } from './cleanup';

export interface LeaveSitesOptions {
  siteUrls: string[];
  /**
   * The app's session store, when it loads outside the gate. Waited for until its `status` is no longer
   * `unknown`: a start-up load that ends after the sign-out would save the member on the phone again.
   */
  session?: { getState: () => { status: string }; subscribe: (changed: () => void) => () => void };
  /** True when this phone still holds a sign-in for the site. */
  signedIn: (siteUrl: string) => Promise<boolean>;
  /** The app's own "remove this community": the kit's `signOutSite`, then its stores. */
  removeSite: (siteUrl: string) => Promise<void>;
}

function started(session: NonNullable<LeaveSitesOptions['session']>): Promise<void> {
  return new Promise((resolve) => {
    const isLoading = () => session.getState().status === 'unknown';
    if (!isLoading()) return resolve();
    const stop = session.subscribe(() => {
      if (isLoading()) return;
      stop();
      resolve();
    });
  });
}

/** Resolves the communities the member was signed in to, so the refusal can link to them. */
export async function leaveSites({ siteUrls, session, signedIn, removeSite }: LeaveSitesOptions): Promise<string[]> {
  // An app opened straight into a refusal never started push, so nothing else has registered this yet.
  registerSignOutCleanup('push-token', unregisterPush, { order: -1 });
  if (session) await started(session);
  const left: string[] = [];
  for (const siteUrl of siteUrls) {
    if (await signedIn(siteUrl).catch(() => false)) left.push(siteUrl);
    // One site that fails is tried again at the next start; the others still go.
    await removeSite(siteUrl).catch(() => undefined);
  }
  return left;
}
