/**
 * The auth runtime — the thin layer that opens the browser and touches SecureStore.
 *
 * Everything decision-shaped is in appPassword.ts and tested. This file is the part that
 * cannot be a pure function: it drives `WebBrowser`, reads and writes the OS keychain, and
 * mints the per-install id. It is kept small on purpose — the less logic lives here, the
 * less lives where a unit test cannot reach.
 *
 * Verified on-device, not in the node suite (it imports expo-* native modules).
 */

import { credentialStore } from './credentialStore';
import * as WebBrowser from 'expo-web-browser';
import * as Crypto from 'expo-crypto';

import { credentialKey } from '../api/siteKey';
import {
  basicAuthHeader,
  buildAuthorizeUrl,
  parseAuthRedirect,
  type AppCredential,
  type RedirectFailure,
} from './appPassword';
import { buildConnectUrl, parseBridgeRedirect } from './connect';
import { adoptAppPassword, passwordLogin, type PasswordLoginResult } from './passwordLogin';

export type SignInResult =
  | { ok: true; siteUrl: string; credential: AppCredential }
  | { ok: false; reason: RedirectFailure | 'state-mismatch' | 'cancelled' | 'dismissed' };

/** Who the app is, for the sign-in handshakes. From the brand profile (1.7.0). */
export interface AppSessionOptions {
  /** URL scheme registered for the app, e.g. "buddynextapp". */
  scheme: string;
  /** Label on the credential row in wp-admin and on the approve screen. */
  appName: string;
  /** SecureStore prefix for the per-install id. Defaults to "bn" (key "bn.app_id"). */
  storagePrefix?: string;
}

export interface PasswordSignInParams {
  siteUrl: string;
  namespace: string;
  loginPath?: string;
  user: string;
  password: string;
  deviceName?: string;
  /** Development builds only: allow the password door over plain http. */
  allowInsecure?: boolean;
}

export interface AdoptAppPasswordParams {
  siteUrl: string;
  username: string;
  appPassword: string;
  /** Development builds only: allow plain http. */
  allowInsecure?: boolean;
}

export interface AppSession {
  getAppId(): Promise<string>;
  /** WP core's authorize-application flow (older plugins with no bridge). */
  signIn(siteUrl: string): Promise<SignInResult>;
  /** The site's own login through the plugin's connect-app bridge. */
  connectViaBridge(siteUrl: string, connectUrl: string, options?: { provider?: string }): Promise<SignInResult>;
  /** The password door: the site mints an app password; only that is stored. */
  passwordSignIn(params: PasswordSignInParams): Promise<PasswordLoginResult>;
  /**
   * For dev and test seeds, and an owner pasting an app password: verify an EXISTING
   * application password against core (`/wp/v2/users/me`) and store it as the session
   * credential, minting nothing. Signing out of it clears it locally and never revokes it.
   */
  adoptAppPassword(params: AdoptAppPasswordParams): Promise<PasswordLoginResult>;
  loadCredential(siteUrl: string): Promise<AppCredential | null>;
  /** Delete the stored credential. Prefer `signOutSite`, which also clears the caches. */
  signOut(siteUrl: string): Promise<void>;
}

async function storeCredential(siteUrl: string, credential: AppCredential): Promise<void> {
  await credentialStore.setItemAsync(credentialKey(siteUrl), JSON.stringify(credential));
}

/**
 * The auth runtime for one app. A brand passes its own scheme and name; the functions
 * exported below are BuddyNext's instance, unchanged from 1.6.
 */
