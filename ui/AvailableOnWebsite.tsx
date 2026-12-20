/**
 * AvailableOnWebsite — the plain-text row for a feature the app does not do (a price, a
 * checkout, an owner tool). Deliberately NOT pressable: a row that looks tappable and does
 * nothing is a dead end, and a row that opens a payment page breaks store rules. Use
 * `WebsiteRow` when the page may be opened.
 */

import { StyleSheet, Text, View } from 'react-native';

import { useColors } from '../theme/ThemeProvider';
import { AVAILABLE_ON_WEBSITE_TEST_ID, availableOnWebsiteInset, type AvailableOnWebsiteVariant } from './availableOnWebsiteStyle';
import { useUiStrings } from './uiStrings';

export interface AvailableOnWebsiteProps {
  /** What is on the website, e.g. "Membership plans". The kit's own words follow it. */
  title?: string;
  /** 'row' (default) is a list row with the 16px inset; 'inline' sits inside a content block. */
  variant?: AvailableOnWebsiteVariant;
  /** e2e id on the outer element (default 'available-on-website'). */
  testID?: string;
}

export function AvailableOnWebsite({ title, variant = 'row', testID = AVAILABLE_ON_WEBSITE_TEST_ID }: AvailableOnWebsiteProps) {
  const colors = useColors();
  const strings = useUiStrings();
  const label = title ? `${title}, ${strings.availableOnWebsite}` : strings.availableOnWebsite;
  return (
    <View style={[styles.row, availableOnWebsiteInset(variant)]} testID={testID} accessible accessibilityRole="text" accessibilityLabel={label}>
      {title ? <Text style={[styles.title, { color: colors.ink }]}>{title}</Text> : null}
      <Text style={[styles.note, { color: colors.ink3 }]}>{strings.availableOnWebsite}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 2 },
  title: { fontSize: 16, fontWeight: '600' },
  note: { fontSize: 14 },
});
