/**
 * DateField: a calendar date ('YYYY-MM-DD', or '' for none) as a row that opens a sheet with three
 * lists: day, month, year. No native picker package, so it needs no new build and reads the same on
 * iOS, Android and web. The date is text all the way: it never shifts with the phone's timezone.
 */
import { Button } from './Button';
import { dateText, daysInMonth, formatDate, monthText, parseDate } from './dateFieldModel';
import { FormSheet } from './FormSheet';
import { headingMaxScale } from './largeText';
import { FieldFrame, PickerRow } from './PickerRow';
import { getUiLocale, useUiStrings } from './uiStrings';
import { useColors } from '../theme/ThemeProvider';
import { Calendar } from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const ROW = 44;
const ROWS_SHOWN = 5;

function Column({ label, items, selected, onSelect }: { label: string; items: { value: number; label: string }[]; selected: number; onSelect: (value: number) => void }) {
  const colors = useColors();
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const index = Math.max(0, items.findIndex((i) => i.value === selected));
  useEffect(() => {
    // After the sheet has laid out: the choice sits in the middle row (the padding lets the first and last get there).
    const id = setTimeout(() => list.current?.scrollTo({ y: index * ROW, animated: false }), 0);
    return () => clearTimeout(id);
  }, [index]);
  return (
    <View style={styles.column}>
      <Text maxFontSizeMultiplier={headingMaxScale(13)} style={[styles.columnLabel, { color: colors.ink3 }]}>
        {label}
      </Text>
      <ScrollView ref={list} nestedScrollEnabled style={styles.list} contentContainerStyle={styles.listContent} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {items.map((item) => {
          const on = item.value === selected;
          return (
            <Pressable
              key={item.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              onPress={() => onSelect(item.value)}
              style={[styles.row, on && { backgroundColor: colors.surfaceSunken }]}
            >
              <Text maxFontSizeMultiplier={headingMaxScale(16, 26)} style={[styles.rowText, { color: on ? colors.accentInk : colors.ink }, on && styles.on]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export interface DateFieldProps {
  label: string;
  /** 'YYYY-MM-DD', or '' for none. */
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  /** Without it the sheet offers Clear, and the date may stay empty (an end date still running). */
  required?: boolean;
  placeholder?: string;
  /** 'YYYY-MM-DD' the lists open on while the date is empty; nothing is saved until Done. Default today. */
  startAt?: string;
  /** Years offered. Default 1900 to ten years from now. */
  minYear?: number;
  maxYear?: number;
}

export function DateField({ label, value, onChange, hint, error, required, placeholder, startAt, minYear = 1900, maxYear }: DateFieldProps) {
  const colors = useColors();
  const strings = useUiStrings();
  const locale = getUiLocale() ?? 'en';
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState({ y: 2000, m: 1, d: 1 });

  const today = new Date();
  const lastYear = maxYear ?? today.getFullYear() + 10;
  const begin = () => {
    setDate(parseDate(value) ?? parseDate(startAt) ?? { y: today.getFullYear(), m: today.getMonth() + 1, d: today.getDate() });
    setOpen(true);
  };
  const days = daysInMonth(date.y, date.m);
  const finish = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <FieldFrame label={label} hint={hint} error={error} required={required}>
      <PickerRow
        label={label}
        shown={dateText(value, locale)}
        placeholder={placeholder ?? strings.pickDate}
        hint={hint}
        error={error}
        icon={<Calendar size={18} color={colors.ink3} />}
        onPress={begin}
      />
      <FormSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label}
        footer={
          <>
            <Button label={strings.done} onPress={() => finish(formatDate(date.y, date.m, date.d))} block />
            {!required && value ? <Button label={strings.clear} variant="ghost" onPress={() => finish('')} block /> : null}
          </>
        }
      >
        <View style={styles.columns}>
          <Column label={strings.day} items={Array.from({ length: days }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} selected={Math.min(date.d, days)} onSelect={(d) => setDate({ ...date, d })} />
          <Column label={strings.month} items={Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: monthText(i + 1, locale) }))} selected={date.m} onSelect={(m) => setDate({ ...date, m })} />
          <Column label={strings.year} items={Array.from({ length: lastYear - minYear + 1 }, (_, i) => ({ value: lastYear - i, label: String(lastYear - i) }))} selected={date.y} onSelect={(y) => setDate({ ...date, y })} />
        </View>
      </FormSheet>
    </FieldFrame>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', gap: 8 },
  column: { flex: 1 },
  columnLabel: { fontSize: 13, fontWeight: '600', textAlign: 'center', marginBottom: 6 },
  // Fixed on purpose: the choice is brought to the middle by row height. The text in a row is capped to fit.
  list: { height: ROW * ROWS_SHOWN },
  listContent: { paddingVertical: ROW * 2 },
  row: { height: ROW, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  rowText: { fontSize: 16 },
  on: { fontWeight: '700' },
});
