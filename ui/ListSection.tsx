/**
 * ListSection — the one grouped-list pattern (UX standard): a small uppercase muted
 * title over ONE rounded surface card holding ListRow rows, split by hairlines inset
 * to the row text. Settings and navigation lists use it so no screen mixes bare rows
 * with bordered cards.
 *
 * `bare` drops the card for non-row content under the same title (a SegmentedControl).
 * `footer` is one line of muted help under the card.
 */

import { useColors } from '../theme/ThemeProvider';
import { Children, isValidElement, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export interface ListSectionProps {
  title?: string;
  footer?: string;
  /** Render children without the card (non-row content). */
  bare?: boolean;
  children: ReactNode;
}

/** The section label on its own, for content that is not a ListSection. */
export function SectionTitle({ children }: { children: ReactNode }) {
  const colors = useColors();
  return (
    <Text accessibilityRole="header" style={[styles.title, { color: colors.ink3 }]}>
      {children}
    </Text>
  );
}

export function ListSection({ title, footer, bare, children }: ListSectionProps) {
  const colors = useColors();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.section}>
      {title ? <SectionTitle>{title}</SectionTitle> : null}
      {bare ? (
        rows
      ) : (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          {rows.map((row, i) => {
            // Hairline starts at the row text: past the icon when the row has one.
            const hasLeading = isValidElement<{ leading?: unknown }>(row) && !!row.props.leading;
            return (
              <View key={isValidElement(row) && row.key != null ? row.key : i}>
                {i ? (
                  <View style={[styles.hairline, { backgroundColor: colors.line, marginStart: hasLeading ? 48 : 16 }]} />
                ) : null}
                {row}
              </View>
            );
          })}
        </View>
      )}
      {footer ? <Text style={[styles.footer, { color: colors.ink3 }]}>{footer}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  title: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4, paddingHorizontal: 4 },
  card: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  hairline: { height: StyleSheet.hairlineWidth },
  footer: { fontSize: 12, paddingHorizontal: 4 },
});
