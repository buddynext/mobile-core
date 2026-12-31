/**
 * uiStrings — the localizable copy mobile-core's own components render.
 *
 * mobile-core stays free of react-i18next (it is a shell, not an app), yet ErrorState,
 * OfflineState, ConfirmSheet, ActionSheet, and ScreenHeader all render user-facing copy.
 * This module is the seam: a tiny module-level store with English defaults that the HOST
 * APP overwrites from its own i18n catalog (at boot and again on every locale change).
 *
 * Components read it via `useUiStrings()` (useSyncExternalStore) so mounted screens
 * re-render the moment the app pushes a new locale's strings; non-React code can call
 * `getUiStrings()` for a snapshot.
 */

import { useSyncExternalStore } from 'react';

export interface UiStrings {
  /** ErrorState title. */
  somethingWrong: string;
  /** ErrorState body. */
  couldNotLoad: string;
  /** ErrorState retry button. */
  retry: string;
  /** ConfirmSheet / ActionSheet cancel default. */
  cancel: string;
  /** ConfirmSheet confirm default. */
  confirm: string;
  /** ScreenHeader back-button accessibility label. */
  back: string;
  /** Skeleton accessibility label. */
  loading: string;
  /** OfflineState title. */
  offlineTitle: string;
  /** OfflineState body. */
  offlineMessage: string;
  /** OfflineState title when nothing is saved for the screen (AsyncBoundary, offline with no cache). */
  offlineEmptyTitle: string;
  /** OfflineBar text (shown above cached content). */
  offlineBar: string;
  showPassword: string;
  hidePassword: string;
  /** Device online but the site did not answer (timeout or server error). */
  siteUnreachableBar: string;
  /** Error copy for HTTP 401 (session expired / signed out). */
  signedOutTitle: string;
  signedOutMessage: string;
  /** Error copy for HTTP 403. */
  forbiddenTitle: string;
  forbiddenMessage: string;
  /** Error copy for HTTP 404. */
  notFoundTitle: string;
  notFoundMessage: string;
  /** uploadRefusal: file over the site's limit. Placeholders: {name}, {size}. */
  uploadTooLarge: string;
  /** uploadRefusal: type the site does not accept. Placeholder: {name}. */
  uploadWrongType: string;
  /** App gate (1.6.0). Placeholder {product}: the product name from the brand profile. */
  /** AgeGate. The question never names the age. */
  ageTitle: string;
  ageBody: string;
  ageMonth: string;
  ageYear: string;
  ageYearHint: string;
  ageMonthInvalid: string;
  ageYearInvalid: string;
  ageNotYet: string;
  ageContinue: string;
  ageReadBack: string;
  ageEdit: string;
  ageRefusedTitle: string;
  ageCheckAgain: string;
  agePrivacy: string;
  /** Under the refusal, when the member was signed in. */
  ageSignedOut: string;
  /** The button to that community's website. {site}. */
  ageOpenSite: string;
  gateOfflineTitle: string;
  gateOfflineMessage: string;
  gateWrongSiteTitle: string;
  gateWrongSiteMessage: string;
  gateUpdateTitle: string;
  gateUpdateMessage: string;
  gateDisabledTitle: string;
  gateDisabledMessage: string;
  /** The plain-text row for a feature that lives on the website only. */
  availableOnWebsite: string;
  /** The link row that opens the same page on the website. */
  openOnWebsite: string;
  /** Login screen (1.7.0). {product}: the product name; {site}: the site name. */
  loginSiteTitle: string;
  loginSiteMessage: string;
  loginSiteLabel: string;
  loginSitePlaceholder: string;
  loginSiteContinue: string;
  loginSiteInvalid: string;
  /** An address that does not resolve or is not a community this app can open. {host}: what the member typed. */
  loginSiteNotFound: string;
  loginSiteUnreachable: string;
  loginSavedSites: string;
  /** Screen-reader suffix on the saved site the member is on now. */
  loginCurrentSite: string;
  loginRemoveSite: string;
  loginTitle: string;
  loginChangeSite: string;
  loginUserLabel: string;
  loginPasswordLabel: string;
  loginSubmit: string;
  loginOr: string;
  loginWebsite: string;
  /** Link under the password form (1.8.0), shown when the site has registration open. */
  loginCreateAccount: string;
  /** Link under the password form (1.8.0). */
  loginForgotPassword: string;
  /** Exact wording required by Apple's brand rules. */
  signInWithApple: string;
  /** {provider}: e.g. "Google". */
  continueWithProvider: string;
  loginExpired: string;
  loginMissing: string;
  /** Under the empty email/username field. */
  loginUserMissing: string;
  /** Under the empty password field. */
  loginPasswordMissing: string;
  loginWrong: string;
  loginTokenCannotMint: string;
  loginInsecureSite: string;
  loginTermsRequired: string;
  /**
   * Built-in terms step (1.11.1): the line above the checkbox (Apple guideline 1.2). It must say plainly there is
   * no tolerance for objectionable content or abusive members: the fallback terms (Apple's EULA) do not.
   */
  loginTermsConduct: string;
  /** Built-in terms step (1.11.1): the checkbox label; it agrees to the line above and the terms together. */
  loginTermsAgree: string;
  loginTermsLink: string;
  loginPrivacyLink: string;
  loginGuidelinesLink: string;
  loginTwoFactor: string;
  loginPasswordUnavailable: string;
  loginNetwork: string;
  loginFailed: string;
  loginWebsiteFailed: string;
  /** Under the "confirm your email first" refusal: sends a new confirmation link. */
  loginResendLink: string;
  /** Asked for when the member signed in with a username, so the link has an address. */
  loginResendEmailLabel: string;
  /** After the site took the request, when it sent no words of its own. */
  loginResendSent: string;
  /** The email field above is empty or not an email. */
  loginResendEmailMissing: string;
  /** ReactionPicker (1.10.0): the screen-reader action on the trigger that opens the picker. */
  chooseReaction: string;
  /** Close button label (screen header, media viewer). */
  close: string;
  /** SearchField clear button. */
  clearSearch: string;
  /** StarRating for screen readers. Placeholders: {value}, {max}. */
  ratingOutOf: string;
  /** relativeTime (1.11.2): the short feed scale. Units take {count}; plural forms via i18next `_one`/`_other` keys. */
  timeNow: string;
  timeMinutes: string;
  timeHours: string;
  timeDays: string;
  /** shareLink (1.12.0): toast when the share sheet fails. Followed by the reason, then shareOpeningPage. */
  shareFailed: string;
  /** shareLink (1.12.0): closes the failure toast; the page opens in the in-app browser. */
  shareOpeningPage: string;
  /** shareLink (1.12.1): toast when the url is refused (not http(s), malformed, or carries credentials). */
  shareUnavailable: string;
  /** describeApiError (1.12.1): a missing route (rest_no_route) or a 5xx with no message; replaces raw server text. */
  featureUnavailable: string;
  /** Fallback text when an error carries no message at all. */
  unknownError: string;
  /** pickedFileBlob (web): a queued upload's picked file did not survive a page load. Shown on the failed item. */
  fileGone: string;
  /** openSystemLink: toast when no app on the device can open a mailto:/tel:/sms:/map/otpauth link. */
  linkCannotOpen: string;
  /** ModuleMissingState: the site lacks a plugin/module this screen needs. {module}: its name, passed by the app. */
  moduleMissingTitle: string;
  /** With an "Open on the website" button. */
  moduleMissingMessage: string;
  /** No website button: never tells the member to use a website they cannot reach from here. */
  moduleMissingMessageNoWebsite: string;
  /** AccessOnHoldState: a 403 meaning the member's access is paused (suspended, unpaid, pending review). */
  accessOnHoldTitle: string;
  accessOnHoldMessage: string;
  accessOnHoldMessageNoWebsite: string;
  /** MediaViewer: an image's position for screen readers. {index}, {count}. */
  mediaViewerImage: string;
  /** ChoiceField and DateField. */
  choose: string;
  /** ChoiceField: the search box over a long list, and its line when nothing matches. */
  searchChoices: string;
  nothingFound: string;
  pickDate: string;
  notSet: string;
  /** useLeaveGuard: the question before unsaved changes are left. */
  discardTitle: string;
  discardMessage: string;
  discard: string;
  keepEditing: string;
  clear: string;
  done: string;
  day: string;
  month: string;
  year: string;
}

