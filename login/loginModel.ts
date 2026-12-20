/**
 * The login screen's decisions (K7-1), pure and node-tested. The screen renders what these
 * return; it decides nothing itself.
 */

import type { AuthConfig, AuthProvider } from '../auth/authConfig';
import { normalizeSiteUrl } from '../api/siteKey';
import type { UiStrings } from '../ui/uiStrings';

export interface LoginDoors {
  /** The username and password form (the site mints an app password). */
  password: boolean;
  /** One button per social provider, Apple first on iOS. */
  providers: AuthProvider[];
  /** "Continue on the website": the site's own login in the in-app browser. Always there. */
  website: true;
  /** The site offers the password door but is not https, so the door is hidden (1.7.0). */
  passwordInsecure: boolean;
}

/**
 * True when a password may be sent to this site: https, or loopback (localhost, 127.0.0.1,
 * [::1]). A development build (`dev`, pass `__DEV__`) also allows plain http, for `*.local`
 * and LAN test sites. Anything else would send the member's password in cleartext.
 */
export function isSecureForPassword(siteUrl: string, dev = false): boolean {
  let url: URL;
  try {
    url = new URL(siteUrl);
  } catch {
    return false;
  }
  if (url.protocol === 'https:') return true;
  if (url.protocol !== 'http:') return false;
  const host = url.hostname.toLowerCase();
  return dev || host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

/**
 * Which doors to show. App Store rule 4.8: an iOS app that offers third-party sign-in must
 * also offer Sign in with Apple, so on iOS a provider list without Apple is dropped and the
 * member gets the password form and the website door (where every provider still works).
 */
export function selectDoors(auth: AuthConfig, platform: string, siteUrl: string, allowInsecure = false): LoginDoors {
  let providers = auth.providers;
  if (platform === 'ios') {
    const apple = providers.find((p) => p.id === 'apple');
    providers = apple ? [apple, ...providers.filter((p) => p !== apple)] : [];
  }
  const passwordInsecure = auth.password && !isSecureForPassword(siteUrl, allowInsecure);
  return { password: auth.password && !passwordInsecure, providers, website: true, passwordInsecure };
}

/**
 * The account links under the password form (1.8.0): "Create account" only when the site has
 * registration open, "Forgot password?" whenever the password door shows. Each opens the
 * site's own page: the URL the site sent when it is on the same site (scheme, host and path
 * under the site), else core's `wp-login.php` action. Never a URL from anywhere else.
 */
export function accountLinks(
  siteUrl: string,
  auth: Pick<AuthConfig, 'register' | 'registerUrl' | 'lostPasswordUrl'>,
  doors: Pick<LoginDoors, 'password'>
): { register: string | null; lostPassword: string | null } {
  const site = normalizeSiteUrl(siteUrl);
  const own = (candidate: string | undefined, action: string): string => {
    const fallback = `${site}/wp-login.php?action=${action}`;
    if (!candidate) {
      return fallback;
    }
    try {
      const base = new URL(`${site}/`);
      const url = new URL(candidate);
      return url.protocol === base.protocol && url.host === base.host && url.pathname.startsWith(base.pathname)
        ? url.href
        : fallback;
    } catch {
      return fallback;
    }
  };
  return {
    register: auth.register ? own(auth.registerUrl, 'register') : null,
    lostPassword: doors.password ? own(auth.lostPasswordUrl, 'lostpassword') : null,
  };
}

/** Button label for a provider. Apple's wording is fixed by its brand rules. */
export function providerLabel(provider: AuthProvider, strings: Pick<UiStrings, 'signInWithApple' | 'continueWithProvider'>): string {
  return provider.id === 'apple'
    ? strings.signInWithApple
    : strings.continueWithProvider.replace('{provider}', provider.label);
}

export type PasswordErrorKind =
  | 'missing'
  | 'wrong'
  | 'token-cannot-mint'
  | 'twofa'
  | 'unavailable'
  | 'rate-limited'
  | 'network'
  | 'insecure'
  | 'other';

/** Sort a password-door failure into one the screen has copy for. */
export function passwordErrorKind(code: string, status: number | null): PasswordErrorKind {
  if (code === 'network') return 'network';
  if (code === 'insecure_site') return 'insecure';
  if (code === 'twofa_required' || /_2fa_required$/.test(code)) return 'twofa';
  // The site refuses an app password typed as the password (wpss_token_cannot_mint, ...).
  if (/_token_cannot_mint$/.test(code)) return 'token-cannot-mint';
  if (code === 'rest_missing_credentials') return 'missing';
  if (code === 'app_passwords_unavailable' || code === 'rest_no_route' || status === 404) return 'unavailable';
  if (status === 429 || /rate|too_many/.test(code)) return 'rate-limited';
  if (status === 401 || code === 'rest_login_failed' || code === 'invalid_credentials') return 'wrong';
  return 'other';
}

/**
 * The message for a failure. The site's own message wins for refusals only it can explain
 * (a ban, a pending approval, a blocked network); the kit's copy is used where the site's
 * words are missing or the kit's are clearer.
 */
export function passwordErrorMessage(
  code: string,
  status: number | null,
  serverMessage: string | null,
  strings: UiStrings
): string {
  switch (passwordErrorKind(code, status)) {
    case 'network':
      return strings.loginNetwork;
    case 'insecure':
      return strings.loginInsecureSite;
    case 'twofa':
      return strings.loginTwoFactor;
    case 'token-cannot-mint':
      return strings.loginTokenCannotMint;
    case 'missing':
      return strings.loginMissing;
    case 'unavailable':
      return strings.loginPasswordUnavailable;
    case 'wrong':
      return serverMessage ?? strings.loginWrong;
    default:
      return serverMessage ?? strings.loginFailed;
  }
}

/**
 * Turn what the member typed or pasted into a site URL, or null when it is not one.
 *
 * Fixes the simulator defect where a paste or autofill was appended to a prefilled address
 * ("https://a.comhttps://b.com"): when more than one scheme appears, the last URL wins. A
 * bare host gets https://.
 */
export function siteUrlFromInput(input: string): string | null {
  let text = input.trim().replace(/\s+/g, '');
  const starts = [...text.matchAll(/https?:\/\//gi)].map((m) => m.index ?? 0);
  if (starts.length > 1) {
    text = text.slice(starts[starts.length - 1]);
  }
  if (!/^https?:\/\//i.test(text)) {
    text = `https://${text}`;
  }
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (!url.hostname.includes('.') && url.hostname !== 'localhost') {
    return null;
  }
  return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
}

/** The platform word on the credential row in wp-admin. Web reports as "Web", not Android. */
export function platformLabel(os: string): string {
  return os === 'ios' ? 'iOS' : os === 'web' ? 'Web' : 'Android';
}

/** True while the site's terms are pending: only an explicit `false` holds sign-in (undefined = no gate). */
export function signInHeld(termsAccepted?: boolean): boolean {
  return termsAccepted === false;
}
