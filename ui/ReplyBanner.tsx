/**
 * ReplyBanner — the "Replying to …" bar above a message composer (WhatsApp/Signal pattern):
 * a reply arrow, who is quoted, one line of what they said, and an X that cancels the reply.
 * The app passes its own words (title, text, cancelLabel); the data side stays in the app.
 */
import { CornerUpLeft, X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useColors } from '../theme/ThemeProvider';
import { DirectionalIcon } from './DirectionalIcon';

export interface ReplyBannerProps {
  /** e.g. "Replying to Ana" */
  title: string;
  /** One line of the quoted message (or "Photo"). */
  text?: string;
  /** Screen-reader label of the X, e.g. "Cancel reply". */
  cancelLabel: string;
  onCancel: () => void;
}

export function ReplyBanner({ title, text, cancelLabel, onCancel }: ReplyBannerProps) {
  const colors = useColors();
  return (
    <View style={[styles.banner, { borderTopColor: colors.line, backgroundColor: colors.surface }]}>
      <DirectionalIcon>
        <CornerUpLeft size={16} color={colors.accentInk} />
      </DirectionalIcon>
      <View style={styles.body}>
        <Text style={[styles.title, { color: colors.accentInk }]} numberOfLines={1}>
          {title}
        </Text>
        {text ? (
          <Text style={[styles.text, { color: colors.ink3 }]} numberOfLines={1}>
            {text}
          </Text>
        ) : null}
      </View>
      {/* A real 44pt box: hitSlop is ignored on web. */}
      <Pressable accessibilityRole="button" accessibilityLabel={cancelLabel} onPress={onCancel} style={styles.cancel}>
        <X size={18} color={colors.ink3} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingStart: 16, paddingEnd: 4, paddingVertical: 2, borderTopWidth: StyleSheet.hairlineWidth },
  body: { flex: 1 },
  title: { fontSize: 13, fontWeight: '700' },
  text: { fontSize: 13, marginTop: 1 },
  cancel: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
