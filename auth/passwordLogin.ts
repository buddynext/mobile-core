/**
 * The password door (K7-1): the member types their WordPress password once, the plugin
 * runs the site's full sign-in chain and mints an Application Password, and only that
 * app password is kept. Pure apart from the injectable axios client, so it is node-tested.
 *
 * Products answer in one of two shapes, both read here:
 *   - `{ app_password: { password, username } }` (BuddyNext, Jetonomy, ...);
 *   - `{ token: base64("login:password") }` (Sell Services).
 * A two-factor account answers `{ twofa_required: true }`; the app sends that member to the
 * website door, where the site's own two-factor screen runs.
 *
 * An application password typed as the password: products refuse to mint a new one from it
 * (`*_token_cannot_mint`, or a plain 401). It is already a credential, though, so when the
 * login route refuses a value shaped like one, it is checked directly against core's
 * `/wp/v2/users/me` and kept when it authenticates. Core's own Basic auth with a credential
 * the member already holds; nothing new is minted.
 */

import { isSecureForPassword } from '../login/loginModel';
import axios, { type AxiosInstance } from 'axios';

import { normalizeSiteUrl } from '../api/siteKey';
import { basicAuthHeader, type AppCredential } from './appPassword';

export interface PasswordLoginParams {
  siteUrl: string;
  /** REST namespace, e.g. "buddynext/v1". */
  namespace: string;
  /** Route under the namespace. Defaults to `/auth/login`. */
  loginPath?: string;
  user: string;
  password: string;
  /** This install's stable id, so a reconnect replaces the device's credential. */
  appId?: string;
  /** Label for the credential row in wp-admin, e.g. "BuddyNext on iPhone". */
  deviceName?: string;
  client?: AxiosInstance;
  timeoutMs?: number;
  /** Send a password over plain http to a non-local host. Development builds only. */
  allowInsecure?: boolean;
}

export type PasswordLoginResult =
  | { ok: true; siteUrl: string; credential: AppCredential }
  | { ok: false; code: string; status: number | null; message: string | null; twofa?: boolean };

const TIMEOUT_MS = 20_000;

/** Core prints app passwords as six groups of four letters and digits, spaces optional. */
export function looksLikeAppPassword(value: string): boolean {
  return /^[A-Za-z0-9]{4}( ?[A-Za-z0-9]{4}){5}$/.test(value.trim());
}

function decodeToken(token: string): AppCredential | null {
  try {
    // atob gives one char per byte; percent-decode the bytes so a UTF-8 login survives.
    const bytes = atob(token);
    const raw = decodeURIComponent(Array.from(bytes, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''));
    const at = raw.indexOf(':');
    return at > 0 ? { userLogin: raw.slice(0, at), password: raw.slice(at + 1) } : null;
  } catch {
    return null;
  }
}

/** Read a successful login body into a credential, or null when it carries none. */
export function readMintedCredential(body: unknown, typedUser: string): AppCredential | null {
  if (!body || typeof body !== 'object') {
    return null;
  }
  const record = body as { app_password?: unknown; token?: unknown; user_login?: unknown; password?: unknown };
  const minted = record.app_password as { password?: unknown; username?: unknown } | undefined;
  if (minted && typeof minted.password === 'string' && minted.password !== '') {
    const login = typeof minted.username === 'string' && minted.username !== '' ? minted.username : typedUser;
    return { userLogin: login, password: minted.password };
  }
  // Listora and Career Board answer flat: { user_login, password, app_id }.
  if (typeof record.password === 'string' && record.password !== '') {
    const login = typeof record.user_login === 'string' && record.user_login !== '' ? record.user_login : typedUser;
    return { userLogin: login, password: record.password };
  }
  if (typeof record.token === 'string' && record.token !== '') {
    return decodeToken(record.token);
  }
  return null;
}

