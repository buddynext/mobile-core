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

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Check } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';

import type { AppCredential } from '../auth/appPassword';
import type { AuthConfig } from '../auth/authConfig';
import { createAppSession } from '../auth/appSession';
import type { ProductProfile } from '../config/productConfig';
import { createSiteStore, type SiteStore } from '../sites/siteStore';
import { createMemoryStorage } from '../storage/keyValueStorage';
import { verifySite, type SiteVerdict } from '../sites/verifySite';
import { useColors } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import { headingMaxScale } from '../ui/largeText';
import { useUiStrings, type UiStrings } from '../ui/uiStrings';
import { openAppStorage } from '../offline/runtime';
import {
  accountLinks,
  legalLinks,
  passwordErrorKind,
  passwordErrorMessage,
  platformLabel,
  providerLabel,
  readTermsAccepted,
  rememberTermsAccepted,
  selectDoors,
  signInHeld,
  siteUrlFromInput,
  loginContentPadding,
  termsGate,
  termsStep,
} from './loginModel';
import { SiteSwitcher } from './SiteSwitcher';

/** The product, plus what the sign-in handshakes need. Usually spread from the brand profile. */
export interface LoginProduct extends ProductProfile {
  /** The app's URL scheme, from the brand profile. */
  scheme: string;
  /** Label on the credential row and the approve screen. Defaults to `name`. */
  appName?: string;
  /** Password route under the namespace. Defaults to `/auth/login`. */
  loginPath?: string;
  /** SecureStore prefix for the per-install id. Defaults to "bn". */
  storagePrefix?: string;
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
}

type Ready = Extract<SiteVerdict, { kind: 'ok' }>;

function verdictMessage(verdict: Exclude<SiteVerdict, { kind: 'ok' }>, strings: UiStrings, product: string): string {
  const fill = (s: string) => s.replace('{product}', product);
  switch (verdict.kind) {
    case 'unreachable':
      return strings.gateOfflineMessage;
    case 'wrong-site':
      return fill(strings.gateWrongSiteTitle);
    case 'app-off':
      return verdict.message ?? fill(strings.gateDisabledMessage);
  }
}

