/**
 * One course, event, job, listing or saved thing in a list. Picture (or date tile, or logo), title, up to two
 * quiet lines, then a status and an end note such as a price. The whole card is one tap; `action` (a bookmark,
 * a menu) is its own target beside it, never inside it.
 */

import { useColors } from '../theme/ThemeProvider';
import { layout, radius, text } from '../theme/tokens';
import type { LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CachedImage } from './CachedImage';
import { headingMaxScale, isLargeText, ROW_HOST_MAX_SCALE, ROW_TITLE_MAX_SCALE } from './largeText';

/** A square picture. Without one, a small tinted tile with the kind's icon, never a large empty box. */
export function Thumb({ uri: given, icon: Icon, size = 88, round, logo }: { uri?: string | null; icon: LucideIcon; size?: 40 | 48 | 56 | 88; round?: boolean; /** Fit the whole picture on a white tile instead of cropping it. */ logo?: boolean }) {
  const colors = useColors();
  // A picture that will not load shows the icon tile, not an empty square.
  const [failed, setFailed] = useState<string>();
  const uri = given === failed ? null : given;
  const onError = () => setFailed(given ?? undefined);
  const corner = round ? size / 2 : size >= 88 ? radius.md : radius.sm;
  if (uri && logo) {
    return (
      <View style={[styles.tile, styles.logo, { width: size, height: size, borderRadius: corner, borderColor: colors.line, backgroundColor: colors.logoTile }]}>
        <CachedImage uri={uri} width={size - 8} height={size - 8} contentFit="contain" decorative recyclingKey={uri} onError={onError} />
      </View>
    );
  }
  if (uri) return <CachedImage uri={uri} width={size} height={size} borderRadius={corner} decorative recyclingKey={uri} onError={onError} />;
  const box = Math.min(size, 56);
  return (
    <View style={[styles.tile, { width: box, height: box, borderRadius: round ? box / 2 : corner, backgroundColor: colors.surfaceSunken }]}>
      <Icon size={box / 2.4} color={colors.accentInk} />
    </View>
  );
}

export interface ObjectCardProps {
  title: string;
  leading?: ReactNode;
  eyebrow?: string;
  /** At most two quiet lines. */
  meta?: { icon?: LucideIcon; text: string; /** The icon is a rating star: gold and filled, as in StarRating. */ rating?: boolean }[];
  status?: { text: string; tone?: 'accent' | 'success' | 'warning' | 'danger' | 'muted' };
  /** A price or an age, at the end of the last line. */
  end?: { text: string; tone?: 'success' | 'muted' };
  /** Its own control in the top corner (44pt). */
  action?: ReactNode;
  /** Under the text: tags, a progress bar. Buttons only on a card without `onPress`: VoiceOver reads a tappable card as one item. */
  footer?: ReactNode;
  /** Left out when there is nothing to open (a removed job). */
  onPress?: () => void;
  accessibilityLabel?: string;
}

export function ObjectCard({ title, leading, eyebrow, meta = [], status, end, action, footer, onPress, accessibilityLabel }: ObjectCardProps) {
  const colors = useColors();
  const lines = meta.filter((m) => m.text).slice(0, 2);
  const name = accessibilityLabel ?? [title, ...lines.map((m) => m.text), status?.text, end?.text].filter(Boolean).join(', ');
  const body = (pressed: boolean) => (
    <View style={[styles.row, pressed && { backgroundColor: colors.surfaceSunken }]}>
      {leading}
      <View style={[styles.words, !eyebrow && !meta.length && !status && !footer ? styles.alone : null]}>
        {/* Only the words are one item, so buttons in the footer stay reachable. */}
        <View accessible={!onPress} accessibilityLabel={onPress ? undefined : name} style={styles.text}>
          {eyebrow ? <Text style={[styles.eyebrow, { color: colors.accentInk }]} numberOfLines={1} maxFontSizeMultiplier={headingMaxScale(12, 24)}>{eyebrow}</Text> : null}
          <Text style={[styles.title, action ? styles.besideAction : null, { color: colors.ink }]} numberOfLines={isLargeText() ? 4 : 2} maxFontSizeMultiplier={ROW_TITLE_MAX_SCALE}>
            {title}
          </Text>
          {lines.map((line, i) => (
            <View key={i} style={styles.line}>
              {line.icon ? <line.icon size={14} color={line.rating ? colors.star : colors.ink3} fill={line.rating ? colors.starFill : 'none'} /> : null}
              <Text style={[styles.meta, { color: colors.ink2 }]} numberOfLines={isLargeText() ? 3 : 1} maxFontSizeMultiplier={ROW_HOST_MAX_SCALE}>
                {line.text}
              </Text>
            </View>
          ))}
          {status || end ? (
            <View style={styles.last}>
              {status ? <Text style={status.tone === 'muted' ? [styles.meta, { color: colors.ink2 }] : [styles.strong, { color: status.tone && status.tone !== 'accent' ? colors[status.tone] : colors.accentInk }]}>{status.text}</Text> : null}
              {end ? <Text style={[end.tone === 'muted' ? styles.meta : styles.strong, styles.end, { color: end.tone === 'success' ? colors.success : end.tone === 'muted' ? colors.ink3 : colors.ink }]}>{end.text}</Text> : null}
            </View>
          ) : null}
        </View>
        {footer}
      </View>
    </View>
  );
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {onPress ? (
        <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress}>
          {({ pressed }) => body(pressed)}
        </Pressable>
      ) : (
        body(false)
      )}
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

/** The `contentContainerStyle` of a list of cards. */
export const cardPage = { paddingHorizontal: layout.gutter, paddingTop: layout.innerGap, paddingBottom: layout.pageBottom, gap: layout.cardGap } as const;

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
  // Logos are drawn for white paper, so the tile stays white in dark mode too.
  logo: { borderWidth: StyleSheet.hairlineWidth },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: layout.innerGap, padding: 12 },
  words: { flex: 1, minWidth: 0, gap: 4 },
  text: { gap: 4 },
  // Only a title: level with the middle of the picture.
  alone: { justifyContent: 'center' },
  eyebrow: text.eyebrow,
  title: text.cardTitle,
  besideAction: { paddingEnd: 36 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meta: { ...text.meta, flexShrink: 1 },
  strong: text.metaStrong,
  last: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  end: { marginStart: 'auto' },
  action: { position: 'absolute', top: 0, insetInlineEnd: 0, minWidth: layout.tap, minHeight: layout.tap, alignItems: 'center', justifyContent: 'center' },
});
