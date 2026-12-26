/**
 * GateScreen — what the app shows when the product gate does not open. Calm, one message,
 * and always a way on: Retry only when retrying can help (offline), the website when the app is
 * off there, and the app's own way out (`otherAction`). The words come from
 * `gateCopyFor` and `UiStrings`, so they translate with the rest of the kit.
 */

import { ArrowUpCircle, Lock, PlugZap, WifiOff } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { gateCopyFor } from '../gate/gateCopy';
import type { ProductGateStatus } from '../gate/productGate';
import { useColors } from '../theme/ThemeProvider';
import { Button } from './Button';
import { IconDisc } from './Fact';
import { headingMaxScale, LEAD_MAX_SCALE } from './largeText';
import { useUiStrings } from './uiStrings';

export interface GateScreenProps {
  status: Extract<ProductGateStatus, { ok: false }>;
  /** The product name from the brand profile, e.g. "BuddyNext". */
  productName: string;
  onRetry?: () => void;
  /** When the app is off, offer the website (the member can still use the community there). */
  onOpenWebsite?: () => void;
  /** The way out of a site that will not open here: another site, or sign out when the app is locked to one. */
  otherAction?: { label: string; onPress: () => void };
}

const ICONS = {
  'app-disabled': Lock,
  'app-too-old': ArrowUpCircle,
  'contract-too-new': ArrowUpCircle,
  'wrong-site': PlugZap,
  unreachable: WifiOff,
} as const;

export function GateScreen({ status, productName, onRetry, onOpenWebsite, otherAction }: GateScreenProps) {
  const colors = useColors();
  const strings = useUiStrings();
  const copy = gateCopyFor(status, productName, strings);
  return (
    <View style={[styles.center, { backgroundColor: colors.bg }]} accessibilityLiveRegion="polite">
      <IconDisc icon={ICONS[status.reason]} size={64} />
      <Text style={[styles.title, { color: colors.ink }]} accessibilityRole="header" maxFontSizeMultiplier={headingMaxScale(20)}>
        {copy.title}
      </Text>
      <Text style={[styles.body, { color: colors.ink3 }]} maxFontSizeMultiplier={LEAD_MAX_SCALE}>{copy.message}</Text>
      {copy.retry && onRetry ? (
        <View style={styles.action}>
          <Button label={strings.retry} variant="primary" onPress={onRetry} />
        </View>
      ) : null}
      {status.reason === 'app-disabled' && onOpenWebsite ? (
        <View style={styles.action}>
          <Button label={strings.openOnWebsite} variant="primary" onPress={onOpenWebsite} />
        </View>
      ) : null}
      {otherAction ? (
        <View style={styles.action}>
          <Button label={otherAction.label} variant="secondary" onPress={otherAction.onPress} />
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
