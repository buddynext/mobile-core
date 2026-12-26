/**
 * Sign out of every saved community, for `AgeGate`: someone refused must not keep getting notifications,
 * and their community's content must not stay on the phone.
 */

import { unregisterPush } from '../push/registerPush';
import { registerSignOutCleanup } from './cleanup';

export interface LeaveSitesOptions {
  siteUrls: string[];
  /** True when this phone still holds a sign-in for the site. */
  signedIn: (siteUrl: string) => Promise<boolean>;
  /** The app's own "remove this community": the kit's `signOutSite`, then its stores. */
  removeSite: (siteUrl: string) => Promise<void>;
}

/** Resolves the communities the member was signed in to, so the refusal can link to them. */
export async function leaveSites({ siteUrls, signedIn, removeSite }: LeaveSitesOptions): Promise<string[]> {
  // An app opened straight into a refusal never started push, so nothing else has registered this yet.
  registerSignOutCleanup('push-token', unregisterPush, { order: -1 });
  const left: string[] = [];
  for (const siteUrl of siteUrls) {
    if (await signedIn(siteUrl).catch(() => false)) left.push(siteUrl);
    // One site that fails is tried again at the next start; the others still go.
    await removeSite(siteUrl).catch(() => undefined);
  }
  return left;
}
