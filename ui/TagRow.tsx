/**
 * TagRow: small facts on a card or in a header (place, type, remote), always ONE line. What does
 * not fit is counted at the end ("+2"). Not buttons: a tap goes to the card around them.
 *
 * How it fits: the tags may wrap, but the box is one line tall and hides the rest, so the platform
 * measures the text; a tag laid out below the first line is one that did not fit.
 */

import { drawIcon } from './drawIcon';
import { headingMaxScale } from './largeText';
import { useColors } from '../theme/ThemeProvider';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

export interface Tag {
  label: string;
  /** Icon before the label; called with the label colour. */
  icon?: (props: { color: string; size: number }) => ReactNode;
  /** The owner's own colours (a member label). Both or neither: `ink` must read on `fill`. */
  fill?: string;
  ink?: string;
}

export interface TagRowProps {
  /** Most important first: the last ones are the first to be counted instead of shown. */
  tags: Tag[];
}

const TAG_MAX_SCALE = headingMaxScale(12, 20);

export function TagRow({ tags }: TagRowProps) {
  const colors = useColors();
  // Not measured: iOS squeezes the text into the one-line box, so a tag would never report more than the box.
  const lineHeight = Math.max(24, Math.ceil(16 * Math.min(useWindowDimensions().fontScale, TAG_MAX_SCALE)) + 6);
  const [below, setBelow] = useState<Record<number, boolean>>({});
  if (tags.length === 0) {
    return null;
  }
  const hidden = tags.filter((_, i) => below[i]).length;

  return (
    <View accessible accessibilityLabel={tags.map((t) => t.label).join(', ')} style={styles.row}>
      <View style={[styles.line, { maxHeight: lineHeight }]}>
        {tags.map((tag, i) => {
          const ink = tag.ink ?? colors.ink2;
          return (
            <View
              key={`${i}-${tag.label}`}
              onLayout={(e) => {
                const { y } = e.nativeEvent.layout;
                setBelow((was) => (!!was[i] === y > 0 ? was : { ...was, [i]: y > 0 }));
              }}
              style={[styles.tag, { backgroundColor: tag.fill ?? colors.surfaceSunken }]}
            >
              {tag.icon ? drawIcon(tag.icon, { color: ink, size: 12 }) : null}
              <Text numberOfLines={1} maxFontSizeMultiplier={TAG_MAX_SCALE} style={[styles.text, { color: ink }]}>
                {tag.label}
              </Text>
            </View>
          );
        })}
      </View>
      {hidden > 0 ? (
        <Text maxFontSizeMultiplier={TAG_MAX_SCALE} style={[styles.text, styles.more, { color: colors.ink3 }]}>
          {`+${hidden}`}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  // rowGap keeps a hidden second line fully outside the one-line box.
  line: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, rowGap: 8, overflow: 'hidden' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%', minHeight: 24, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
  text: { flexShrink: 1, fontSize: 12, lineHeight: 16, fontWeight: '600' },
  more: { flexShrink: 0 },
});
