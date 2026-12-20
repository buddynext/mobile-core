/**
 * AvailableOnWebsite — the plain-text row for a feature the app does not do (a price, a
 * checkout, an owner tool). Deliberately NOT pressable: a row that looks tappable and does
 * nothing is a dead end, and a row that opens a payment page breaks store rules. Use
 * `WebsiteRow` when the page may be opened.
 */

import { StyleSheet, Text, View } from 'react-native';

import { useColors } from '../theme/ThemeProvider';
import { useUiStrings } from './uiStrings';

export interface AvailableOnWebsiteProps {
  /** What is on the website, e.g. "Membership plans". The kit's own words follow it. */
  title?: string;
}

export function AvailableOnWebsite({ title }: AvailableOnWebsiteProps) {
  const colors = useColors();
  const strings = useUiStrings();
  const label = title ? `${title}, ${strings.availableOnWebsite}` : strings.availableOnWebsite;
  return (
    <View style={styles.row} accessible accessibilityRole="text" accessibilityLabel={label}>
      {title ? <Text style={[styles.title, { color: colors.ink }]}>{title}</Text> : null}
      <Text style={[styles.note, { color: colors.ink3 }]}>{strings.availableOnWebsite}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 12, paddingHorizontal: 16, gap: 2 },
  title: { fontSize: 16, fontWeight: '600' },
  note: { fontSize: 14 },
});
