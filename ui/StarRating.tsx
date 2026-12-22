/**
 * StarRating — five stars. With `onChange` it is the input of a review form (whole stars, 44pt
 * each); without it, it shows an average with part-filled stars and reads as one label.
 */

import { Star } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useColors } from '../theme/ThemeProvider';
import { MAX_STARS, ratingText, starFill } from './ratingModel';
import { useUiStrings } from './uiStrings';

export interface StarRatingProps {
  /** 0 to 5. In a form, 0 means nothing chosen yet. */
  value: number;
  onChange?: (next: number) => void;
  /** Star size when showing an average. The input is always 32. */
  size?: number;
  /** Input only: what is being rated, e.g. "Your rating". */
  label?: string;
}

const STARS = Array.from({ length: MAX_STARS }, (_, i) => i);

export function StarRating({ value, onChange, size = 16, label }: StarRatingProps) {
  const colors = useColors();
  const strings = useUiStrings();
  const name = (n: number) => strings.ratingOutOf.replace('{value}', ratingText(n)).replace('{max}', String(MAX_STARS));

  if (onChange) {
    return (
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.row, styles.input]}>
        {STARS.map((i) => (
          <Pressable
            key={i}
            accessibilityRole="radio"
            accessibilityLabel={name(i + 1)}
            aria-checked={value === i + 1}
            onPress={() => onChange(i + 1)}
            style={styles.target}
          >
            <Star size={32} color={i < value ? colors.warning : colors.lineStrong} fill={i < value ? colors.warning : 'none'} />
          </Pressable>
        ))}
      </View>
    );
  }

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={name(value)} style={[styles.row, styles.shown]}>
      {STARS.map((i) => (
        <View key={i}>
          <Star size={size} color={colors.lineStrong} />
          <View style={[styles.filled, { width: size * starFill(value, i) }]}>
            <Star size={size} color={colors.warning} fill={colors.warning} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  // The 32pt star sits in a 44pt target: pull the row back so the first star lines up with the text above it.
  input: { marginStart: -6 },
  shown: { gap: 2 },
  target: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  filled: { position: 'absolute', top: 0, start: 0, overflow: 'hidden' },
});
