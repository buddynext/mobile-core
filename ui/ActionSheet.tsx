/**
 * ActionSheet — the one bottom sheet of choices: an overflow menu (a member kebab, a post's
 * "...") or a picker (sort order, audience, notify level). A grab handle on top, a list of
 * actions (a destructive one tinted danger), and Cancel.
 *
 * Pickers mark the current choice with `selected` (a check, never "(current)" in the label)
 * and put the explanation in `description`, on its own line (never "Label — description").
 * Any icon, description or selection lays every row out start-aligned so the list reads as
 * one column; a plain menu stays centred. `loading` holds the sheet at its final height with
 * placeholder rows while the options are fetched, so it never jumps.
 *
 * Prop-driven (visible + actions + onClose) rather than imperative, because a kebab already
 * owns its open state locally. Tapping an action closes the sheet, then runs it.
 */

import { Check } from 'lucide-react-native';
import { headingMaxScale } from './largeText';
import { SkeletonBlock } from './skeletons';
import { useUiStrings } from './uiStrings';
import { useColors, useTheme } from '../theme/ThemeProvider';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { webColumn } from './WebFrame';

export interface SheetAction {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
  /** Optional leading icon (any element, e.g. a lucide icon). */
  icon?: ReactNode;
  /** A second line under the label, e.g. what a notify level means. */
  description?: string;
  /** Picker sheets: true on the current choice (draws a check), false on the others. */
  selected?: boolean;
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
  /** Options are still loading: placeholder rows hold the sheet's height. */
  loading?: boolean;
  /** How many placeholder rows `loading` draws (match the usual option count). Default 3. */
  loadingRows?: number;
}

/** The sheet's grab handle. Decorative: the sheet closes with Cancel or the backdrop. */
export function SheetHandle() {
  const colors = useColors();
  return <View style={[styles.handle, { backgroundColor: colors.lineStrong }]} accessible={false} importantForAccessibility="no" />;
}

export function ActionSheet({ visible, onClose, title, message, header, actions, cancelLabel, loading = false, loadingRows = 3 }: ActionSheetProps) {
  const colors = useColors();
  // Reduce Motion swaps the slide for a fade (HIG), as the other kit sheets do.
  const { motionEnabled } = useTheme();
  const insets = useSafeAreaInsets();
  const strings = useUiStrings();
  const listed = actions.some((a) => a.icon || a.description || a.selected !== undefined);

  const run = (action: SheetAction) => {
    if (action.disabled) return;
    onClose();
    // Defer so the sheet's dismiss animation isn't interrupted by a navigation the action triggers.
    setTimeout(action.onPress, 0);
  };

  return (
    <Modal visible={visible} transparent animationType={motionEnabled ? 'slide' : 'fade'} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        {/* Dismiss layer behind the sheet, hidden from screen readers; see ConfirmSheet. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} importantForAccessibility="no" />
        <View
          style={[styles.sheet, webColumn, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 8 }]}
          accessibilityViewIsModal
        >
          <SheetHandle />
          {title ? <Text accessibilityRole="header" maxFontSizeMultiplier={headingMaxScale(15)} style={[styles.title, { color: colors.ink }]}>{title}</Text> : null}
          {message ? <Text style={[styles.message, { color: colors.ink3 }]}>{message}</Text> : null}
          {header}
          {/* A long list (twenty categories) scrolls; Cancel stays in view. */}
          <ScrollView style={styles.actions} bounces={false}>
            {loading
              ? Array.from({ length: Math.max(1, loadingRows) }).map((_, i) => (
                  <View key={`loading-${i}`} style={[styles.action, styles.listed, { borderTopColor: colors.line }, i === 0 && !title && !message && styles.firstAction]}>
                    <SkeletonBlock width="60%" height={16} />
                  </View>
                ))
              : actions.map((action, i) => (
              <Pressable
                key={`${action.label}-${i}`}
                accessibilityRole="button"
                accessibilityLabel={action.description ? `${action.label}, ${action.description}` : action.label}
                accessibilityState={{ disabled: !!action.disabled, selected: action.selected }}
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
                    listed ? styles.listed : null,
                    action.disabled && { opacity: 0.4 },
                    pressed && { backgroundColor: colors.surfaceSunken },
                  ]}
                >
                  {action.icon}
                  <View style={listed ? styles.labels : null}>
                    <Text style={[styles.actionText, !listed && styles.centred, { color: action.destructive ? colors.danger : colors.ink }]}>
                      {action.label}
                    </Text>
                    {action.description ? <Text style={[styles.description, { color: colors.ink3 }]}>{action.description}</Text> : null}
                  </View>
                  {action.selected ? <Check size={20} color={colors.accentInk} strokeWidth={2.5} /> : null}
                </View>
                )}
              </Pressable>
            ))}
          </ScrollView>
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
  sheet: { maxHeight: '90%', borderTopStartRadius: 20, borderTopEndRadius: 20, paddingHorizontal: 8, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, marginBottom: 8 },
  title: { fontSize: 15, fontWeight: '700', textAlign: 'center', paddingHorizontal: 16, paddingTop: 4 },
  message: { fontSize: 13, textAlign: 'center', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4 },
  actions: { marginTop: 8, flexGrow: 0, flexShrink: 1 },
  action: { minHeight: 52, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  firstAction: { borderTopWidth: 0 },
  listed: { flexDirection: 'row', justifyContent: 'flex-start', gap: 12 },
  labels: { flex: 1, minWidth: 0 },
  actionText: { fontSize: 17, fontWeight: '500' },
  centred: { textAlign: 'center' },
  description: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  cancel: { minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 8, marginHorizontal: 8 },
  cancelText: { fontSize: 17, fontWeight: '700' },
});
