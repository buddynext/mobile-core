/**
 * AgeGate: 16 or older, before anything else in the app, guests and opened links included.
 *
 *   <AgeGate waiting={<Splash />}><Stack /></AgeGate>
 *
 * The iPhone is asked first (iOS 26 and newer). When it gives no answer, or not within 10 seconds, the member is asked for the month and
 * year of birth, in words that do not name the age. The answer stays on this phone (`gate/ageRule.ts`).
 */

import { CalendarDays, ShieldX } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { answerFromRange, birthProblem, MIN_AGE, oldEnough, phoneKnowsAge, readAnswer, storedAnswer, validBirth, whileSlow, type AgeAnswer } from '../gate/ageRule';
import { openAppStorage } from '../offline/runtime';
import { useColors } from '../theme/ThemeProvider';
import { text } from '../theme/tokens';
import { openOnWebsite, openPage } from '../web/openOnWebsite';
import { Button } from './Button';
import { birthText } from './dateFieldModel';
import { IconDisc } from './Fact';
import { FormField } from './FormField';
import { headingMaxScale, LEAD_MAX_SCALE } from './largeText';
import { Section } from './ListSection';
import { AppBrandMark, type AppBrand } from './SiteLogo';
import { getUiLocale, useUiStrings } from './uiStrings';

const KEY = 'age-check';
/** The communities a refusal signed out of, for the links under it. */
const LEFT_KEY = 'age-check-left';

export interface AgeGateProps {
  children: ReactNode;
  /** Shown while the saved answer is read or the phone is asked. Default: an empty page. */
  waiting?: ReactNode;
  /** The app's privacy policy, linked from the refusal. */
  privacyUrl?: string | null;
  /** The answer an app kept itself before it used this one. Read once, when there is none here. */
  earlierAnswer?: () => Promise<string | null>;
  /** Sign out of every community (`leaveSites`), so a refused member gets no more notifications. Resolves which. */
  leave?: () => Promise<string[]>;
  /** The app's own icon and name (its brand profile), above the question: no site is known yet. */
  brand?: AppBrand;
}

interface AgeRangeModule {
  requestAgeRangeAsync(ages: { threshold1: number }): Promise<{ lowerBound: number | null; upperBound: number | null }>;
}

/** The phone's own answer, or null: not an iPhone on iOS 26, not shared, or not available. */
async function askPhone(): Promise<AgeAnswer | null> {
  if (!phoneKnowsAge(Platform.OS, Platform.Version)) return null;
  try {
    // Optional peer: without it the member is asked.
    const ageRange = require('expo-age-range') as AgeRangeModule;
    return answerFromRange(await ageRange.requestAgeRangeAsync({ threshold1: MIN_AGE }));
  } catch {
    return null;
  }
}

async function readSaved(earlierAnswer: AgeGateProps['earlierAnswer']): Promise<AgeAnswer | null> {
  try {
    return readAnswer((await openAppStorage().getItem(KEY)) ?? (await earlierAnswer?.()));
  } catch {
    return null; // Unreadable: asked again.
  }
}

