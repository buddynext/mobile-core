/**
 * Revoke the app password on sign-out (1.8.0, carried over from 1.7.0). Best effort: core's
 * application-passwords route finds the password this request is signed with
 * (`introspect`) and deletes that one only, so the member's other devices stay signed in.
 * Offline, or on a site that refuses, sign-out still clears everything locally; the report
 * lists the failure.
 *
 * Register it once: `registerSignOutCleanup('revoke-app-password', revokeAppPassword)`.
 * It runs before the credential is cleared, with the header captured, and only when that
 * credential belongs to the site being signed out of.
 */

import axios, { type AxiosInstance } from 'axios';

import { credentialKey, normalizeSiteUrl } from '../api/siteKey';
import type { CleanupContext, SignOutCleanup } from '../session/cleanup';
import { getCredentialSiteUrl } from '../session/sessionStore';

const ROUTE = '/wp/v2/users/me/application-passwords';

async function isAdopted(siteUrl: string): Promise<boolean> {
  try {
    // Loaded on use: the native keychain module must not load with every importer of the kit's index.
    // require, not import(): jest-expo cannot run dynamic import, which made adopted read as minted in tests.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { credentialStore } = require('./credentialStore') as typeof import('./credentialStore');
    const raw = await credentialStore.getItemAsync(credentialKey(siteUrl));
    return !!raw && (JSON.parse(raw) as { adopted?: unknown }).adopted === true;
  } catch {
    return false;
  }
}

export function createAppPasswordRevoke({
  timeoutMs = 8_000,
  http,
}: { timeoutMs?: number; http?: AxiosInstance } = {}): SignOutCleanup {
  return async ({ siteUrl, authHeader, ownsCredential }: CleanupContext) => {
    const credentialSite = getCredentialSiteUrl();
    // signOutSite says whether the header is this site's own (a saved site's, passed in); older callers fall back to the live session.
    const owns =
      ownsCredential ?? (!!credentialSite && normalizeSiteUrl(credentialSite) === normalizeSiteUrl(siteUrl));
    if (await isAdopted(siteUrl)) {
      // Not minted by this app (adoptAppPassword): it belongs to the owner, so it is only forgotten locally.
      return;
    }
    if (!authHeader || !owns) {
      // Reported as failed, never as ran: the app password is still live on the site.
      throw new Error('revoke skipped: no credential for this site');
    }
    const client =
      http ??
      axios.create({
        baseURL: `${normalizeSiteUrl(siteUrl)}/wp-json`,
        timeout: timeoutMs,
        allowAbsoluteUrls: false,
        validateStatus: () => true,
      });
    const headers = { Authorization: authHeader, Accept: 'application/json' };
    const current = await client.get(`${ROUTE}/introspect`, { headers, skipUnauthorized: true });
    const uuid = (current.data as { uuid?: unknown } | null)?.uuid;
    if (current.status !== 200 || typeof uuid !== 'string' || !/^[0-9a-f-]{36}$/i.test(uuid)) {
      throw new Error(`introspect answered ${current.status}`);
    }
    const removed = await client.delete(`${ROUTE}/${uuid}`, { headers, skipUnauthorized: true });
    if (removed.status !== 200) {
      throw new Error(`revoke answered ${removed.status}`);
    }
  };
}

/** The default revoke, for `registerSignOutCleanup`. */
export const revokeAppPassword: SignOutCleanup = createAppPasswordRevoke();
