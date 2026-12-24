/**
 * Button — the one button. Reads accentMeetsAA through resolveButtonTreatment (F2).
 *
 * The component is intentionally dumb: all the "which colours" logic is the tested pure
 * function, and this only turns that into pixels + a 48pt touch target + a busy state. A
 * module never styles its own button; it picks a variant.
 */

import { drawIcon } from './drawIcon';
import { resolveButtonTreatment, type ButtonVariant } from './buttonStyle';
import { useColors } from '../theme/ThemeProvider';
import { radius, space, type } from '../theme/tokens';
import { isLargeText, PILL_LABEL_MAX_SCALE } from './largeText';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

export interface ButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  label: string;
  variant?: ButtonVariant;
  busy?: boolean;
  /** Full-width block button. */
  block?: boolean;
  /**
   * `md` (default) — the 48pt primary CTA. `sm` — a compact pill for inline list actions
   * (Follow, Join, Approve) where a full-height button reads as heavy. `sm` keeps a 44pt
   * effective touch target via hitSlop.
   */
  size?: 'md' | 'sm';
  /**
   * A leading icon (1.8.1). Called with the label colour and a size that matches the label,
   * so an icon is never drawn in a colour that fails on the button.
   * An icon component works as it is: `icon={UserPlus}`.
   */
  icon?: (props: { color: string; size: number }) => ReactNode;
  /** Outer layout (margins, flex, alignment). Colours and shape stay with the variant. */
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  variant = 'primary',
  busy = false,
  block = false,
  size = 'md',
  icon,
  style,
  disabled,
  ...pressable
}: ButtonProps) {
  const colors = useColors();
  // Disabled fades in solid colours (never layer opacity: that put dark text on dark-mode fills).
  const treatment = resolveButtonTreatment(variant, colors, !!disabled);
  const inert = disabled || busy;
  const small = size === 'sm';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label} // While busy the label is not drawn.
      accessibilityState={{ disabled: !!inert, busy }}
      disabled={inert}
      // Static style + a children function: on RN 0.88 layout returned from a
      // Pressable style function is not applied, so nothing goes through one.
      style={[small && styles.smallTarget, block && styles.block, style]}
      {...pressable}
    >
      {({ pressed }) => (
      <View
        style={[
          styles.base,
          small ? styles.small : styles.medium,
          {
            backgroundColor: treatment.backgroundColor,
            borderColor: treatment.borderColor,
            borderWidth: treatment.borderWidth,
          },
          pressed && styles.pressed,
        ]}
      >
        {/* Busy keeps the label's room, so the button never shrinks under the finger. */}
        <View style={[styles.base, styles.content, busy && styles.unseen]}>
          {icon ? drawIcon(icon, { color: treatment.color, size: small ? 16 : 18 }) : null}
          <Text style={[small ? styles.labelSmall : styles.label, { color: treatment.color }]} {...(isLargeText() && label.trim().includes(' ') ? null : ONE_LINE)} maxFontSizeMultiplier={PILL_LABEL_MAX_SCALE}>
            {label}
          </Text>
        </View>
        {busy ? <ActivityIndicator style={styles.spinner} color={treatment.color} size={small ? 'small' : undefined} /> : null}
      </View>
      )}
    </Pressable>
  );
}

/** At large text a label of several words wraps between them; a single word shrinks to fit, never splits. */
const ONE_LINE = { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.7 } as const;

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: space.sm },
  content: { flexShrink: 1 },
  medium: {
    minHeight: 48, // HIG 44 / Android 48 -> take the stricter (UX.md §11).
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: radius.md,
  },
  small: {
    minHeight: 34,
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 17, // pill
  },
  unseen: { opacity: 0 },
  spinner: { position: 'absolute' },
  smallTarget: { minHeight: 44, justifyContent: 'center' }, // Real layout: the web build ignores hitSlop.
  block: { alignSelf: 'stretch' },
  pressed: { opacity: 0.85 },
  // Shrinks beside an icon, so a wrapped label keeps the button's side padding.
  label: { flexShrink: 1, fontSize: type.callout.fontSize, fontWeight: '600', textAlign: 'center' },
  labelSmall: { flexShrink: 1, fontSize: type.subhead.fontSize, fontWeight: '600', textAlign: 'center' },
});
