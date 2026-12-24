/**
 * The one way content is grouped: white cards on the grey page, under one heading style.
 *
 *  - `Section`: a titled card with inner padding, for words, facts, fields and buttons.
 *  - `ListSection`: a titled card of rows (ListRow), split by hairlines inset to the row text.
 *  - `inCard`: gives a FlatList or SectionList the same card, one slice per row, so long lists stay virtual.
 *  - `inSheet`: the same for an unbounded list, as one white sheet from edge to edge.
 *  - `sectionPage`: the page around them (side space and the gap between cards).
 *
 * Only search, filter chips, headings and empty pages sit on the page itself.
 */

import { useColors } from '../theme/ThemeProvider';
import { layout, radius, text } from '../theme/tokens';
import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { headingMaxScale } from './largeText';

interface HeadProps {
  title?: string;
  /** Beside the title: a small control such as "See all". */
  action?: ReactNode;
  /** One line of help under the card. */
  footer?: string;
  children: ReactNode;
}

export interface ListSectionProps extends HeadProps {
  /** Render children without the card (non-row content). */
  bare?: boolean;
  /** Width of the rows' picture when it is not the usual 40. */
  leadingSize?: number;
}

/** The section label on its own, for content that is not a ListSection. */
export function SectionTitle({ children }: { children: ReactNode }) {
  const colors = useColors();
  return (
    <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]} maxFontSizeMultiplier={headingMaxScale(17)}>
      {children}
    </Text>
  );
}

function Frame({ title, action, footer, children }: HeadProps) {
  const colors = useColors();
  return (
    <View style={styles.section}>
      {title ? (
        <View style={styles.head}>
          <View style={styles.headText}>
            <SectionTitle>{title}</SectionTitle>
          </View>
          {action}
        </View>
      ) : null}
      {children}
      {footer ? <Text style={[styles.footer, { color: colors.ink3 }]}>{footer}</Text> : null}
    </View>
  );
}

export interface SectionProps extends HeadProps {
  /** The card holds FormFields, which bring their own space below. */
  fields?: boolean;
}

export function Section({ children, fields, ...head }: SectionProps) {
  const colors = useColors();
  return (
    <Frame {...head}>
      <View style={[styles.card, fields ? styles.fields : styles.padded, { backgroundColor: colors.surface, borderColor: colors.line }]}>{children}</View>
    </Frame>
  );
}

/** Hairline starts at the row text: past the icon or picture when the row has one. */
function rowInset(row: ReactNode, leadingSize: number = layout.leading): number {
  const leading = isValidElement<{ leading?: unknown }>(row) && !!row.props.leading;
  return leading ? layout.gutter + leadingSize + layout.innerGap : layout.gutter;
}

function Hairline({ inset }: { inset: number }) {
  const colors = useColors();
  return <View style={[styles.hairline, { backgroundColor: colors.line, marginStart: inset }]} />;
}

export function ListSection({ bare, leadingSize, children, ...head }: ListSectionProps) {
  const colors = useColors();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <Frame {...head}>
      {bare ? (
        rows
      ) : (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          {rows.map((row, i) => (
            <View key={isValidElement(row) && row.key != null ? row.key : i}>
              {i ? <Hairline inset={rowInset(row, leadingSize)} /> : null}
              {row}
            </View>
          ))}
        </View>
      )}
    </Frame>
  );
}

interface SliceOptions {
  /** Width of the rows' picture, so the line starts at the text. 0 for rows of words only. */
  leadingSize?: number;
}

/**
 * Wraps a list's `renderItem` so its rows share one card: `renderItem={inCard(rows.length, ({ item }) => <ListRow … />)}`.
 * A SectionList passes its own section, and each section becomes a card. For a bounded list.
 */
export function inCard<Info extends { index: number }>(count: number, render: (info: Info) => ReactElement, options?: SliceOptions): (info: Info) => ReactElement {
  const row = (info: Info) => {
    const section = (info as { section?: { data: readonly unknown[] } }).section;
    return (
      <Slice card first={info.index === 0} last={info.index === (section ? section.data.length : count) - 1} {...options}>
        {render(info)}
      </Slice>
    );
  };
  return row;
}

/** As `inCard`, for an unbounded list (people, messages, notifications): a white sheet that keeps the full row width. */
export function inSheet<Info extends { index: number }>(render: (info: Info) => ReactElement, options?: SliceOptions): (info: Info) => ReactElement {
  const row = (info: Info) => (
    <Slice first={info.index === 0} {...options}>
      {render(info)}
    </Slice>
  );
  return row;
}

function Slice({ card, first, last, leadingSize = layout.leading, children }: SliceOptions & { card?: boolean; first: boolean; last?: boolean; children: ReactElement }) {
  const colors = useColors();
  return (
    <View style={[{ backgroundColor: colors.surface, borderColor: colors.line }, card && styles.slice, card && first && styles.first, card && last && styles.last]}>
      {first ? null : <Hairline inset={leadingSize ? layout.gutter + leadingSize + layout.innerGap : layout.gutter} />}
      {children}
    </View>
  );
}

/** The `contentContainerStyle` of a page made of sections. */
export const sectionPage = { padding: layout.gutter, paddingBottom: layout.pageBottom, gap: layout.sectionGap } as const;

const styles = StyleSheet.create({
  section: { gap: layout.titleGap },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headText: { flex: 1 },
  title: text.sectionTitle,
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  padded: { padding: layout.cardPad, gap: layout.innerGap },
  fields: { padding: layout.cardPad, paddingBottom: 0 },
  slice: { marginHorizontal: 16, borderStartWidth: StyleSheet.hairlineWidth, borderEndWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  first: { borderTopStartRadius: radius.lg, borderTopEndRadius: radius.lg, borderTopWidth: StyleSheet.hairlineWidth },
  last: { borderBottomStartRadius: radius.lg, borderBottomEndRadius: radius.lg, borderBottomWidth: StyleSheet.hairlineWidth },
  hairline: { height: StyleSheet.hairlineWidth },
  footer: text.meta,
});
