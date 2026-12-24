/**
 * OptionCard — one selectable option in a single-choice group (radio semantics).
 *
 * A tappable card with a title, optional description, and a check when selected. Used where
 * a plain <select> would be in a form (space type, notification preference, privacy audience)
 * — richer than a Chip because each choice needs a sentence of explanation, not just a word.
 */

import { useColors } from '../theme/ThemeProvider';
import { text } from '../theme/tokens';
import { Check } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export interface OptionCardProps {
  title: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  /** One of several that can be picked together: a square tick, announced as a checkbox. */
  multiple?: boolean;
  /** Optional leading glyph (a tone dot, icon or avatar). */
  leading?: ReactNode;
}

export function OptionCard({ title, description, selected, onPress, multiple, leading }: OptionCardProps) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityState={{ selected, checked: selected }}
      aria-checked={selected}
      onPress={onPress}
    >
      {/* Children function, not a style function: RN 0.88 drops layout from the latter. */}
      {({ pressed }) => (
      <View
        style={[
          styles.card,
          {
            backgroundColor: selected ? colors.surfaceSunken : colors.surface,
            borderColor: selected ? colors.accentBorder : colors.line,
          },
          pressed && { opacity: 0.85 },
        ]}
      >
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
        {description ? <Text style={[styles.desc, { color: colors.ink3 }]}>{description}</Text> : null}
      </View>
      {/* lineStrong: the empty circle is what says "you can choose this", so it needs 3:1. */}
      <View style={[styles.check, multiple && styles.square, { borderColor: selected ? colors.accentBorder : colors.lineStrong }]}>
        {selected ? <Check size={14} color={colors.accentInk} strokeWidth={3} /> : null}
      </View>
      </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  leading: { minWidth: 24, alignItems: 'center' },
  text: { flex: 1, gap: 2 },
  title: text.rowTitle,
  desc: text.meta,
  square: { borderRadius: 6 },
  check: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
