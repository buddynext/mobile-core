/**
 * SearchField — the one search box: a magnifier, the input, and Clear once there is text.
 *
 * Controlled, so a screen can restore or clear it. To search while typing, pass the value through
 * `useDebouncedValue`; to search on the return key, use `onSubmit`.
 */

import { Search, X } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useColors } from '../theme/ThemeProvider';
import { useUiStrings } from './uiStrings';

export interface SearchFieldProps {
  value: string;
  /** Also called with '' when the member taps Clear. */
  onChangeText: (next: string) => void;
  /** Also the screen-reader name. */
  placeholder: string;
  /** The return key. */
  onSubmit?: () => void;
  autoFocus?: boolean;
}

export function SearchField({ value, onChangeText, placeholder, onSubmit, autoFocus }: SearchFieldProps) {
  const colors = useColors();
  const strings = useUiStrings();
  const [focused, setFocused] = useState(false);
  // iOS sizes a one-line input from the unscaled font, so large text is clipped without this.
  const { fontScale } = useWindowDimensions();
  const minHeight = Math.max(44, Math.ceil(16 * fontScale * 1.3) + 20);

  return (
    <View style={[styles.row, { backgroundColor: colors.surface, borderColor: focused ? colors.accentBorder : colors.line }]}>
      <Search size={18} color={colors.ink3} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={colors.ink3}
        accessibilityLabel={placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus={autoFocus}
        returnKeyType="search"
        style={[styles.input, noOutline, { color: colors.ink, minHeight }]}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel={strings.clearSearch} onPress={() => onChangeText('')} style={styles.clear}>
          <X size={18} color={colors.ink3} />
        </Pressable>
      ) : null}
    </View>
  );
}

// The row's border shows focus; the browser would draw a second box inside it.
const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingStart: 12, borderWidth: 1, borderRadius: 12 },
  input: { flex: 1, minWidth: 0, fontSize: 16, paddingVertical: 10, paddingEnd: 12 },
  clear: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
