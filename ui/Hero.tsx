/** The top of a detail page or profile: picture, name, one line, tags, on white from edge to edge. */

import { useColors } from '../theme/ThemeProvider';
import { layout, text } from '../theme/tokens';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CachedImage } from './CachedImage';
import { headingMaxScale } from './largeText';

export interface HeroProps {
  title: string;
  /** What kind of thing it is (EVENT, LISTING). */
  eyebrow?: string;
  subtitle?: string;
  onSubtitlePress?: () => void;
  /** Picture address, or your own media (a gallery, a player). Leave it out when there is none: no grey box is drawn. */
  cover?: string | ReactNode;
  coverAspect?: number;
  /** A logo, date tile or avatar. */
  leading?: ReactNode;
  /** Puts `leading` above the name, over the lower edge of the cover (profiles). */
  overlap?: boolean;
  tags?: ReactNode;
  children?: ReactNode;
}

export function Hero({ title, eyebrow, subtitle, onSubtitlePress, cover, coverAspect = 16 / 9, leading, overlap, tags, children }: HeroProps) {
  const colors = useColors();
  const sub = subtitle ? <Text style={[styles.subtitle, { color: onSubtitlePress ? colors.accentInk : colors.ink2 }]}>{subtitle}</Text> : null;
  const words = (
    <View style={overlap ? styles.stackedWords : styles.words}>
      {eyebrow ? <Text style={[styles.eyebrow, { color: colors.accentInk }]}>{eyebrow}</Text> : null}
      <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]} maxFontSizeMultiplier={headingMaxScale(22)}>
        {title}
      </Text>
      {sub && onSubtitlePress ? (
        <Pressable accessibilityRole="link" onPress={onSubtitlePress} style={styles.tap}>
          {sub}
        </Pressable>
      ) : (
        sub
      )}
    </View>
  );
  return (
    <View style={[styles.hero, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {typeof cover === 'string' ? (
        cover ? (
          <View style={{ aspectRatio: coverAspect, backgroundColor: colors.surfaceSunken }}>
            <CachedImage uri={cover} fill decorative />
          </View>
        ) : null
      ) : (
        cover
      )}
      <View style={styles.body}>
        {overlap ? (
          <>
            {leading ? <View style={cover ? styles.over : null}>{leading}</View> : null}
            {words}
          </>
        ) : (
          <View style={styles.row}>
            {leading}
            {words}
          </View>
        )}
        {tags}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderBottomWidth: StyleSheet.hairlineWidth },
  body: { padding: layout.cardPad, gap: layout.innerGap },
  row: { flexDirection: 'row', alignItems: 'center', gap: layout.innerGap },
  over: { marginTop: -56, alignSelf: 'flex-start' },
  words: { flex: 1, minWidth: 0, gap: 2 },
  stackedWords: { gap: 2 },
  eyebrow: text.eyebrow,
  title: text.heroTitle,
  subtitle: text.body,
  tap: { minHeight: layout.tap, justifyContent: 'center', alignSelf: 'flex-start' },
});