/** English defaults — the fallback when the host app never calls setUiStrings. */
const DEFAULT_UI_STRINGS: UiStrings = {
  somethingWrong: 'Something went wrong',
  couldNotLoad: 'We could not load this. Please try again.',
  retry: 'Try again',
  cancel: 'Cancel',
  confirm: 'Confirm',
  back: 'Back',
  loading: 'Loading',
  offlineTitle: 'You are offline',
  offlineMessage: 'This will load as soon as you are back online.',
  offlineEmptyTitle: 'Nothing saved here yet',
  offlineBar: 'Offline. This may not be the latest.',
  showPassword: 'Show',
  hidePassword: 'Hide',
  siteUnreachableBar: 'Can’t reach the site. This may not be the latest.',
  signedOutTitle: 'Please sign in again',
  signedOutMessage: 'Your session has ended. Sign in to keep going.',
  forbiddenTitle: 'You do not have access',
  forbiddenMessage: 'This is private or you are not allowed to see it.',
  notFoundTitle: 'Not found',
  notFoundMessage: 'This may have been removed or never existed.',
  uploadTooLarge: '{name} is too large (this community allows up to {size}).',
  uploadWrongType: '{name}: this community does not accept this file type.',
  ageTitle: 'When were you born?',
  ageBody: 'We ask everyone once. Your date of birth is not saved and not sent to anyone.',
  ageMonth: 'Month',
  ageYear: 'Year',
  ageYearHint: 'Four digits',
  ageMonthInvalid: 'Enter a month from 1 to 12.',
  ageYearInvalid: 'Enter a year from 1900 to {year}.',
  ageNotYet: 'That month has not come yet.',
  ageContinue: 'Continue',
  ageReadBack: 'Is this right?',
  ageEdit: 'Change it',
  ageRefusedTitle: 'You need to be 16 or older to use this app.',
  ageCheckAgain: 'Check again',
  agePrivacy: 'Privacy policy',
  ageSignedOut: 'You are signed out on this phone. To delete your account, sign in on the website.',
  ageOpenSite: 'Open {site}',
  gateOfflineTitle: 'We could not reach this site',
  gateOfflineMessage: 'Check your connection and try again.',
  gateWrongSiteTitle: 'This site is not set up for the {product} app',
  gateWrongSiteMessage: 'Check the address, or ask the site owner to set up the app.',
  gateUpdateTitle: 'Update the app',
  gateUpdateMessage: 'This site needs a newer version of the {product} app.',
  gateDisabledTitle: 'The app is not available',
  gateDisabledMessage: 'This site has not turned on the {product} app. You can still use the website.',
  availableOnWebsite: 'Available on the website',
  openOnWebsite: 'Open on the website',
  loginSiteTitle: 'Connect to your community',
  loginSiteMessage: 'Enter the address of the site you use with the {product} app.',
  loginSiteLabel: 'Site address',
  loginSitePlaceholder: 'example.com',
  loginSiteContinue: 'Continue',
  loginSiteInvalid: 'Enter a site address such as example.com.',
  loginSiteNotFound: "We couldn't find a community at {host}. Check the address.",
  loginSiteUnreachable: "We couldn't reach {host}. Check the address and your connection, then try again.",
  loginSavedSites: 'Your sites',
  loginCurrentSite: 'current site',
  loginRemoveSite: 'Remove {site}',
  loginTitle: 'Sign in to {site}',
  loginChangeSite: 'Change site',
  loginUserLabel: 'Email or username',
  loginPasswordLabel: 'Password',
  loginSubmit: 'Sign in',
  loginOr: 'or',
  loginWebsite: 'Continue on the website',
  loginCreateAccount: 'Create account',
  loginForgotPassword: 'Forgot password?',
  signInWithApple: 'Sign in with Apple',
  continueWithProvider: 'Continue with {provider}',
  loginExpired: 'Your sign-in has ended. Please sign in again.',
  loginMissing: 'Enter your email or username and your password.',
  loginUserMissing: 'Enter your email or username.',
  loginPasswordMissing: 'Enter your password.',
  loginWrong: 'That email, username or password is not right.',
  loginTermsRequired: 'Accept the terms to sign in',
  loginTermsConduct:
    'There is no tolerance for objectionable content or abusive members. You can report content and block members, and the community removes what breaks its rules.',
  loginTermsAgree: 'I agree to these rules and the Terms of Use',
  loginTermsLink: 'Terms of Use',
  loginPrivacyLink: 'Privacy Policy',
  loginGuidelinesLink: 'Community guidelines',
  loginInsecureSite: 'This site needs a secure (https) connection to sign in with a password here. Continue on the website instead.',
  loginTokenCannotMint:
    'That looks like an app password. Sign in with your account password, or continue on the website.',
  loginTwoFactor: 'Your account uses two-step sign-in. Continue on the website to finish signing in.',
  loginPasswordUnavailable: 'This site does not allow password sign-in from the app. Continue on the website.',
  loginNetwork: 'We could not reach the site. Check your connection and try again.',
  loginFailed: 'We could not sign you in. Please try again.',
  loginWebsiteFailed: 'The website did not finish signing you in. Please try again.',
  loginResendLink: 'Send me a new link',
  loginResendEmailLabel: 'Your email address',
  loginResendSent: 'Check your email for a new link.',
  loginResendEmailMissing: 'Enter the email address of your account.',
  chooseReaction: 'Choose a reaction',
  close: 'Close',
  clearSearch: 'Clear search',
  ratingOutOf: '{value} out of {max} stars',
  timeNow: 'now',
  timeMinutes: '{count}m',
  timeHours: '{count}h',
  timeDays: '{count}d',
  shareFailed: 'Could not open the share sheet',
  shareOpeningPage: 'Opening the page instead.',
  shareUnavailable: "This link can't be shared.",
  featureUnavailable: "This part of the site isn't available right now.",
  unknownError: 'Unknown error',
  fileGone: 'The file is no longer on this page. Discard this and pick it again.',
  linkCannotOpen: 'No app on this device can open this link.',
  moduleMissingTitle: 'This needs {module}',
  moduleMissingMessage: 'This site has not turned on {module} yet. Ask the site owner, or open it on the website.',
  moduleMissingMessageNoWebsite: 'This site has not turned on {module} yet. Ask the site owner to turn it on.',
  accessOnHoldTitle: 'Your access is on hold',
  accessOnHoldMessage: 'The site has paused your access to this. Check your account on the website, or contact the site owner.',
  accessOnHoldMessageNoWebsite: 'The site has paused your access to this. Contact the site owner.',
  mediaViewerImage: 'Image {index} of {count}',
  choose: 'Choose',
  searchChoices: 'Search',
  nothingFound: 'Nothing found',
  pickDate: 'Pick a date',
  notSet: 'not set',
  discardTitle: 'Discard your changes?',
  discardMessage: 'What you changed here is not saved yet.',
  discard: 'Discard',
  keepEditing: 'Keep editing',
  clear: 'Clear',
  done: 'Done',
  day: 'Day',
  month: 'Month',
  year: 'Year',
};

