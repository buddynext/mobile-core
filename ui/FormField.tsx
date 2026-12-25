/**
 * FormField — one labeled text input, themed and error-aware.
 *
 * Core-owned so every form (profile editor, space create, compose settings) shares the
 * same label / input / error grammar. Handles the common single-line and multiline cases;
 * `keyboard` + `autoCapitalize` are passed through for url/email/number variants. An error
 * string turns the border danger and shows the message below — this is how a 422 field error
 * from the server maps to inline UI.
 */

import { useColors } from '../theme/ThemeProvider';
import { useState, type ComponentRef, type Ref } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';

import { useUiStrings } from './uiStrings';
import type { KeyboardTypeOptions, TextInputProps } from 'react-native';

export interface FormFieldProps extends Pick<TextInputProps, 'testID' | 'onBlur' | 'onSubmitEditing' | 'returnKeyType' | 'autoFocus'> {
  label: string;
  value: string;
  onChangeText: (next: string) => void;
  placeholder?: string;
  /** Hint shown under the label (field description). */
  hint?: string;
  /** Server/validation error — reddens the border and shows below. */
  error?: string;
  required?: boolean;
  multiline?: boolean;
  keyboard?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  /** What the phone may fill in, e.g. 'current-password', 'new-password', 'email'. */
  autoComplete?: TextInputProps['autoComplete'];
  /** Character budget shown as a counter, and enforced on input. */
  maxLength?: number;
  editable?: boolean;
  /** Password-style masked entry (implies no autocapitalize/autocorrect), with a Show/Hide toggle. */
  secure?: boolean;
  /** The input itself, e.g. to focus the first field with an error. */
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
}

export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  hint,
  error,
  required = false,
  multiline = false,
  keyboard,
  autoCapitalize = 'sentences',
  autoComplete,
  maxLength,
  editable = true,
  secure = false,
  inputRef,
  onBlur,
  ...input
}: FormFieldProps) {
  const colors = useColors();
  const strings = useUiStrings();
  const { fontScale } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const borderColor = error ? colors.danger : focused ? colors.accentBorder : colors.line;

  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.ink2 }]}>
          {label}
          {required ? <Text style={{ color: colors.danger }}> *</Text> : null}
        </Text>
        {maxLength ? (
          <Text style={[styles.counter, { color: value.length > maxLength ? colors.danger : colors.ink3 }]}>
            {value.length}/{maxLength}
          </Text>
        ) : null}
      </View>
      {hint ? <Text style={[styles.hint, { color: colors.ink3 }]}>{hint}</Text> : null}
      <View style={styles.inputRow}>
      <TextInput
        {...input}
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        placeholder={placeholder}
        accessibilityLabel={label}
        accessibilityHint={[hint, error].filter(Boolean).join('. ') || undefined}
        placeholderTextColor={colors.ink3}
        multiline={multiline}
        secureTextEntry={secure && !revealed}
        keyboardType={keyboard}
        autoCapitalize={autoCapitalize}
        autoComplete={autoComplete}
        autoCorrect={!secure && autoCapitalize !== 'none'}
        maxLength={maxLength}
        editable={editable}
        style={[
          styles.input,
          multiline && [styles.inputMultiline, { height: 104 * Math.min(fontScale, 1.5) }],
          secure && styles.inputWithToggle,
          {
            color: editable ? colors.ink : colors.ink3,
            backgroundColor: colors.surface,
            borderColor,
          },
        ]}
      />
      {secure ? (
        <Pressable
          onPress={() => setRevealed((r) => !r)}
          accessibilityRole="button"
          accessibilityLabel={`${revealed ? strings.hidePassword : strings.showPassword} ${label}`}
          style={styles.toggle}
        >
          <Text style={[styles.toggleText, { color: colors.accentInk }]}>{revealed ? strings.hidePassword : strings.showPassword}</Text>
        </Pressable>
      ) : null}
      </View>
      {error ? <Text style={[styles.error, { color: colors.danger }]} accessibilityLiveRegion="polite">{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6, marginBottom: 16 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  // A long label or large text wraps the label; the counter keeps its whole width.
  label: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  counter: { fontSize: 12, flexShrink: 0, marginStart: 8 },
  hint: { fontSize: 12, marginTop: -2 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    minHeight: 48,
  },
  inputRow: { justifyContent: 'center' },
  inputWithToggle: { paddingEnd: 72 },
  toggle: { position: 'absolute', end: 4, minHeight: 44, minWidth: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  toggleText: { fontSize: 14, fontWeight: '600' },
  // Its height is set above: two full lines at the largest text, and no taller than a sheet has room for over the
  // keyboard. Not minHeight, because a field that grows puts the line being typed below the sheet, and iOS follows the
  // cursor only inside the field.
  inputMultiline: { paddingTop: 12, textAlignVertical: 'top' },
  error: { fontSize: 12, marginTop: -2 },
});
