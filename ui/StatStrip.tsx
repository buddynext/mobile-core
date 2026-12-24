/** Two to four numbers side by side: followers, lessons, points. Each can open its list. */

import { useColors } from '../theme/ThemeProvider';
import { layout, text } from '../theme/tokens';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { headingMaxScale, RAIL_LABEL_MAX_SCALE } from './largeText';

export interface Stat {
  value: string | number;
  label: string;
  onPress?: () => void;
}

export function StatStrip({ items }: { items: Stat[] }) {
  const colors = useColors();
  return (
    <View style={styles.strip}>
      {items.map((item, i) => {
        const body = (
          <>
            <Text style={[styles.value, { color: colors.ink }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={headingMaxScale(20, 28)}>
              {item.value}
            </Text>
            <Text style={[styles.label, { color: colors.ink3 }]} numberOfLines={2} maxFontSizeMultiplier={RAIL_LABEL_MAX_SCALE}>
              {item.label}
            </Text>
          </>
        );
        const cell = [styles.cell, i > 0 && { borderStartWidth: StyleSheet.hairlineWidth, borderColor: colors.line }];
        const name = `${item.value} ${item.label}`;
        return item.onPress ? (
          <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={name} onPress={item.onPress} style={cell}>
            {body}
          </Pressable>
        ) : (
          <View key={item.label} accessible accessibilityLabel={name} style={cell}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row' },
  cell: { flex: 1, minWidth: 0, minHeight: layout.tap, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  value: text.stat,
  label: { ...text.caption, textAlign: 'center' },
});