export async function passwordLogin({
  siteUrl,
  namespace,
  loginPath = '/auth/login',
  user,
  password,
  appId,
  deviceName,
  client,
  timeoutMs = TIMEOUT_MS,
  allowInsecure = false,
}: PasswordLoginParams): Promise<PasswordLoginResult> {
  const site = normalizeSiteUrl(siteUrl);
  // Never put a password on the wire in cleartext.
  if (!isSecureForPassword(site, allowInsecure)) {
    return { ok: false, code: 'insecure_site', status: null, message: null };
  }
  const ns = namespace.replace(/^\/+|\/+$/g, '');
  const path = loginPath.startsWith('/') ? loginPath : `/${loginPath}`;
  const http =
    client ??
    axios.create({
      timeout: timeoutMs,
      headers: { Accept: 'application/json' },
      validateStatus: () => true,
      // No cookie jar: a WordPress login cookie left behind would outrank the app password
      // on later REST calls and, without a nonce, turn them anonymous.
      withCredentials: false,
    });

  let response;
  try {
    response = await http.post(
      `${site}/wp-json/${ns}${path}`,
      {
        // `user` (BuddyNext family) and `username` (Sell Services) name the same field.
        user,
        username: user,
        password,
        issue_app_password: true,
        device_name: deviceName,
        app_id: appId,
      },
      { skipUnauthorized: true }
    );
  } catch {
    return { ok: false, code: 'network', status: null, message: null };
  }

  const body = (response.data ?? {}) as { code?: unknown; message?: unknown; twofa_required?: unknown };
  if ((response.status === 401 || response.status === 403) && looksLikeAppPassword(password)) {
    const direct = await tryAppPassword(http, site, user, password);
    if (direct) {
      return { ok: true, siteUrl: site, credential: { ...direct, adopted: true } };
    }
  }
  // A crashed site sends internal_server_error with a piece of HTML as the message.
  const message = body.code !== 'internal_server_error' && typeof body.message === 'string' && body.message.trim() ? body.message.trim() : null;
  if (response.status >= 200 && response.status < 300) {
    if (body.twofa_required === true) {
      return { ok: false, code: 'twofa_required', status: response.status, message: null, twofa: true };
    }
    const credential = readMintedCredential(response.data, user);
    return credential
      ? { ok: true, siteUrl: site, credential }
      : // Signed in, but the site could not issue an app password (off, or no https).
        { ok: false, code: 'app_passwords_unavailable', status: response.status, message: null };
  }
  return {
    ok: false,
    code: typeof body.code === 'string' && body.code ? body.code : `http_${response.status}`,
    status: response.status,
    message,
  };
}

/**
 * Adopt an existing application password (1.13.0): verified with a core authenticated GET,
 * kept as the credential, nothing minted and no plugin login route involved. For dev and
 * test seeds, and for an owner pasting an app password. Sign-out never revokes it.
 */
export async function adoptAppPassword({
  siteUrl,
  username,
  appPassword,
  client,
  timeoutMs = TIMEOUT_MS,
  allowInsecure = false,
}: {
  siteUrl: string;
  username: string;
  appPassword: string;
  client?: AxiosInstance;
  timeoutMs?: number;
  allowInsecure?: boolean;
}): Promise<PasswordLoginResult> {
  const site = normalizeSiteUrl(siteUrl);
  if (!isSecureForPassword(site, allowInsecure)) {
    return { ok: false, code: 'insecure_site', status: null, message: null };
  }
  if (!looksLikeAppPassword(appPassword)) {
    return { ok: false, code: 'not_an_app_password', status: null, message: null };
  }
  const http =
    client ??
    axios.create({
      timeout: timeoutMs,
      headers: { Accept: 'application/json' },
      validateStatus: () => true,
      withCredentials: false,
    });
  const credential = await tryAppPassword(http, site, username, appPassword);
  return credential
    ? { ok: true, siteUrl: site, credential: { ...credential, adopted: true } }
    : { ok: false, code: 'credential_rejected', status: null, message: null };
}

/** Use an existing application password as the credential when core accepts it. */
async function tryAppPassword(
  http: AxiosInstance,
  site: string,
  user: string,
  password: string
): Promise<AppCredential | null> {
  const credential = { userLogin: user, password: password.trim() };
  try {
    const response = await http.get(`${site}/wp-json/wp/v2/users/me`, {
      params: { context: 'edit' },
      headers: { Authorization: basicAuthHeader(credential) },
      skipUnauthorized: true,
    });
    if (response.status !== 200) {
      return null;
    }
    const login = (response.data as { username?: unknown } | null)?.username;
    return typeof login === 'string' && login !== '' ? { ...credential, userLogin: login } : credential;
  } catch {
    return null;
  }
}

export type ResendLinkResult = { ok: boolean; message: string | null };

/**
 * Ask the site for a new "confirm your email" link (`POST <namespace><path>` with `email`), for a
 * member the password door refused with `*_email_unverified`. Public on the site and rate-limited
 * there; the site answers the same whether or not the address has an account. `message` is the
 * site's own words (success or refusal), null when it sent none.
 */
export async function resendConfirmationLink({
  siteUrl,
  namespace,
  path,
  email,
  client,
  timeoutMs = TIMEOUT_MS,
}: {
  siteUrl: string;
  namespace: string;
  /** Route under the namespace, e.g. `/auth/verify-email/resend`. */
  path: string;
  email: string;
  client?: AxiosInstance;
  timeoutMs?: number;
}): Promise<ResendLinkResult> {
  const site = normalizeSiteUrl(siteUrl);
  const ns = namespace.replace(/^\/+|\/+$/g, '');
  const route = path.startsWith('/') ? path : `/${path}`;
  const http =
    client ??
    axios.create({ timeout: timeoutMs, headers: { Accept: 'application/json' }, validateStatus: () => true, withCredentials: false });
  try {
    const response = await http.post(`${site}/wp-json/${ns}${route}`, { email }, { skipUnauthorized: true });
    const body = (response.data ?? {}) as { code?: unknown; message?: unknown };
    const message = body.code !== 'internal_server_error' && typeof body.message === 'string' && body.message.trim() ? body.message.trim() : null;
    return { ok: response.status >= 200 && response.status < 300, message };
  } catch {
    return { ok: false, message: null };
  }
}
