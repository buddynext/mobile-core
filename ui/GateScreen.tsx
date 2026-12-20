/**
 * GateScreen — what the app shows when the product gate does not open. Calm, one message,
 * and a Retry button only when retrying can help (offline). The words come from
 * `gateCopyFor` and `UiStrings`, so they translate with the rest of the kit.
 */

import { StyleSheet, Text, View } from 'react-native';

import { gateCopyFor } from '../gate/gateCopy';
import type { ProductGateStatus } from '../gate/productGate';
import { useColors } from '../theme/ThemeProvider';
import { Button } from './Button';
import { headingMaxScale } from './largeText';
import { useUiStrings } from './uiStrings';

export interface GateScreenProps {
  status: Extract<ProductGateStatus, { ok: false }>;
  /** The product name from the brand profile, e.g. "BuddyNext". */
  productName: string;
  onRetry?: () => void;
  /** When the app is off, offer the website (the member can still use the community there). */
  onOpenWebsite?: () => void;
}

export function GateScreen({ status, productName, onRetry, onOpenWebsite }: GateScreenProps) {
  const colors = useColors();
  const strings = useUiStrings();
  const copy = gateCopyFor(status, productName, strings);
  return (
    <View style={[styles.center, { backgroundColor: colors.bg }]} accessibilityLiveRegion="polite">
      <Text style={[styles.title, { color: colors.ink }]} accessibilityRole="header" maxFontSizeMultiplier={headingMaxScale(20)}>
        {copy.title}
      </Text>
      <Text style={[styles.body, { color: colors.ink3 }]}>{copy.message}</Text>
      {copy.retry && onRetry ? (
        <View style={styles.action}>
          <Button label={strings.retry} variant="primary" onPress={onRetry} />
        </View>
      ) : null}
      {status.reason === 'app-disabled' && onOpenWebsite ? (
        <View style={styles.action}>
          <Button label={strings.openOnWebsite} variant="secondary" onPress={onOpenWebsite} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
  title: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 320 },
  action: { marginTop: 16, alignSelf: 'stretch', maxWidth: 320, width: '100%' },
});
