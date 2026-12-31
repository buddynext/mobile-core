/**
 * The kit login screen (K7-1, K7-2). One screen for every Wbcom app, driven by the site's
 * `/app/config` `auth` block:
 *
 *   1. the site step (skipped for a locked white-label build): an address field that starts
 *      empty, and the saved sites with a switcher;
 *   2. the doors: the password form (the site mints an app password from the WordPress
 *      password), a button per social provider (Apple rule on iOS), and "Continue on the
 *      website" (the site's own login through the connect-app bridge, or core's
 *      authorize-application screen on an older plugin).
 *
 * The screen owns no session state. It stores the credential (secure store) and hands the
 * result to `onSignedIn`; the app sets its session and starts its cache there.
 */

import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type TextInput,
} from 'react-native';
import Constants from 'expo-constants';
import { Check, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';

import type { AppCredential } from '../auth/appPassword';
import { openPage } from '../web/openOnWebsite';
import type { AuthConfig } from '../auth/authConfig';
import { createAppSession } from '../auth/appSession';
import { resendConfirmationLink } from '../auth/passwordLogin';
import type { ProductProfile } from '../config/productConfig';
import { createSiteStore, type SiteStore } from '../sites/siteStore';
import { createMemoryStorage } from '../storage/keyValueStorage';
import { verifySite, type SiteVerdict } from '../sites/verifySite';
import { isNetworkOffline } from '../net/networkState';
import { useNetworkState } from '../net/useNetworkState';
import { AccentTheme, useColors } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { AppBrandMark, SiteLogo } from '../ui/SiteLogo';
import { FormField } from '../ui/FormField';
import { GateScreen } from '../ui/GateScreen';
import { headingMaxScale, LEAD_MAX_SCALE } from '../ui/largeText';
import { useUiStrings } from '../ui/uiStrings';
import { WebsiteDoor } from './WebsiteDoor';
import { openAppStorage } from '../offline/runtime';
import {
  accountLinks,
  credentialErrors,
  isEmailUnverified,
  resendAddress,
  legalLinks,
  signInLegalLinks,
  passwordErrorKind,
  passwordErrorMessage,
  platformLabel,
  providerLabel,
  showOrDivider,
  readTermsAccepted,
  rememberTermsAccepted,
  selectDoors,
  signInHeld,
  siteErrorMessage,
  siteHost,
  siteUrlFromInput,
  loginContentPadding,
  termsGate,
  termsStep,
} from './loginModel';
import type { LegalLinks } from './loginModel';
import { SiteSwitcher } from './SiteSwitcher';

type Input = ComponentRef<typeof TextInput>;

/** The product, plus what the sign-in handshakes need. Usually spread from the brand profile. */
export interface LoginProduct extends ProductProfile {
  /** The app's URL scheme, from the brand profile. */
  scheme: string;
  /** Label on the credential row and the approve screen. Defaults to `name`. */
  appName?: string;
  /** Password route under the namespace. Defaults to `/auth/login`. */
  loginPath?: string;
  /**
   * The site's "send a new confirmation link" route under the namespace (takes `email`), e.g.
   * `/auth/verify-email/resend`. Set it and a password sign-in refused with `*_email_unverified`
   * offers "Send me a new link" under the message. Omit for a product whose site resends on its own.
   */
  verifyEmailResendPath?: string;
  /** SecureStore prefix for the per-install id. Defaults to "bn". */
  storagePrefix?: string;
  /**
   * The app's own icon (its brand kit, `require('../assets/...')`), shown with `appName` before
   * any site is known. A white-label profile passes its own.
   */
  brandIcon?: ImageSourcePropType;
}

export interface LoginScreenProps {
  product: LoginProduct;
  /** Saved sites. Omit for a locked build. */
  sites?: SiteStore;
  /** White-label build for one site: no site step. */
  lockedSiteUrl?: string;
  onSignedIn: (result: { siteUrl: string; credential: AppCredential }) => void | Promise<void>;
  /**
   * A saved site was picked. Return true when the app restored a stored sign-in for it (no
   * doors needed); false shows the doors.
   */
  onSiteChosen?: (siteUrl: string) => Promise<boolean>;
  /** A message above the doors, e.g. `loginExpired` after a 401 reset. */
  notice?: string | null;
  /**
   * A pre-sign-in step the site requires (terms), rendered above the doors. Passing it (or
   * `termsAccepted`) replaces the kit's built-in terms step (1.11.1).
   */
  termsSlot?: ReactNode;
  /**
   * Exactly `false` disables every sign-in door with a hint under `termsSlot`; undefined = no
   * gate from the app. Without this and `termsSlot`, the kit asks for the site's terms itself
   * whenever the site's `legal` block sets a terms URL (1.11.1).
   */
  termsAccepted?: boolean;
  /** Credential label in wp-admin. Defaults to "<appName> on iOS|Android". */
  deviceName?: string;
  /** App-specific extras under the doors (1.8.0), given the verified site and its auth block. */
  footerSlot?: (siteUrl: string, auth: AuthConfig) => ReactNode;
  /**
   * A saved site was removed (1.9.0). Sign out of it here (its push device, app password and
   * storage) and remove it from `sites`. Defaults to only removing it from `sites`.
   */
  onRemoveSite?: (siteUrl: string) => void | Promise<void>;
  /**
   * Opened from inside the app ("Switch community"): draws a ✕ that calls this, so the member
   * can go back to the community they are in. Omit on the signed-out sign-in route.
   */
  onClose?: () => void;
  /** The community the member is on now (Switch community): its saved row carries a check. Defaults to the active site. */
  currentSiteUrl?: string | null;
  /**
   * The publisher's own pages, used where the site's `legal` block sets none (1.14.0), so a
   * community with no privacy page still shows a Privacy Policy before sign-in (Apple 5.1.1(i)).
   * A `terms` here replaces Apple's standard EULA, the terms step's last fallback.
   */
  legalFallback?: Partial<LegalLinks>;
}

type Ready = Extract<SiteVerdict, { kind: 'ok' }>;

/** This build's version, the one the gate compares with the site's `min_app_version`. */
const APP_VERSION = Constants.expoConfig?.version;

/** Once the site is known the page wears its colour, as the app does after sign-in. */
export function LoginScreen(props: LoginScreenProps) {
  const [ready, setReady] = useState<Ready | null>(null);
  return (
    <AccentTheme accent={ready?.accent}>
      <LoginPage {...props} ready={ready} setReady={setReady} />
    </AccentTheme>
  );
}

function LoginPage({
  ready,
  setReady,
  product,
  sites,
  lockedSiteUrl,
  onSignedIn,
  onSiteChosen,
  notice,
  termsSlot,
  termsAccepted,
  deviceName,
  footerSlot,
  onRemoveSite,
  onClose,
  currentSiteUrl,
  legalFallback,
}: LoginScreenProps & { ready: Ready | null; setReady: (site: Ready | null) => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const strings = useUiStrings();
  const appName = product.appName ?? product.name;
  const session = useMemo(
    () => createAppSession({ scheme: product.scheme, appName, storagePrefix: product.storagePrefix }),
    [product.scheme, appName, product.storagePrefix]
  );
  const savedSites = useStore(sites ?? FALLBACK_STORE, (s) => s.sites);
  const lockedSite = lockedSiteUrl ? savedSites.find((s) => s.siteUrl === lockedSiteUrl) : undefined;
  // Before any site is known: the app's own mark (a locked build: until its site has been seen).
  const appMark = product.brandIcon ? <AppBrandMark brand={{ name: product.appName ?? product.name, icon: product.brandIcon }} /> : null;
  const activeSiteUrl = useStore(sites ?? FALLBACK_STORE, (s) => s.activeSiteUrl);

  const [checking, setChecking] = useState(false);
  // The site's minimum app version when this build is older: the update screen instead of the doors.
  const [tooOld, setTooOld] = useState<string | null>(null);
  const [siteError, setSiteError] = useState<string | null>(null);
  const [address, setAddress] = useState('');
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Errors that belong to one field are drawn under it, outlined; `error` is for the rest.
  const [fieldErrors, setFieldErrors] = useState<{ user?: string; password?: string }>({});
  // Refused because the email is not confirmed: the way to a new link, under the message.
  const [unverified, setUnverified] = useState(false);
  const [resendEmail, setResendEmail] = useState('');
  const [resendEmailError, setResendEmailError] = useState<string | undefined>();
  const [resendBusy, setResendBusy] = useState(false);
  const [resendNote, setResendNote] = useState<string | null>(null);
  const resendInput = useRef<Input>(null);
  const userInput = useRef<Input>(null);
  const passwordInput = useRef<Input>(null);
  const addressInput = useRef<Input>(null);
  const offline = isNetworkOffline(useNetworkState());
  // The built-in terms step (1.11.1): accepted per site and terms URL, in the app's storage.
  // The publisher's pages fill in once a site is verified; keyed by value, so an inline object prop is fine.
  // With no terms from the site or the app, the step asks for Apple's standard EULA, so it always shows.
  const { terms: fbTerms, privacy: fbPrivacy, guidelines: fbGuidelines } = legalFallback ?? {};
  const legal = useMemo(
    () => (ready ? signInLegalLinks(ready.legal, { terms: fbTerms, privacy: fbPrivacy, guidelines: fbGuidelines }) : legalLinks(undefined)),
    [ready, fbTerms, fbPrivacy, fbGuidelines]
  );
  const [accepted, setAccepted] = useState(false);
  const gate = termsGate(legal, { termsAccepted, hasTermsSlot: termsSlot !== undefined }, accepted);
  const held = signInHeld(gate.termsAccepted);
  useEffect(() => {
    setAccepted(false);
    if (!ready || !legal.terms || !gate.builtIn) return;
    let live = true;
    void readTermsAccepted(openAppStorage(), ready.siteUrl, legal.terms).then((yes) => {
      if (live) setAccepted(yes);
    });
    return () => {
      live = false;
    };
    // gate.builtIn only flips with the app's own props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, legal.terms, gate.builtIn]);
  const toggleAccepted = () => {
    if (!ready || !legal.terms) return;
    const next = !accepted;
    setAccepted(next);
    void rememberTermsAccepted(openAppStorage(), ready.siteUrl, next ? legal.terms : null);
  };

  const openSite = async (siteUrl: string, remember: boolean) => {
    setChecking(true);
    setSiteError(null);
    const verdict = await verifySite(siteUrl, product, { appVersion: APP_VERSION });
    setChecking(false);
    if (verdict.kind === 'app-too-old') {
      setTooOld(verdict.minAppVersion);
      return;
    }
    if (verdict.kind !== 'ok') {
      // `remember` = an address the member just typed: a miss there is most likely the address.
      setSiteError(siteErrorMessage(verdict, { typed: remember, offline, host: siteHost(siteUrl), product: product.name }, strings));
      if (remember) addressInput.current?.focus();
      return;
    }
    // Save a typed site, and refresh a saved one's name and logo from its current config.
    if (sites && (remember || sites.getState().sites.some((s) => s.siteUrl === verdict.siteUrl))) {
      await sites.getState().addSite({ siteUrl: verdict.siteUrl, name: verdict.name, logo: verdict.logo, logoDark: verdict.logoDark, icon: verdict.icon, accent: verdict.accent });
    }
    setError(null);
    setReady(verdict);
  };

  // The site to start on: the locked one, else the active saved one. Verified on mount so
  // the doors come from the site's current auth block, never a remembered one.
  // Opened as Switch community (`onClose`), it starts on the saved sites, never on the current site's doors.
  const startUrl = lockedSiteUrl ?? (onClose ? null : activeSiteUrl);
  useEffect(() => {
    if (startUrl) {
      void openSite(startUrl, false);
    }
    // Only on mount and when the active site itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startUrl]);

  const chooseSaved = async (siteUrl: string) => {
    await sites?.getState().setActive(siteUrl);
    if (onSiteChosen && (await onSiteChosen(siteUrl))) {
      return;
    }
    // The active-site effect verifies it; call directly when it was already active, or in
    // Switch community, where that effect is off.
    if (onClose || siteUrl === activeSiteUrl) {
      void openSite(siteUrl, false);
    }
  };

  const connectAddress = () => {
    const url = siteUrlFromInput(address);
    if (!url) {
      setSiteError(strings.loginSiteInvalid);
      addressInput.current?.focus();
      return;
    }
    void openSite(url, true);
  };

  const finish = async (result: { siteUrl: string; credential: AppCredential }) => {
    setPassword('');
    await onSignedIn(result);
  };

  const signInWithPassword = async () => {
    if (!ready || busy || held) return;
    const missing = credentialErrors(user, password, strings);
    setFieldErrors(missing);
    if (missing.user || missing.password) {
      setError(null);
      (missing.user ? userInput : passwordInput).current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    setUnverified(false);
    setResendNote(null);
    const result = await session.passwordSignIn({
      siteUrl: ready.siteUrl,
      namespace: product.namespace,
      loginPath: product.loginPath,
      user: user.trim(),
      password,
      allowInsecure: __DEV__,
      deviceName: deviceName ?? `${appName} on ${platformLabel(Platform.OS)}`,
    });
    setBusy(false);
    if (result.ok) {
      await finish(result);
      return;
    }
    const message = passwordErrorMessage(result.code, result.status, result.message, strings);
    if (passwordErrorKind(result.code, result.status) === 'wrong') {
      // A wrong password belongs under the password field; keep what was typed to fix it.
      setFieldErrors({ password: message });
      passwordInput.current?.focus();
      return;
    }
    setPassword('');
    setError(message);
    setUnverified(!!product.verifyEmailResendPath && isEmailUnverified(result.code));
  };

  const sendNewLink = async () => {
    if (!ready || !product.verifyEmailResendPath || resendBusy) return;
    // A typed email is used as is; after a username the member types the address.
    const email = resendAddress(user) ?? resendAddress(resendEmail);
    if (!email) {
      setResendEmailError(strings.loginResendEmailMissing);
      resendInput.current?.focus();
      return;
    }
    setResendBusy(true);
    setResendNote(null);
    const result = await resendConfirmationLink({ siteUrl: ready.siteUrl, namespace: product.namespace, path: product.verifyEmailResendPath, email });
    setResendBusy(false);
    // The site's own words when it sent some (sent, or too many requests).
    setResendNote(result.message ?? (result.ok ? strings.loginResendSent : strings.loginFailed));
  };

  const signInOnWebsite = async (provider?: string) => {
    if (!ready || busy || held) return;
    setBusy(true);
    setError(null);
    const result =
      ready.auth.bridge && ready.auth.connectUrl
        ? await session.connectViaBridge(ready.siteUrl, ready.auth.connectUrl, provider ? { provider } : undefined)
        : await session.signIn(ready.siteUrl);
    setBusy(false);
    if (result.ok) {
      await finish(result);
    } else if (result.reason !== 'cancelled' && result.reason !== 'dismissed') {
      setError(strings.loginWebsiteFailed);
    }
  };

  const changeSite = async () => {
    setReady(null);
    setError(null);
    setUnverified(false);
    setResendNote(null);
    setFieldErrors({});
    setAddress('');
    await sites?.getState().setActive(null);
  };

  const doors = ready ? selectDoors(ready.auth, Platform.OS, ready.siteUrl, __DEV__) : null;
  const links = ready && doors ? accountLinks(ready.siteUrl, ready.auth, doors) : { register: null, lostPassword: null };
  // Under the main button, whichever door that is: the password form's, or the website's when there is no form.
  const accountLinksRow =
    links.register || links.lostPassword ? (
      <View style={[styles.links, !(links.register && links.lostPassword) && styles.oneLink]}>
        {links.lostPassword ? (
          <Pressable onPress={() => void openAccountPage(links.lostPassword!)} accessibilityRole="link" style={styles.linkTarget}>
            <Text style={[styles.link, { color: colors.accentInk }]}>{strings.loginForgotPassword}</Text>
          </Pressable>
        ) : null}
        {links.register ? (
          <Pressable onPress={() => void openAccountPage(links.register!)} accessibilityRole="link" style={styles.linkTarget}>
            <Text style={[styles.link, { color: colors.accentInk }]}>{strings.loginCreateAccount}</Text>
          </Pressable>
        ) : null}
      </View>
    ) : null;
  // The site's own account pages open in the in-app browser; the app never asks for a URL.
  const openAccountPage = (url: string) => openPage(url).catch(() => undefined);
  const websiteDoor = doors ? (
    <WebsiteDoor doors={doors} label={strings.loginWebsite} disabled={busy || held} onPress={() => void signInOnWebsite()} />
  ) : null;
  const step = termsStep(legal, strings);
  // Inside the terms step.
  const legalRow =
    step.links.length > 0 ? (
      <View style={styles.legalLinks}>
        {step.links.map((link) => (
          <Pressable
            key={link.key}
            testID={link.key === 'terms' ? 'terms-link' : `${link.key}-link`}
            onPress={() => void openAccountPage(link.url)}
            accessibilityRole="link"
            style={styles.linkTarget}
          >
            <Text style={[styles.link, { color: colors.accentInk }]}>{link.label}</Text>
          </Pressable>
        ))}
      </View>
    ) : null;

  if (tooOld !== null) {
    const away = lockedSiteUrl
      ? onClose && { label: strings.close, onPress: onClose }
      : {
          label: strings.loginChangeSite,
          onPress: () => {
            setTooOld(null);
            void changeSite();
          },
        };
    return (
      <GateScreen status={{ ok: false, reason: 'app-too-old', minAppVersion: tooOld }} productName={product.name} otherAction={away || undefined} />
    );
  }

  return (
    <KeyboardAvoidingView style={[styles.fill, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {onClose ? (
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={strings.close}
          style={[styles.close, { top: insets.top + 4 }]}
        >
          <X size={24} color={colors.ink} />
        </Pressable>
      ) : null}
      <ScrollView contentContainerStyle={[styles.content, loginContentPadding(insets)]} keyboardShouldPersistTaps="handled">
        {notice ? (
          <Text style={[styles.notice, { color: colors.ink2, backgroundColor: colors.surfaceSunken }]} accessibilityLiveRegion="polite">
            {notice}
          </Text>
        ) : null}

        {checking && !ready ? (
          // A slow site: the app's own mark (icon and name) over the spinner, never a blank page.
          <View style={styles.block} testID="login-checking">
            {appMark}
            <ActivityIndicator color={colors.accentBorder} style={styles.spinner} accessibilityLabel={strings.loading} />
          </View>
        ) : null}

        {!ready && !checking && (!lockedSiteUrl || siteError) ? (
          <View style={styles.block}>
            {/* No site yet: the app's own mark. A locked build shows its site's logo once it has been seen. */}
            {lockedSiteUrl ? (
              <SiteLogo uri={lockedSite?.logo} darkUri={lockedSite?.logoDark} align="center" fallback={appMark} />
            ) : (
              appMark
            )}
            <Text style={[styles.title, { color: colors.ink }]} accessibilityRole="header" maxFontSizeMultiplier={headingMaxScale(24)}>
              {lockedSiteUrl ? (lockedSite?.name || siteHost(lockedSiteUrl)) : strings.loginSiteTitle}
            </Text>
            {lockedSiteUrl ? null : <Text style={[styles.body, { color: colors.ink3 }]} maxFontSizeMultiplier={LEAD_MAX_SCALE}>{strings.loginSiteMessage.replace('{product}', product.name)}</Text>}
            {lockedSiteUrl ? null : (
              <FormField
                label={strings.loginSiteLabel}
                value={address}
                onChangeText={(next) => {
                  setAddress(next);
                  setSiteError(null);
                }}
                placeholder={strings.loginSitePlaceholder}
                keyboard="url"
                autoCapitalize="none"
                error={siteError ?? undefined}
                inputRef={addressInput}
                returnKeyType="go"
                onSubmitEditing={connectAddress}
              />
            )}
            {siteError && lockedSiteUrl ? <Text style={[styles.error, { color: colors.danger }]} accessibilityLiveRegion="polite">{siteError}</Text> : null}
            <Button
              label={lockedSiteUrl ? strings.retry : strings.loginSiteContinue}
              block
              onPress={lockedSiteUrl ? () => void openSite(lockedSiteUrl, false) : connectAddress}
            />
            {sites ? (
              <View style={styles.saved}>
                <SiteSwitcher
                  sites={savedSites}
                  currentSiteUrl={currentSiteUrl ?? activeSiteUrl}
                  onSelect={(url) => void chooseSaved(url)}
                  onRemove={(url) => void (onRemoveSite ? onRemoveSite(url) : sites.getState().removeSite(url))}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {ready && doors ? (
          <View style={styles.block}>
            <SiteLogo key={ready.logo} uri={ready.logo} darkUri={ready.logoDark} align="center" />
            <Text style={[styles.title, lockedSiteUrl && styles.titleAlone, { color: colors.ink }]} accessibilityRole="header" maxFontSizeMultiplier={headingMaxScale(24)}>
              {strings.loginTitle.replace('{site}', ready.name)}
            </Text>
            {lockedSiteUrl ? null : (
              <Pressable onPress={() => void changeSite()} accessibilityRole="button" style={styles.change}>
                <Text style={[styles.link, { color: colors.accentInk }]}>
                  {ready.siteUrl.replace(/^https?:\/\//, '')} · {strings.loginChangeSite}
                </Text>
              </Pressable>
            )}
            {termsSlot}
            {gate.builtIn ? (
              <View style={styles.terms}>
                <Text style={[styles.body, { color: colors.ink2 }]}>{step.conduct}</Text>
                <Pressable
                  testID="terms-accept"
                  onPress={toggleAccepted}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: accepted }}
                  aria-checked={accepted}
                  // The box agrees to the conduct line and the terms together; a screen reader hears both.
                  accessibilityLabel={`${step.conduct} ${step.agree}`}
                  style={styles.check}
                >
                  <View
                    style={[
                      styles.box,
                      { borderColor: accepted ? colors.accent : colors.ink3, backgroundColor: accepted ? colors.accent : 'transparent' },
                    ]}
                  >
                    {accepted ? <Check size={16} color={colors.accentFg} strokeWidth={3} /> : null}
                  </View>
                  <Text style={[styles.agree, { color: colors.ink }]}>{step.agree}</Text>
                </Pressable>
                {legalRow}
              </View>
            ) : null}

            {doors.password ? (
              <View style={styles.form}>
                <FormField
                  label={strings.loginUserLabel}
                  value={user}
                  onChangeText={(next) => {
                    setUser(next);
                    setFieldErrors((e) => ({ ...e, user: undefined }));
                  }}
                  autoCapitalize="none"
                  keyboard="email-address"
                  error={fieldErrors.user}
                  inputRef={userInput}
                  returnKeyType="next"
                  onSubmitEditing={() => passwordInput.current?.focus()}
                />
                <FormField
                  label={strings.loginPasswordLabel}
                  value={password}
                  onChangeText={(next) => {
                    setPassword(next);
                    setFieldErrors((e) => ({ ...e, password: undefined }));
                  }}
                  secure
                  error={fieldErrors.password}
                  inputRef={passwordInput}
                  returnKeyType="go"
                  onSubmitEditing={() => void signInWithPassword()}
                />
                <Button label={strings.loginSubmit} block style={styles.submit} busy={busy} disabled={held} onPress={() => void signInWithPassword()} />
                {held ? <HeldReason text={strings.loginTermsRequired} color={colors.ink2} /> : null}
              </View>
            ) : null}

            {doors.password ? accountLinksRow : null}

            {doors.passwordInsecure ? (
              <Text style={[styles.body, { color: colors.ink3 }]} accessibilityLiveRegion="polite">
                {strings.loginInsecureSite}
              </Text>
            ) : null}

            {error ? (
              <Text style={[styles.error, { color: colors.danger }]} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}

            {unverified ? (
              <View style={styles.form} testID="login-resend">
                {resendAddress(user) ? null : (
                  <FormField
                    label={strings.loginResendEmailLabel}
                    value={resendEmail}
                    onChangeText={(next) => {
                      setResendEmail(next);
                      setResendEmailError(undefined);
                    }}
                    autoCapitalize="none"
                    keyboard="email-address"
                    autoComplete="email"
                    error={resendEmailError}
                    inputRef={resendInput}
                    returnKeyType="send"
                    onSubmitEditing={() => void sendNewLink()}
                  />
                )}
                <Button label={strings.loginResendLink} variant="secondary" block busy={resendBusy} onPress={() => void sendNewLink()} />
                {resendNote ? (
                  <Text style={[styles.held, { color: colors.ink2 }]} accessibilityLiveRegion="polite">
                    {resendNote}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {/* Beside the password form, the website door is a small link right under the form or its error. */}
            {doors.password ? websiteDoor : null}

            {showOrDivider(doors) ? <Text style={[styles.or, { color: colors.ink3 }]}>{strings.loginOr}</Text> : null}

            {doors.providers.length > 0 || !doors.password ? (
              <View style={styles.form}>
                {/* Without a password form, the reason sits with the website buttons it disables. */}
                {held && !doors.password ? <HeldReason text={strings.loginTermsRequired} color={colors.ink2} /> : null}
                {doors.providers.map((provider) => (
                  <Button
                    key={provider.id}
                    label={providerLabel(provider, strings)}
                    variant="secondary"
                    block
                    disabled={busy || held}
                    onPress={() => void signInOnWebsite(provider.id)}
                  />
                ))}
                {doors.password ? null : websiteDoor}
              </View>
            ) : null}
            {doors.password ? null : accountLinksRow}
            {footerSlot ? footerSlot(ready.siteUrl, ready.auth) : null}
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Why the sign-in buttons are disabled, next to them (never a disabled button with no reason). */
function HeldReason({ text, color }: { text: string; color: string }) {
  return (
    <Text style={[styles.held, { color }]} accessibilityLiveRegion="polite">
      {text}
    </Text>
  );
}

// A store with no sites, so the hooks above run in the same order with or without `sites`.
const FALLBACK_STORE = createSiteStore({ storage: createMemoryStorage() });

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // From the top, not centred: an error or notice must not move the fields.
  content: { flexGrow: 1, padding: 24, paddingVertical: 48 },
  block: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: 12 },
  title: { fontSize: 24, fontWeight: '700', textAlign: 'center' },
  // Without the "Change site" line under it, the title would sit on the first button.
  titleAlone: { marginBottom: 12 },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 8 },
  notice: { fontSize: 14, lineHeight: 20, padding: 12, borderRadius: 10, marginBottom: 16, maxWidth: 420, alignSelf: 'center', textAlign: 'center', overflow: 'hidden' },
  spinner: { marginVertical: 24 },
  change: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  linkTarget: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  held: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  close: { position: 'absolute', start: 8, zIndex: 1, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  link: { fontSize: 14, fontWeight: '600' },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, minHeight: 44, alignItems: 'center' },
  oneLink: { justifyContent: 'center' },
  form: { gap: 12 },
  submit: { marginTop: 8 },
  or: { textAlign: 'center', fontSize: 13, marginVertical: 4 },
  error: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  saved: { marginTop: 16 },
  terms: { gap: 4 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  agree: { flex: 1, fontSize: 15, lineHeight: 22 },
  legalLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16 },
});
