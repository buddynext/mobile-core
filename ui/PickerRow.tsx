/** The closed state of ChoiceField and DateField: label, a 48pt box with the current value, hint and error. */
import { useColors } from '../theme/ThemeProvider';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useUiStrings } from './uiStrings';

/** Label, hint and error around a control, the same as FormField draws them. */
export function FieldFrame({ label, hint, error, required, children }: { label: string; hint?: string; error?: string; required?: boolean; children: ReactNode }) {
  const colors = useColors();
  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: colors.ink2 }]}>
        {label}
        {required ? <Text style={{ color: colors.danger }}> *</Text> : null}
      </Text>
      {hint ? <Text style={[styles.hint, { color: colors.ink3 }]}>{hint}</Text> : null}
      {children}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function PickerRow({ label, shown, placeholder, error, hint, icon, onPress }: { label: string; shown: string; placeholder: string; error?: string; hint?: string; icon: ReactNode; onPress: () => void }) {
  const colors = useColors();
  const strings = useUiStrings();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${shown || strings.notSet}`}
      accessibilityHint={[hint, error].filter(Boolean).join('. ') || undefined}
      onPress={onPress}
    >
      {({ pressed }) => (
        <View style={[styles.box, { borderColor: error ? colors.danger : colors.line, backgroundColor: pressed ? colors.surfaceSunken : colors.surface }]}>
          <Text style={[styles.value, { color: shown ? colors.ink : colors.ink3 }]} numberOfLines={2}>
            {shown || placeholder}
          </Text>
          {icon}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6, marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '600' },
  hint: { fontSize: 12, marginTop: -2 },
  box: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  value: { flex: 1, fontSize: 16 },
});
