/** How far along: a course, a quiz, a profile. `value` is 0 to 1; the label says it in words. */

import { useColors } from '../theme/ThemeProvider';
import { text } from '../theme/tokens';
import { StyleSheet, Text, View } from 'react-native';

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const colors = useColors();
  const pct = Math.round(Math.min(1, Math.max(0, value || 0)) * 100);
  return (
    <View style={styles.wrap} accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: pct }}>
      <View style={[styles.track, { backgroundColor: colors.surfaceSunken }]}>
        <View style={[styles.fill, { backgroundColor: colors.accent, width: `${pct}%` }]} />
      </View>
      {label ? <Text style={[styles.label, { color: colors.ink2 }]}>{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  track: { height: 6, borderRadius: 999, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 999 },
  label: text.metaStrong,
});
