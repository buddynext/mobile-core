/**
 * "Continue on the website" (owner, 2026-12-30). Beside a working password form it is a small
 * text link under the form; without one it is the main button. `websiteDoorKind` decides.
 * Held until the terms are accepted and disabled while a sign-in runs, in both shapes.
 */

import { Pressable, StyleSheet, Text } from 'react-native';

import { useColors } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { websiteDoorKind, type LoginDoors } from './loginModel';

export interface WebsiteDoorProps {
  doors: LoginDoors;
  label: string;
  disabled: boolean;
  onPress: () => void;
}

export function WebsiteDoor({ doors, label, disabled, onPress }: WebsiteDoorProps) {
  const colors = useColors();
  const kind = websiteDoorKind(doors);
  if (kind === 'button') return <Button label={label} variant="primary" block disabled={disabled} onPress={onPress} />;
  if (kind !== 'link') return null;
  return (
    <Pressable
      testID="website-link"
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={styles.target}
    >
      <Text style={[styles.text, { color: disabled ? colors.ink3 : colors.accentInk }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 44pt hit area around a small line of text; the text wraps at large sizes, never clips.
  target: { alignSelf: 'center', maxWidth: '100%', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  text: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