export function createAppSession({ scheme, appName, storagePrefix = 'bn' }: AppSessionOptions): AppSession {
  const redirectUri = `${scheme}://auth`;
  /**
   * The stable per-install id. One UUID per device, reused on every sign-in so wp-admin
   * shows ONE credential row per phone. SecureStore, because it must survive a sign-out
   * (it identifies the device, not the session); a reinstall gets a new one.
   */
  const appIdKey = `${storagePrefix}.app_id`;

  const getAppId = async (): Promise<string> => {
    const existing = await credentialStore.getItemAsync(appIdKey);
    if (existing) {
      return existing;
    }
    const id = Crypto.randomUUID();
    await credentialStore.setItemAsync(appIdKey, id);
    return id;
  };

  /**
   * A cancel or a dismiss is a first-class result, not an error: the member changed their
   * mind, and the caller shows the sign-in screen again rather than an error banner.
   */
  const signIn = async (siteUrl: string): Promise<SignInResult> => {
    const appId = await getAppId();
    const authorizeUrl = buildAuthorizeUrl(siteUrl, { appName, appId, redirectUri });
    const result = await WebBrowser.openAuthSessionAsync(authorizeUrl, redirectUri);
    if (result.type === 'cancel') {
      return { ok: false, reason: 'cancelled' };
    }
    if (result.type !== 'success') {
      return { ok: false, reason: 'dismissed' };
    }
    const parsed = parseAuthRedirect(result.url, { scheme, siteUrl });
    if (!parsed.ok) {
      return { ok: false, reason: parsed.reason };
    }
    await storeCredential(parsed.siteUrl, parsed.credential);
    return { ok: true, siteUrl: parsed.siteUrl, credential: parsed.credential };
  };

  /**
   * A fresh state nonce per attempt, verified on the way back (parseBridgeRedirect), so a
   * redirect this attempt did not cause is refused and its credential never stored. The
   * caller passes the DISCOVERED bridge URL; this never guesses a path.
   */
  const connectViaBridge = async (
    siteUrl: string,
    connectUrl: string,
    options?: { provider?: string }
  ): Promise<SignInResult> => {
    const appId = await getAppId();
    const state = Crypto.randomUUID();
    const bridgeUrl = buildConnectUrl(connectUrl, { appName, appId, scheme, state, provider: options?.provider });
    const result = await WebBrowser.openAuthSessionAsync(bridgeUrl, redirectUri);
    if (result.type === 'cancel') {
      return { ok: false, reason: 'cancelled' };
    }
    if (result.type !== 'success') {
      return { ok: false, reason: 'dismissed' };
    }
    const parsed = parseBridgeRedirect(result.url, { scheme, siteUrl, state });
    if (!parsed.ok) {
      return { ok: false, reason: parsed.reason };
    }
    await storeCredential(parsed.siteUrl, parsed.credential);
    return { ok: true, siteUrl: parsed.siteUrl, credential: parsed.credential };
  };

  const passwordSignIn = async (params: PasswordSignInParams): Promise<PasswordLoginResult> => {
    const result = await passwordLogin({
      ...params,
      appId: await getAppId(),
      deviceName: params.deviceName ?? appName,
    });
    if (result.ok) {
      await storeCredential(result.siteUrl, result.credential);
    }
    return result;
  };

  const adopt = async (params: AdoptAppPasswordParams): Promise<PasswordLoginResult> => {
    const result = await adoptAppPassword(params);
    if (result.ok) {
      await storeCredential(result.siteUrl, result.credential);
    }
    return result;
  };

  return { getAppId, signIn, connectViaBridge, passwordSignIn, adoptAppPassword: adopt, loadCredential, signOut };
}

/** The stored credential for a site, or null if the member is signed out there. */
export async function loadCredential(siteUrl: string): Promise<AppCredential | null> {
  const raw = await credentialStore.getItemAsync(credentialKey(siteUrl));
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as AppCredential;
    if (parsed && typeof parsed.userLogin === 'string' && typeof parsed.password === 'string') {
      return parsed;
    }
    return null;
  } catch {
    // A corrupt entry is treated as signed-out; the next sign-in overwrites it.
    return null;
  }
}

/** Forget the credential for a site. Leaves the app id: that is the device. */
export async function signOut(siteUrl: string): Promise<void> {
  await credentialStore.deleteItemAsync(credentialKey(siteUrl));
}

// BuddyNext's instance: the 1.6 exports, unchanged.
const buddynext = createAppSession({ scheme: 'buddynextapp', appName: 'BuddyNext' });
export const getAppId = buddynext.getAppId;
export const signIn = buddynext.signIn;
export const connectViaBridge = buddynext.connectViaBridge;

/**
 * The Authorization header for a site, or null when signed out.
 *
 * This is the shape the client registry wants for `getAuthHeader` — but note the registry
 * reads its header SYNCHRONOUSLY at request time, and this is async. The session store
 * bridges the two: it loads the credential once on sign-in / resume and exposes a
 * synchronous getter over the in-memory value. This helper is for the load, not the
 * per-request read.
 */
export async function authHeaderFor(siteUrl: string): Promise<string | null> {
  const credential = await loadCredential(siteUrl);
  return credential ? basicAuthHeader(credential) : null;
}
