/**
 * PromptSheet — a bottom sheet that asks for one line of text (new album name, rename,
 * a short note). Alert.prompt is iOS-only; this works on both platforms and web.
 *
 * `onSubmit` resolves to close the sheet, or throws to keep it open with the error shown
 * INSIDE the sheet (a toast would draw under this Modal). The typed text is kept for a retry.
 */
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SheetHandle } from './ActionSheet';
import { Button } from './Button';
import { thrownMessage } from './describeApiError';
import { headingMaxScale } from './largeText';
import { useColors } from '../theme/ThemeProvider';
import { useUiStrings } from './uiStrings';
import { webColumn } from './WebFrame';

export interface PromptSheetProps {
  visible: boolean;
  title: string;
  placeholder: string;
  confirmLabel: string;
  /** Defaults to the kit's Cancel string. */
  cancelLabel?: string;
  initial?: string;
  maxLength?: number;
  onClose: () => void;
  onSubmit: (value: string) => Promise<void>;
  /** Shown when onSubmit throws and neither the site nor the app said why. */
  fallbackError?: string;
}

export function PromptSheet({
  visible,
  title,
  placeholder,
  confirmLabel,
  cancelLabel,
  initial = '',
  maxLength = 100,
  onClose,
  onSubmit,
  fallbackError = "Couldn't save. Try again.",
}: PromptSheetProps) {
  const colors = useColors();
  const strings = useUiStrings();
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setValue(initial);
      setError(null);
    }
  }, [visible, initial]);

  async function submit() {
    const v = value.trim();
    if (!v || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(v);
      onClose();
    } catch (e) {
      setError(thrownMessage(e) ?? fallbackError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} importantForAccessibility="no" />
        {/* padding on both platforms: SDK 58 Android draws edge to edge, so the window no longer resizes for the keyboard. */}
        <KeyboardAvoidingView behavior="padding" style={webColumn}>
          <View
            accessibilityViewIsModal
            style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.line, paddingBottom: insets.bottom + 16 }]}
          >
            <SheetHandle />
            <Text accessibilityRole="header" maxFontSizeMultiplier={headingMaxScale(17)} style={[styles.title, { color: colors.ink }]}>
              {title}
            </Text>
            <TextInput
              value={value}
              onChangeText={setValue}
              placeholder={placeholder}
              placeholderTextColor={colors.ink3}
              autoFocus
              maxLength={maxLength}
              returnKeyType="done"
              onSubmitEditing={submit}
              accessibilityLabel={placeholder}
              style={[styles.input, { backgroundColor: colors.surfaceSunken, color: colors.ink }]}
            />
            {error ? (
              <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.danger }]}>
                {error}
              </Text>
            ) : null}
            {/* A visible way out: the backdrop tap is hidden from screen readers and not obvious to anyone. */}
            <View style={styles.actions}>
              <Button label={cancelLabel ?? strings.cancel} variant="secondary" onPress={onClose} disabled={busy} style={styles.action} />
              <Button label={confirmLabel} onPress={submit} busy={busy} disabled={!value.trim()} style={styles.action} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopStartRadius: 20, borderTopEndRadius: 20, borderTopWidth: 1, padding: 20, paddingTop: 8, gap: 12 },
  title: { fontSize: 17, fontWeight: '700' },
  input: { borderRadius: 10, paddingHorizontal: 12, minHeight: 44, fontSize: 16 },
  error: { fontSize: 14 },
  actions: { flexDirection: 'row', gap: 12 },
  action: { flex: 1 },
});
