/** The page's one main action, always at the bottom of the screen. Put it after the scroll view, not inside it. */

import { useColors } from '../theme/ThemeProvider';
import { layout, text } from '../theme/tokens';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToastClearance } from './Toast';

/** `note` is one line above the buttons (a price, why it is closed). Give the main button `style={{ flex: 1 }}` when there are several. */
export function ActionBar({ children, note }: { children?: ReactNode; note?: string }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  useToastClearance(height, { aboveKeyboard: true }); // A message never covers the button it is about.
  return (
    <View
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.line, paddingBottom: Math.max(insets.bottom, layout.innerGap) }]}
    >
      {note ? <Text style={[styles.note, { color: colors.ink2 }]}>{note}</Text> : null}
      {children ? <View style={styles.row}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: layout.gutter, paddingTop: layout.innerGap, gap: layout.titleGap },
  row: { flexDirection: 'row', alignItems: 'center', gap: layout.innerGap },
  note: { ...text.meta, textAlign: 'center' },
});