/** `https://club.example/community` as `club.example/community`. */
const siteName = (siteUrl: string) => siteUrl.replace(/^https?:\/\//, '');

export function AgeGate({ children, waiting, privacyUrl, earlierAnswer, leave, brand }: AgeGateProps) {
  const colors = useColors();
  const strings = useUiStrings();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<AgeAnswer | 'waiting' | 'question' | 'readBack'>('waiting');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [asking, setAsking] = useState(false);
  const [left, setLeft] = useState<string[]>([]);

  /** The first answer counts: the phone's may still come while the member fills in ours. */
  const answered = useRef(false);

  const record = (answer: AgeAnswer) => {
    answered.current = true;
    setState(answer);
    // Not saved: asked again at the next start, which is safe.
    void Promise.resolve().then(() => openAppStorage().setItem(KEY, storedAnswer(answer))).catch(() => undefined);
  };

  useEffect(() => {
    let live = true;
    void (async () => {
      const saved = await readSaved(earlierAnswer);
      if (!live) return;
      if (saved) {
        setState(saved);
        return;
      }
      const ask = () => {
        if (live) setState((s) => (s === 'waiting' ? 'question' : s));
      };
      const phone = await whileSlow(askPhone(), ask);
      if (!phone) ask();
      else if (live && !answered.current) record(phone);
    })();
    return () => {
      live = false;
    };
    // Once per start: a new `earlierAnswer` function is the same answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // At every start too, not only at the refusal: a sign-out cut short is finished.
  useEffect(() => {
    if (state !== 'refused' || !leave) return;
    let live = true;
    void (async () => {
      const storage = openAppStorage();
      const before = JSON.parse((await storage.getItem(LEFT_KEY)) ?? '[]') as string[];
      if (live) setLeft(before);
      const all = [...new Set([...before, ...(await leave())])];
      if (live) setLeft(all);
      await storage.setItem(LEFT_KEY, JSON.stringify(all));
    })().catch(() => undefined);
    return () => {
      live = false;
    };
    // Once per refusal: a new `leave` function is the same sign-out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  if (state === 'passed') return <>{children}</>;
  if (state === 'waiting') return <>{waiting ?? <View style={[styles.fill, { backgroundColor: colors.bg }]} />}</>;

  const m = Number(month);
  const y = Number(year);
  const ready = month !== '' && year.length === 4 && validBirth(y, m);
  // A disabled Continue alone does not say what is wrong: the field that can never pass says it.
  const problem = birthProblem(month, year);
  const monthError = problem === 'month' ? strings.ageMonthInvalid : problem === 'future' ? strings.ageNotYet : undefined;
  const yearError = problem === 'year' ? strings.ageYearInvalid.replace('{year}', String(new Date().getFullYear())) : undefined;

  const checkAgain = async () => {
    setAsking(true);
    // Only the phone can end a refusal early, never a second try at our own question.
    if ((await whileSlow(askPhone(), () => setAsking(false))) === 'passed') record('passed');
    setAsking(false);
  };

  const page =
    state === 'refused'
      ? { icon: ShieldX, title: strings.ageRefusedTitle, body: left.length ? strings.ageSignedOut : '' }
      : { icon: CalendarDays, title: strings.ageTitle, body: state === 'readBack' ? strings.ageReadBack : strings.ageBody };

  return (
    // The number pad has no Done key, so Continue stays above it. The top inset is outside the scroll view, so large text never runs under the clock.
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.fill, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.page, { paddingTop: 24, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.head}>
          {/* No site is known yet: the app's own mark stands where the sign-in logo will. A refusal keeps its shield. */}
          {brand && state !== 'refused' ? <AppBrandMark brand={brand} /> : <IconDisc icon={page.icon} size={64} />}
          <Text accessibilityRole="header" maxFontSizeMultiplier={headingMaxScale(22)} style={[text.heroTitle, styles.center, { color: colors.ink }]}>
            {page.title}
          </Text>
          {page.body ? <Text maxFontSizeMultiplier={LEAD_MAX_SCALE} style={[text.body, styles.center, { color: colors.ink2 }]}>{page.body}</Text> : null}
        </View>

        {state === 'refused' ? (
          <View style={styles.actions}>
            {phoneKnowsAge(Platform.OS, Platform.Version) ? <Button block label={strings.ageCheckAgain} busy={asking} onPress={() => void checkAgain()} /> : null}
            {left.map((siteUrl) => (
              <Button key={siteUrl} block variant="secondary" label={strings.ageOpenSite.replace('{site}', siteName(siteUrl))} onPress={() => void openOnWebsite(siteUrl, '/')} />
            ))}
            {privacyUrl ? <Button block variant="ghost" label={strings.agePrivacy} onPress={() => void openPage(privacyUrl)} /> : null}
          </View>
        ) : null}

        {state === 'readBack' ? (
          <View style={styles.actions}>
            <Text style={[text.bigStat, styles.center, styles.birth, { color: colors.ink }]}>{birthText(y, m, getUiLocale() ?? 'en')}</Text>
            <Button block label={strings.confirm} onPress={() => record(oldEnough(y, m) ? 'passed' : 'refused')} />
            <Button block variant="ghost" label={strings.ageEdit} onPress={() => setState('question')} />
          </View>
        ) : null}

        {state === 'question' ? (
          <View style={styles.actions}>
            <Section fields>
              <FormField label={strings.ageMonth} placeholder="1-12" keyboard="number-pad" value={month} error={monthError} onChangeText={(v) => setMonth(v.replace(/\D/g, '').slice(0, 2))} />
              <FormField label={strings.ageYear} placeholder={strings.ageYearHint} keyboard="number-pad" value={year} error={yearError} onChangeText={(v) => setYear(v.replace(/\D/g, '').slice(0, 4))} />
            </Section>
            {/* Every answer is read back the same way, so a typo is caught without a hint at the age. */}
            <Button block label={strings.ageContinue} disabled={!ready} onPress={() => setState('readBack')} />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, gap: 24, width: '100%', maxWidth: 480, alignSelf: 'center' },
  head: { alignItems: 'center', gap: 12 },
  center: { textAlign: 'center' },
  birth: { marginBottom: 12 },
  actions: { gap: 12 },
});
