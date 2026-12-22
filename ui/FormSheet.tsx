/**
 * FormSheet — the bottom sheet for a form (apply, register, write a review, filters): a title,
 * a body that scrolls, and a footer that stays in view above the keyboard.
 *
 * The caller owns the values, so what the member typed survives an error or a close. Show an error
 * in `error`, not in a toast: a toast draws under this Modal. For one line of text use PromptSheet.
 */

import { X } from 'lucide-react-native';
import type { ComponentRef, ReactNode, Ref } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors, useTheme } from '../theme/ThemeProvider';
import { SheetHandle } from './ActionSheet';
import { headingMaxScale } from './largeText';
import { useUiStrings } from './uiStrings';

export interface FormSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** One line under the title. */
  subtitle?: string;
  children: ReactNode;
  /** Pinned under the body: usually one block Button. */
  footer?: ReactNode;
  /** Shown above the footer, where it is seen without scrolling. */
  error?: string | null;
  /** Sending: the sheet cannot be closed until it ends. */
  busy?: boolean;
  /** The scrolling body, to bring a field with an error into view. */
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
}

export function FormSheet({ visible, onClose, title, subtitle, children, footer, error, busy = false, scrollRef }: FormSheetProps) {
  const colors = useColors();
  const { motionEnabled } = useTheme();
  const strings = useUiStrings();
  const insets = useSafeAreaInsets();
  const close = () => {
    if (!busy) onClose();
  };

  return (
    <Modal visible={visible} transparent animationType={motionEnabled ? 'slide' : 'fade'} onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} importantForAccessibility="no" />
        {/* The height limit sits here because this view's parent has a real height. One level down, 90% of
            the sheet's own content is no limit, and a long form is cut off instead of scrolling. */}
        <KeyboardAvoidingView behavior="padding" style={styles.limit}>
          <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 16 }]}>
            <SheetHandle />
            <View style={styles.header}>
              <View style={styles.titles}>
                <Text accessibilityRole="header" maxFontSizeMultiplier={headingMaxScale(17)} style={[styles.title, { color: colors.ink }]}>
                  {title}
                </Text>
                {subtitle ? <Text style={[styles.subtitle, { color: colors.ink3 }]}>{subtitle}</Text> : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={strings.close}
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={close}
                style={styles.close}
              >
                <X size={22} color={colors.ink3} />
              </Pressable>
            </View>
            {/* flexShrink: React Native does not shrink children by default, so the body would push the footer off screen. */}
            <ScrollView
              ref={scrollRef}
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
            >
              {children}
            </ScrollView>
            {error || footer ? (
              <View style={[styles.footer, { borderTopColor: colors.line }]}>
                {error ? (
                  <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.danger }]}>
                    {error}
                  </Text>
                ) : null}
                {footer}
              </View>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  limit: { maxHeight: '90%' },
  sheet: { flexShrink: 1, borderTopStartRadius: 20, borderTopEndRadius: 20, paddingTop: 8 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingStart: 20, paddingEnd: 8, paddingBottom: 8 },
  titles: { flex: 1, minWidth: 0, gap: 4, paddingVertical: 11 },
  title: { fontSize: 17, fontWeight: '700' },
  subtitle: { fontSize: 14, lineHeight: 20 },
  close: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  body: { flexShrink: 1 },
  bodyContent: { paddingHorizontal: 20, paddingBottom: 16 },
  footer: { gap: 12, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  error: { fontSize: 14, lineHeight: 20 },
});