export function LoginScreen({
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
}: LoginScreenProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const strings = useUiStrings();
  const appName = product.appName ?? product.name;
  const session = useMemo(
    () => createAppSession({ scheme: product.scheme, appName, storagePrefix: product.storagePrefix }),
    [product.scheme, appName, product.storagePrefix]
  );
  const savedSites = useStore(sites ?? FALLBACK_STORE, (s) => s.sites);
  const activeSiteUrl = useStore(sites ?? FALLBACK_STORE, (s) => s.activeSiteUrl);

  const [ready, setReady] = useState<Ready | null>(null);
  const [checking, setChecking] = useState(false);
  const [siteError, setSiteError] = useState<string | null>(null);
  const [address, setAddress] = useState('');
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The built-in terms step (1.11.1): accepted per site and terms URL, in the app's storage.
  const legal = useMemo(() => legalLinks(ready?.legal), [ready]);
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
    const verdict = await verifySite(siteUrl, product);
    setChecking(false);
    if (verdict.kind !== 'ok') {
      setSiteError(verdictMessage(verdict, strings, product.name));
      return;
    }
    if (remember && sites) {
      await sites.getState().addSite({ siteUrl: verdict.siteUrl, name: verdict.name, logo: verdict.logo, accent: verdict.accent });
    }
    setError(null);
    setReady(verdict);
  };

  // The site to start on: the locked one, else the active saved one. Verified on mount so
  // the doors come from the site's current auth block, never a remembered one.
  const startUrl = lockedSiteUrl ?? activeSiteUrl;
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
    // The active-site effect verifies it; call directly when it was already active.
    if (siteUrl === activeSiteUrl) {
      void openSite(siteUrl, false);
    }
  };

  const connectAddress = () => {
    const url = siteUrlFromInput(address);
    if (!url) {
      setSiteError(strings.loginSiteInvalid);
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
    if (!user.trim() || !password) {
      setError(strings.loginMissing);
      return;
    }
    setBusy(true);
    setError(null);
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
    if (passwordErrorKind(result.code, result.status) !== 'wrong') {
      setPassword('');
    }
    setError(passwordErrorMessage(result.code, result.status, result.message, strings));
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
    setAddress('');
    await sites?.getState().setActive(null);
  };

  const doors = ready ? selectDoors(ready.auth, Platform.OS, ready.siteUrl, __DEV__) : null;
  const links = ready && doors ? accountLinks(ready.siteUrl, ready.auth, doors) : { register: null, lostPassword: null };
  // The site's own account pages open in the in-app browser; the app never asks for a URL.
  const openPage = (url: string) => WebBrowser.openBrowserAsync(url).catch(() => undefined);

  return (
    <KeyboardAvoidingView style={[styles.fill, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.content, loginContentPadding(insets)]} keyboardShouldPersistTaps="handled">
        {notice ? (
          <Text style={[styles.notice, { color: colors.ink2, backgroundColor: colors.surfaceSunken }]} accessibilityLiveRegion="polite">
            {notice}
          </Text>
        ) : null}

        {checking && !ready ? (
          <ActivityIndicator color={colors.accent} style={styles.spinner} accessibilityLabel={strings.loading} />
        ) : null}

        {!ready && !checking && (!lockedSiteUrl || siteError) ? (
          <View style={styles.block}>
            <Text style={[styles.title, { color: colors.ink }]} accessibilityRole="header" maxFontSizeMultiplier={headingMaxScale(24)}>
              {strings.loginSiteTitle}
            </Text>
            <Text style={[styles.body, { color: colors.ink3 }]}>{strings.loginSiteMessage.replace('{product}', product.name)}</Text>
            {lockedSiteUrl ? null : (
              <FormField
                label={strings.loginSiteLabel}
                value={address}
                onChangeText={setAddress}
                placeholder={strings.loginSitePlaceholder}
                keyboard="url"
                autoCapitalize="none"
              />
            )}
            {siteError ? <Text style={[styles.error, { color: colors.danger }]} accessibilityLiveRegion="polite">{siteError}</Text> : null}
            <Button
              label={lockedSiteUrl ? strings.retry : strings.loginSiteContinue}
              block
              onPress={lockedSiteUrl ? () => void openSite(lockedSiteUrl, false) : connectAddress}
            />
            {sites ? (
              <View style={styles.saved}>
                <SiteSwitcher
                  sites={savedSites}
                  onSelect={(url) => void chooseSaved(url)}
                  onRemove={(url) => void (onRemoveSite ? onRemoveSite(url) : sites.getState().removeSite(url))}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {ready && doors ? (
          <View style={styles.block}>
            <Text style={[styles.title, { color: colors.ink }]} accessibilityRole="header" maxFontSizeMultiplier={headingMaxScale(24)}>
              {strings.loginTitle.replace('{site}', ready.name)}
            </Text>
            {lockedSiteUrl ? null : (
              <Pressable onPress={() => void changeSite()} accessibilityRole="button" hitSlop={8} style={styles.change}>
                <Text style={[styles.link, { color: colors.accentInk }]}>
                  {ready.siteUrl.replace(/^https?:\/\//, '')} · {strings.loginChangeSite}
                </Text>
              </Pressable>
            )}
            {termsSlot}
            {gate.builtIn ? (() => {
              const step = termsStep(legal, strings);
              return (
                <View style={styles.terms}>
                  <Text style={[styles.body, { color: colors.ink2 }]}>{step.conduct}</Text>
                  <Pressable
                    testID="terms-accept"
                    onPress={toggleAccepted}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: accepted }}
                    accessibilityLabel={step.agree}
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
                  <View style={styles.legalLinks}>
                    {step.links.map((link) => (
                      <Pressable
                        key={link.key}
                        testID={link.key === 'terms' ? 'terms-link' : `${link.key}-link`}
                        onPress={() => void openPage(link.url)}
                        accessibilityRole="link"
                        hitSlop={8}
                        style={styles.legalLink}
                      >
                        <Text style={[styles.link, { color: colors.accentInk }]}>{link.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              );
            })() : null}
            {held ? <Text style={[styles.body, { color: colors.ink3 }]}>{strings.loginTermsRequired}</Text> : null}

            {doors.password ? (
              <View style={styles.form}>
                <FormField
                  label={strings.loginUserLabel}
                  value={user}
                  onChangeText={setUser}
                  autoCapitalize="none"
                  keyboard="email-address"
                />
                <FormField label={strings.loginPasswordLabel} value={password} onChangeText={setPassword} secure />
                <Button label={strings.loginSubmit} block busy={busy} disabled={held} onPress={() => void signInWithPassword()} />
              </View>
            ) : null}

            {links.register || links.lostPassword ? (
              <View style={styles.links}>
                {links.lostPassword ? (
                  <Pressable onPress={() => void openPage(links.lostPassword!)} accessibilityRole="link" hitSlop={8}>
                    <Text style={[styles.link, { color: colors.accentInk }]}>{strings.loginForgotPassword}</Text>
                  </Pressable>
                ) : null}
                {links.register ? (
                  <Pressable onPress={() => void openPage(links.register!)} accessibilityRole="link" hitSlop={8}>
                    <Text style={[styles.link, { color: colors.accentInk }]}>{strings.loginCreateAccount}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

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

            {doors.password ? <Text style={[styles.or, { color: colors.ink3 }]}>{strings.loginOr}</Text> : null}

            <View style={styles.form}>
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
              <Button
                label={strings.loginWebsite}
                variant={doors.password ? 'secondary' : 'primary'}
                block
                disabled={busy || held}
                onPress={() => void signInOnWebsite()}
              />
            </View>
            {footerSlot ? footerSlot(ready.siteUrl, ready.auth) : null}
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// A store with no sites, so the hooks above run in the same order with or without `sites`.
const FALLBACK_STORE = createSiteStore({ storage: createMemoryStorage() });

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24, paddingVertical: 48 },
  block: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: 12 },
  title: { fontSize: 24, fontWeight: '700', textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 8 },
  notice: { fontSize: 14, lineHeight: 20, padding: 12, borderRadius: 10, marginBottom: 16, maxWidth: 420, alignSelf: 'center', textAlign: 'center', overflow: 'hidden' },
  spinner: { marginVertical: 24 },
  change: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  link: { fontSize: 14, fontWeight: '600' },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, minHeight: 44, alignItems: 'center' },
  form: { gap: 12 },
  or: { textAlign: 'center', fontSize: 13, marginVertical: 4 },
  error: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  saved: { marginTop: 16 },
  terms: { gap: 4 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  agree: { flex: 1, fontSize: 15, lineHeight: 22 },
  legalLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16 },
  legalLink: { minHeight: 40, justifyContent: 'center' },
});
