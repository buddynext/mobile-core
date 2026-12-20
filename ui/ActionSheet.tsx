/**
 * ActionSheet — a bottom sheet of choices. The native idiom for an overflow menu (a member
 * kebab, a post's "..."): a list of actions, a destructive one tinted danger, and Cancel.
 *
 * Prop-driven (visible + actions + onClose) rather than imperative, because a kebab already
 * owns its open state locally. Tapping an action closes the sheet, then runs it.
 */

import { headingMaxScale } from './largeText';
import { useUiStrings } from './uiStrings';
import { useColors } from '../theme/ThemeProvider';
import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface SheetAction {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
  /** Optional leading icon (any element, e.g. a lucide icon). With icons, rows align left. */
  icon?: ReactNode;
}

export interface ActionSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  message?: string;
  /** Optional content between the title/message and the actions (e.g. a summary card). */
  header?: ReactNode;
  actions: SheetAction[];
  cancelLabel?: string;
}

export function ActionSheet({ visible, onClose, title, message, header, actions, cancelLabel }: ActionSheetProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const strings = useUiStrings();

  const run = (action: SheetAction) => {
    if (action.disabled) return;
    onClose();
    // Defer so the sheet's dismiss animation isn't interrupted by a navigation the action triggers.
    setTimeout(action.onPress, 0);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        {/* Dismiss layer behind the sheet, hidden from screen readers; see ConfirmSheet. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} importantForAccessibility="no" />
        <View
          style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 8 }]}
          accessibilityViewIsModal
        >
          {title ? <Text accessibilityRole="header" maxFontSizeMultiplier={headingMaxScale(15)} style={[styles.title, { color: colors.ink }]}>{title}</Text> : null}
          {message ? <Text style={[styles.message, { color: colors.ink3 }]}>{message}</Text> : null}
          {header}
          <View style={styles.actions}>
            {actions.map((action, i) => (
              <Pressable
                key={`${action.label}-${i}`}
                accessibilityRole="button"
                disabled={action.disabled}
                onPress={() => run(action)}
              >
                {/* Children function, not a style function: RN 0.88 drops layout from the latter. */}
                {({ pressed }) => (
                <View
                  style={[
                    styles.action,
                    { borderTopColor: colors.line },
                    i === 0 && !title && !message && styles.firstAction,
                    action.icon ? styles.actionWithIcon : null,
                    action.disabled && { opacity: 0.4 },
                    pressed && { backgroundColor: colors.surfaceSunken },
                  ]}
                >
                {action.icon}
                <Text
                  style={[
                    styles.actionText,
                    { color: action.destructive ? colors.danger : colors.ink },
                  ]}
                >
                  {action.label}
                </Text>
                </View>
                )}
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
          >
            {({ pressed }) => (
              <View style={[styles.cancel, { backgroundColor: colors.surfaceSunken }, pressed && { opacity: 0.7 }]}>
                <Text style={[styles.cancelText, { color: colors.ink }]}>{cancelLabel ?? strings.cancel}</Text>
              </View>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopStartRadius: 20, borderTopEndRadius: 20, paddingHorizontal: 8, paddingTop: 8 },
  title: { fontSize: 15, fontWeight: '700', textAlign: 'center', paddingHorizontal: 16, paddingTop: 8 },
  message: { fontSize: 13, textAlign: 'center', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4 },
  actions: { marginTop: 8 },
  action: { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth },
  firstAction: { borderTopWidth: 0 },
  actionWithIcon: { flexDirection: 'row', justifyContent: 'flex-start', gap: 12, paddingHorizontal: 16 },
  actionText: { fontSize: 17, fontWeight: '500' },
  cancel: { minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 8, marginHorizontal: 8 },
  cancelText: { fontSize: 17, fontWeight: '700' },
});
