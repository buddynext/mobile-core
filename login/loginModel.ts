/**
 * The login screen's decisions (K7-1), pure and node-tested. The screen renders what these
 * return; it decides nothing itself.
 */

import type { AuthConfig, AuthProvider } from '../auth/authConfig';
import { normalizeSiteUrl, siteKey } from '../api/siteKey';
import type { KeyValueStorage } from '../storage/keyValueStorage';
import type { UiStrings } from '../ui/uiStrings';

export interface LoginDoors {
  /** The username and password form (the site mints an app password). */
  password: boolean;
  /** One button per social provider, Apple first on iOS. */
  providers: AuthProvider[];
  /** "Continue on the website": the site's own login in the in-app browser. Off only on web when the password door works. */
  website: boolean;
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
 * member gets the password form and the website door. The site's sign-in page follows the
 * same rule inside an app's sign-in: third-party buttons only beside Apple.
 */
export function selectDoors(auth: AuthConfig, platform: string, siteUrl: string, allowInsecure = false): LoginDoors {
  let providers = auth.providers;
  if (platform === 'ios') {
    const apple = providers.find((p) => p.id === 'apple');
    providers = apple ? [apple, ...providers.filter((p) => p !== apple)] : [];
  }
  const passwordInsecure = auth.password && !isSecureForPassword(siteUrl, allowInsecure);
  const password = auth.password && !passwordInsecure;
  // The website door returns through the app's native link, which a browser can't receive:
  // on web it never finishes, so hide it (and the providers it carries) when the password door works.
  if (platform === 'web' && password) {
    return { password, providers: [], website: false, passwordInsecure };
  }
  return { password, providers, website: true, passwordInsecure };
}

/**
 * How "Continue on the website" shows (owner, 2026-12-30): beside a working password form it is
 * a small text link under the form; with no form it is the main button. `null`: no website door.
 */
export function websiteDoorKind(doors: LoginDoors): 'link' | 'button' | null {
  if (!doors.website) return null;
  return doors.password ? 'link' : 'button';
}

/** The "or" line between the password form and the buttons under it: only when social buttons sit there. */
export function showOrDivider(doors: LoginDoors): boolean {
  return doors.password && doors.providers.length > 0;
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

/** The site refused the password only because the account's email is not confirmed yet (`wcb_email_unverified`, ...). */
export function isEmailUnverified(code: string): boolean {
  return /_email_unverified$/.test(code);
}

/** Where a new confirmation link goes: what was typed when it is an email, else null (the screen asks for one). */
export function resendAddress(typed: string): string | null {
  const value = typed.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : null;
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

/** The site's legal pages, normalised (1.11.1). Null when the site set none or sent a non-http(s) URL. */
export interface LegalLinks {
  terms: string | null;
  privacy: string | null;
  guidelines: string | null;
}

/**
 * Read the `/app/config` `legal` block. BuddyNext sends `eula_url`, `privacy_url`,
 * `guidelines_url`; WPMediaVerse sends `terms_url`, `privacy_policy_url`,
 * `community_guidelines_url`. An empty string or null means "not set".
 *
 * `fallback` fills a page the site did not set (the app publisher's own, e.g. its privacy
 * policy), checked the same way. A fallback `terms` also turns on the terms step.
 */
export function legalLinks(legal: unknown, fallback: Partial<Record<keyof LegalLinks, string>> = {}): LegalLinks {
  const block = typeof legal === 'object' && legal !== null ? (legal as Record<string, unknown>) : {};
  const web = (value: unknown): string | null => {
    if (typeof value !== 'string' || value.trim() === '') return null;
    try {
      const url = new URL(value.trim());
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
    } catch {
      return null; // Not a URL.
    }
  };
  const pick = (key: keyof LegalLinks, ...keys: string[]): string | null => {
    for (const k of keys) {
      const url = web(block[k]);
      if (url) return url;
    }
    return web(fallback[key]);
  };
  return {
    terms: pick('terms', 'eula_url', 'terms_url'),
    privacy: pick('privacy', 'privacy_url', 'privacy_policy_url'),
    guidelines: pick('guidelines', 'guidelines_url', 'community_guidelines_url'),
  };
}

/**
 * Apple's standard EULA: the terms a member agrees to at sign-in when neither the site nor the app sets its own
 * (Apple guideline 1.2 asks for agreed terms before any user content). The conduct line beside it carries the
 * no-tolerance wording, which this EULA does not.
 */
export const APPLE_STANDARD_EULA = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

/**
 * The sign-in screen's links: the site's own pages first, then the app's `fallback`, and for terms Apple's
 * standard EULA last, so the agree step always shows.
 */
export function signInLegalLinks(legal: unknown, fallback: Partial<Record<keyof LegalLinks, string | null>> = {}): LegalLinks {
  const links = legalLinks(legal, {
    terms: fallback.terms ?? undefined,
    privacy: fallback.privacy ?? undefined,
    guidelines: fallback.guidelines ?? undefined,
  });
  // Also when the app's fallback is not a usable URL (e.g. an empty env value).
  return links.terms ? links : { ...links, terms: APPLE_STANDARD_EULA };
}

/** What the screen does about terms: show the kit's own step, and the value fed to `signInHeld`. */
export interface TermsGate {
  builtIn: boolean;
  termsAccepted: boolean | undefined;
}

/**
 * An app that passes `termsAccepted` or `termsSlot` owns the step (1.10.10 behaviour). Else
 * the kit shows its own step (terms always set once a site is verified: `signInLegalLinks`), held until `accepted`.
 */
export function termsGate(
  links: Pick<LegalLinks, 'terms'>,
  app: { termsAccepted?: boolean; hasTermsSlot: boolean },
  accepted: boolean
): TermsGate {
  if (app.termsAccepted !== undefined || app.hasTermsSlot) {
    return { builtIn: false, termsAccepted: app.termsAccepted };
  }
  if (!links.terms) {
    return { builtIn: false, termsAccepted: undefined };
  }
  return { builtIn: true, termsAccepted: accepted };
}

/** The built-in step's copy and links, in render order. */
export function termsStep(
  links: LegalLinks,
  strings: Pick<UiStrings, 'loginTermsConduct' | 'loginTermsAgree' | 'loginTermsLink' | 'loginPrivacyLink' | 'loginGuidelinesLink'>
): { conduct: string; agree: string; links: { key: 'terms' | 'privacy' | 'guidelines'; label: string; url: string }[] } {
  const all = [
    { key: 'terms' as const, label: strings.loginTermsLink, url: links.terms },
    { key: 'privacy' as const, label: strings.loginPrivacyLink, url: links.privacy },
    { key: 'guidelines' as const, label: strings.loginGuidelinesLink, url: links.guidelines },
  ];
  return {
    conduct: strings.loginTermsConduct,
    agree: strings.loginTermsAgree,
    links: all.filter((l): l is typeof l & { url: string } => l.url !== null),
  };
}

/** Storage key for a site's accepted terms; the value is the terms URL that was accepted. */
export function termsAcceptanceKey(siteUrl: string): string {
  return `kit.terms.${siteKey(siteUrl)}`;
}

/** True when the member already accepted this exact terms URL on this site. Never sent to the server. */
export async function readTermsAccepted(storage: KeyValueStorage, siteUrl: string, termsUrl: string): Promise<boolean> {
  try {
    return (await storage.getItem(termsAcceptanceKey(siteUrl))) === termsUrl;
  } catch {
    return false;
  }
}

export async function rememberTermsAccepted(storage: KeyValueStorage, siteUrl: string, termsUrl: string | null): Promise<void> {
  try {
    if (termsUrl) await storage.setItem(termsAcceptanceKey(siteUrl), termsUrl);
    else await storage.removeItem(termsAcceptanceKey(siteUrl));
  } catch {
    // Not remembered: the member is asked again next time, which is safe.
  }
}

/**
 * Scroll padding for the login screen: never less than the old 48, and always clear of the
 * status bar and home indicator, so the title cannot slide under the clock when the keyboard
 * shrinks the viewport (iPhone 16e).
 */
export function loginContentPadding(insets: { top: number; bottom: number }): { paddingTop: number; paddingBottom: number } {
  return { paddingTop: Math.max(48, insets.top + 24), paddingBottom: Math.max(48, insets.bottom + 24) };
}

/** Which sign-in field an error belongs under. */
export interface CredentialErrors {
  user?: string;
  password?: string;
}

/**
 * Field errors for the password form before it is sent: each empty field gets the message
 * under it. The screen focuses the first one that has an error.
 */
export function credentialErrors(user: string, password: string, strings: Pick<UiStrings, 'loginUserMissing' | 'loginPasswordMissing'>): CredentialErrors {
  return {
    user: user.trim() ? undefined : strings.loginUserMissing,
    password: password ? undefined : strings.loginPasswordMissing,
  };
}

/** The site's host as a member typed it ("club.example.com"), for messages. */
export function siteHost(siteUrl: string): string {
  return siteUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

/**
 * The message for a site that did not verify.
 *
 * An address the member just typed that answers with nothing usable (no product config, or no
 * answer at all while the device is online) is almost always a typo or a site without the
 * plugin: "We couldn't find a community at <host>". A saved or locked site that stops
 * answering, a 5xx, or a device that is offline is a connection problem and says so.
 */
export function siteErrorMessage(
  verdict: { kind: 'wrong-site' } | { kind: 'unreachable'; serverError?: boolean } | { kind: 'app-off'; message: string | null },
  context: { typed: boolean; offline: boolean; host: string; product: string },
  strings: Pick<UiStrings, 'loginSiteNotFound' | 'loginSiteUnreachable' | 'gateOfflineMessage' | 'gateWrongSiteTitle' | 'gateDisabledMessage'>
): string {
  const fill = (s: string) => s.replace('{product}', context.product);
  const notFound = strings.loginSiteNotFound.replace('{host}', context.host);
  switch (verdict.kind) {
    case 'unreachable':
      // No answer (DNS, timeout, refused, 5xx) is not "no community here": that needs a site that answered.
      return context.typed && !context.offline ? strings.loginSiteUnreachable.replace('{host}', context.host) : strings.gateOfflineMessage;
    case 'wrong-site':
      return context.typed ? notFound : fill(strings.gateWrongSiteTitle);
    case 'app-off':
      return verdict.message ?? fill(strings.gateDisabledMessage);
  }
}
