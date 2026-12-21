/**
 * QuotedMessage — the quoted parent shown inside a reply bubble: a start border, who said it and
 * up to two lines. `mine` styles it for the sender's own accent-filled bubble (white on the fill),
 * otherwise for a neutral bubble.
 */
import { StyleSheet, Text, View } from 'react-native';

import { useColors } from '../theme/ThemeProvider';

export interface QuotedMessageProps {
  sender: string;
  /** The quoted text (or "Photo"). */
  text: string;
  /** True inside the viewer's own (accent-filled) bubble. */
  mine: boolean;
}

export function QuotedMessage({ sender, text, mine }: QuotedMessageProps) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.quote,
        // On the accent bubble a DARK tint: white already passes on the accent fill (whiteLabelFill),
        // and darkening only raises it. A white tint lowered it below AA (4.28:1 on #7C3AED).
        { borderStartColor: mine ? colors.accentFg : colors.accentBorder, backgroundColor: mine ? 'rgba(0,0,0,0.18)' : colors.surface },
      ]}
    >
      <Text style={[styles.sender, { color: mine ? colors.accentFg : colors.accentInk }]} numberOfLines={1}>
        {sender}
      </Text>
      <Text style={[styles.text, { color: mine ? colors.accentFg : colors.ink2 }]} numberOfLines={2}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  quote: { borderStartWidth: 3, borderRadius: 8, paddingStart: 8, paddingEnd: 8, paddingVertical: 4, marginBottom: 5 },
  sender: { fontSize: 12.5, fontWeight: '700' },
  text: { fontSize: 13, lineHeight: 17, marginTop: 1 },
});