let current: UiStrings = DEFAULT_UI_STRINGS;

const listeners = new Set<() => void>();

/**
 * Overlay translated copy onto the store and notify mounted components. Empty or missing
 * values are ignored per key (a half-translated catalog never blanks a button label).
 */
export function setUiStrings(partial: Partial<UiStrings>): void {
  const next = { ...current };
  let changed = false;
  for (const key of Object.keys(partial) as (keyof UiStrings)[]) {
    const value = partial[key];
    if (typeof value === 'string' && value.length > 0 && next[key] !== value) {
      next[key] = value;
      changed = true;
    }
  }
  if (!changed) {
    return;
  }
  current = next;
  listeners.forEach((listener) => listener());
}

let uiLocale: string | null = null;
let pluralizer: ((key: keyof UiStrings, count: number) => string | undefined) | null = null;

/** The app's chosen language (set by createI18n); `null` until one is set. Never the device locale. */
export function setUiLocale(locale: string | null): void {
  uiLocale = locale;
}

export function getUiLocale(): string | null {
  return uiLocale;
}

/** createI18n installs a count-aware lookup so plural forms resolve through i18next. */
export function setUiPlural(fn: typeof pluralizer): void {
  pluralizer = fn;
}

/** A UiStrings entry with {count} filled in, using the catalog's plural form when it has one. */
export function uiCount(key: keyof UiStrings, count: number): string {
  const text = pluralizer?.(key, count) ?? current[key];
  return text.replace(/\{\{?count\}?\}/g, String(count));
}

/** Snapshot of the current strings — for non-React callers. */
export function getUiStrings(): UiStrings {
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The current strings, re-rendering the component when the host app swaps locales. */
export function useUiStrings(): UiStrings {
  return useSyncExternalStore(subscribe, getUiStrings, getUiStrings);
}
