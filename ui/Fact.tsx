/** The facts of a detail page (when, where, who, how much), one row each, and the round icon of a row that leads somewhere. */

import { useColors } from '../theme/ThemeProvider';
import { layout, text as roles } from '../theme/tokens';
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DirectionalIcon } from './DirectionalIcon';

type Tone = 'accent' | 'danger' | 'warning' | 'success';

/** An icon on its round tint: the `leading` of a settings or navigation row, or (64) the top of a status page, where it sits on the page itself. `directional` mirrors it in RTL. */
export function IconDisc({ icon: Icon, tone = 'accent', size = 40, directional }: { icon: LucideIcon; tone?: Tone; size?: 40 | 64; directional?: boolean }) {
  const colors = useColors();
  const icon = <Icon size={size / 2} color={tone === 'accent' ? colors.accentInk : colors[tone]} />;
  return (
    <View style={[styles.disc, { width: size, height: size, borderRadius: size / 2 }, size === 64 ? { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth } : { backgroundColor: colors.surfaceSunken }]}>
      {directional ? <DirectionalIcon>{icon}</DirectionalIcon> : icon}
    </View>
  );
}

export interface FactProps {
  icon: LucideIcon;
  text: string;
  /** A quieter second line. */
  note?: string;
  tone?: Tone;
  /** When the fact leads somewhere (a map, a profile). */
  onPress?: () => void;
  /** A small control of its own under the words, for example Add to calendar. */
  action?: ReactNode;
  accessibilityLabel?: string;
}

export function Fact({ icon: Icon, text, note, tone, onPress, action, accessibilityLabel }: FactProps) {
  const colors = useColors();
  const tint = tone && tone !== 'accent' ? colors[tone] : onPress || tone ? colors.accentInk : undefined;
  const label = accessibilityLabel ?? (note ? `${text}, ${note}` : text);
  const body = (
    <View style={styles.fact}>
      <View style={styles.icon}>
        <Icon size={20} color={tint ?? colors.ink2} />
      </View>
      <View style={styles.words}>
        <Text style={[styles.text, { color: tint ?? colors.ink }]}>{text}</Text>
        {note ? <Text style={[styles.note, { color: colors.ink3 }]}>{note}</Text> : null}
      </View>
    </View>
  );
  const main = onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.tap, note || action ? null : styles.level]}>
      {body}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={label}>
      {body}
    </View>
  );
  if (!action) return main;
  return (
    <View style={styles.withAction}>
      {main}
      <View style={styles.action}>{action}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { alignItems: 'center', justifyContent: 'center' },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: layout.innerGap },
  icon: { width: 24, minHeight: 24, alignItems: 'center', justifyContent: 'center' },
  tap: { minHeight: layout.tap, justifyContent: 'center' },
  // One line in a 44pt box: the extra height is not a gap, so a list of facts stays even.
  level: { marginVertical: -(layout.tap - 24) / 2 },
  // Never beside the words: iOS squeezes them instead of wrapping the row, at large text down to nothing.
  withAction: { gap: layout.titleGap },
  action: { flexDirection: 'row', paddingStart: 24 + layout.innerGap },
  words: { flex: 1, gap: 2 },
  text: roles.fact,
  note: roles.meta,
});
