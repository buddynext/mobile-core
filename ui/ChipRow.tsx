/**
 * ChipRow: filters, sort and short choices, always ONE line that scrolls sideways, edge to edge,
 * with the chosen pill in view and a faded end while there is more. Pills never wrap onto a second line (owner, 2026-12-22): a wrapped
 * strip pushes the content it filters off the screen.
 *
 *   <ChipRow options={types} value={type} onChange={setType} accessibilityLabel="Job type" />
 *   <ChipRow multiple options={features} value={picked} onChange={setPicked} … />
 *
 * `inset` is the side padding of the parent (16 by default): the row cancels it, so pills slide
 * under the screen edge while the first one still lines up with the text above. Use 0 when the
 * parent has none; `edge` then pads the first pill.
 */

import { centredOffset, shownOffset } from './chipRowModel';
import { ChipPill } from './Badge';
import { useColors } from '../theme/ThemeProvider';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useIsRTL } from './useIsRTL';

export interface ChipOption<V extends string = string> {
  value: V;
  label: string;
  /** Shown after the label, e.g. how many results the filter leaves. */
  count?: number;
  /** Icon before the label; called with the label colour. */
  icon?: (props: { color: string; size: number }) => ReactNode;
}

interface ChipRowBase<V extends string> {
  options: ChipOption<V>[];
  /** What the row chooses ("Job type"); read before the pills. */
  accessibilityLabel: string;
  /** Drawn before the first pill and scrolling with it, e.g. a Filters button. With no `options`, a row of your own buttons. */
  leading?: ReactNode;
  /** Side padding of the parent to cancel. Default 16. */
  inset?: number;
  /** Space before the first and after the last pill. Default: the same as `inset`. */
  edge?: number;
  /** The colour behind the row, for the fade. Default: the page. */
  background?: string;
}

export type ChipRowProps<V extends string = string> = ChipRowBase<V> &
  (
    | {
        multiple?: false;
        value: V | null;
        onChange: (value: V | null) => void;
        /** Tapping the chosen pill clears it (onChange gets null). */
        allowClear?: boolean;
      }
    | { multiple: true; value: V[]; onChange: (value: V[]) => void; allowClear?: never }
  );

export function ChipRow<V extends string>(props: ChipRowProps<V>) {
  const { options, accessibilityLabel, leading, inset = 16, edge = inset } = props;
  const colors = useColors();
  const isRTL = useIsRTL();
  const [more, setMore] = useState(false);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  // Each pill's place inside the group; the group starts after the edge and whatever `leading` draws.
  const boxes = useRef(new Map<string, { x: number; width: number }>());
  const groupX = useRef(edge);
  const boxOf = (value: string) => {
    const box = boxes.current.get(value);
    return box && { x: groupX.current + box.x, width: box.width };
  };
  const viewport = useRef(0);
  const content = useRef(0);
  const offset = useRef(0);
  // shortcut: right-to-left offsets differ per platform, so there the fade stays while the row overflows.
  const measure = () => setMore(content.current > viewport.current + 1 && (isRTL || offset.current + viewport.current < content.current - 1));

  const chosen = props.multiple ? props.value : props.value == null ? [] : [props.value];
  // Several choices: centring each tap would move the row under the finger, so `press` only uncovers a cut-off pill.
  const target = props.multiple ? undefined : chosen[0];

  const reveal = useCallback(
    (animated: boolean) => {
      const box = target === undefined ? undefined : boxOf(target);
      // Browsers count a right-to-left scroll from the other end, so the row stays where it is there.
      if (!box || !viewport.current || !content.current || (isRTL && Platform.OS === 'web')) {
        return;
      }
      scroller.current?.scrollTo({ x: centredOffset(box, viewport.current, content.current), animated });
    },
    [target, isRTL]
  );
  useEffect(() => reveal(true), [reveal]);

  const press = (value: V) => {
    if (props.multiple) {
      const box = boxOf(value);
      if (box && !(isRTL && Platform.OS === 'web')) {
        const x = shownOffset(box, offset.current, viewport.current, content.current, FADE);
        if (x !== null) scroller.current?.scrollTo({ x, animated: true });
      }
      props.onChange(props.value.includes(value) ? props.value.filter((v) => v !== value) : [...props.value, value]);
    } else if (props.value !== value) {
      props.onChange(value);
    } else if (props.allowClear) {
      props.onChange(null);
    }
  };

  return (
    <View style={{ marginHorizontal: -inset }}>
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      onLayout={(e) => {
        viewport.current = e.nativeEvent.layout.width;
        measure();
        reveal(false);
      }}
      onContentSizeChange={(width) => {
        content.current = width;
        measure();
        reveal(false);
      }}
      onScroll={(e) => {
        offset.current = e.nativeEvent.contentOffset.x;
        measure();
      }}
      scrollEventThrottle={32}
      style={styles.scroller}
      contentContainerStyle={[styles.content, { paddingHorizontal: edge }]}
    >
      {leading}
      {/* No group when the row only holds the caller's own buttons. */}
      {options.length > 0 ? (
        <View
          accessibilityRole={props.multiple ? undefined : 'radiogroup'}
          accessibilityLabel={accessibilityLabel}
          style={styles.content}
          onLayout={(e) => {
            groupX.current = e.nativeEvent.layout.x;
            reveal(false);
          }}
        >
          {options.map((option) => {
            const on = chosen.includes(option.value);
            return (
              <Pressable
                key={option.value}
                accessibilityRole={props.multiple ? 'checkbox' : 'radio'}
                accessibilityState={{ checked: on }}
                aria-checked={on}
                accessibilityLabel={option.count === undefined ? option.label : `${option.label}, ${option.count}`}
                onPress={() => press(option.value)}
                onLayout={(e) => {
                  const { x, width } = e.nativeEvent.layout;
                  boxes.current.set(option.value, { x, width });
                }}
                style={styles.target}
              >
                <ChipPill label={option.label} selected={on} count={option.count} icon={option.icon} />
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </ScrollView>
    {more ? (
      <View pointerEvents="none" style={styles.fade}>
        <Svg width={FADE} height="100%">
          <Defs>
            <LinearGradient id="chipRowFade" x1={isRTL ? '1' : '0'} y1="0" x2={isRTL ? '0' : '1'} y2="0">
              <Stop offset="0" stopColor={props.background ?? colors.bg} stopOpacity="0" />
              <Stop offset="1" stopColor={props.background ?? colors.bg} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect width={FADE} height="100%" fill="url(#chipRowFade)" />
        </Svg>
      </View>
    ) : null}
    </View>
  );
}

const FADE = 32;

const styles = StyleSheet.create({
  // The 44pt tap box is taller than the 34pt pill; the margin gives those 10pt back, so the row
  // leaves no empty band above and below.
  scroller: { flexGrow: 0, flexShrink: 0, marginVertical: -5 },
  fade: { position: 'absolute', top: 0, bottom: 0, end: 0, width: FADE },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  target: { minHeight: 44, maxWidth: 260, justifyContent: 'center' },
});
