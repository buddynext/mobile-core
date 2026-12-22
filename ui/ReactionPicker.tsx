/**
 * ReactionPicker (1.10.0): wraps a react button. A tap runs `onPress` (the app's default
 * reaction); a long press opens a row of the site's reactions above the button, and a pick
 * calls `onPick(key)`. The set is the caller's, read from the plugin config; the kit has none.
 *
 * Accessible: the trigger carries a "Choose a reaction" action (VoiceOver rotor, TalkBack
 * actions menu), each option is a labelled button with its selected state, the panel is a
 * modal so focus stays inside it, and a tap outside, Back or the VoiceOver escape gesture closes it. Haptic on open
 * and on pick (silent under Reduce Motion). Feed, media and messages all use this one.
 */

import { drawIcon } from './drawIcon';
import { haptic } from './haptics';
import { normalizeReactions, placePicker, reactionRows, REACTIONS_PER_ROW, type ReactionOption } from './reactionPickerModel';
import { useUiStrings } from './uiStrings';
import { useColors, useTheme } from '../theme/ThemeProvider';
import { elevation, radius, space } from '../theme/tokens';
import { useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface ReactionPickerProps {
  /** The site's reactions, from the plugin config. Empty: long press does nothing. */
  reactions: readonly Partial<ReactionOption>[];
  /** The member's current reaction key, shown as selected. */
  selected?: string | null;
  onPick: (key: string) => void;
  /** Plain tap on the trigger, e.g. toggle the default reaction. */
  onPress?: () => void;
  /** What the trigger is, e.g. "Like" or "React to this photo". */
  accessibilityLabel: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /** The trigger's look (e.g. a heart icon and count). */
  children: ReactNode;
}

const OPTION = 44;
const GAP = space.xs;
const PAD = space.sm;

export function ReactionPicker({
  reactions,
  selected,
  onPick,
  onPress,
  accessibilityLabel,
  disabled,
  style,
  children,
}: ReactionPickerProps) {
  const colors = useColors();
  const { motionEnabled } = useTheme();
  const strings = useUiStrings();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  // The host element type, not the View component: RN 0.88 types reject useRef<View>.
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; width: number; height: number } | null>(null);

  const options = useMemo(() => normalizeReactions(reactions), [reactions]);
  const rows = reactionRows(options);
  const perRow = Math.min(options.length, REACTIONS_PER_ROW);
  const panel = {
    width: perRow * OPTION + (perRow - 1) * GAP + PAD * 2,
    height: rows.length * OPTION + (rows.length - 1) * GAP + PAD * 2,
  };

  const open = () => {
    if (disabled || options.length === 0) return;
    const node = trigger.current;
    if (!node) return;
    node.measureInWindow((x, y, width, height) => {
      setAnchor({ x, y, width, height });
      void haptic('light');
    });
  };
  const close = () => setAnchor(null);
  const pick = (key: string) => {
    close();
    void haptic('light');
    onPick(key);
  };

  const place = anchor
    ? placePicker(anchor, panel, { width: screen.width, height: screen.height, top: insets.top, bottom: insets.bottom })
    : null;

  return (
    <>
      <Pressable
        ref={trigger}
        onPress={onPress}
        onLongPress={open}
        delayLongPress={300}
        disabled={disabled}
        style={style}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled: !!disabled }}
        accessibilityActions={[
          { name: 'longpress', label: strings.chooseReaction },
          { name: 'chooseReaction', label: strings.chooseReaction },
        ]}
        onAccessibilityAction={open}
      >
        {children}
      </Pressable>
      <Modal visible={!!place} transparent animationType={motionEnabled ? 'fade' : 'none'} onRequestClose={close} statusBarTranslucent>
        {/* Physical left/top from measureInWindow; rows flip under I18nManager on their own (no `direction` style: react-native-web rejects it). */}
        <View style={styles.overlay}>
          {/* Tap-to-dismiss is a sibling hidden from screen readers, like ConfirmSheet: an accessible
              full-screen button swallowed the panel on iOS, so VoiceOver saw one element, not each
              reaction. Screen readers close with the escape gesture or Back. */}
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} importantForAccessibility="no" />
          {place ? (
            <View
              accessibilityViewIsModal
              onAccessibilityEscape={close}
              style={[
                styles.panel,
                elevation.raised,
                // Physical on purpose: place.left is a measured screen x-coordinate, not a layout side.
                { left: place.left, top: place.top, width: panel.width, backgroundColor: colors.surface, borderColor: colors.line },
              ]}
            >
              {rows.map((row, r) => (
                <View key={r} style={styles.row}>
                  {row.map((option) => {
                    const on = option.key === selected;
                    return (
                      <Pressable
                        key={option.key}
                        onPress={() => pick(option.key)}
                        accessibilityRole="button"
                        accessibilityLabel={option.label}
                        accessibilityState={{ selected: on }}
                        style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [
                          styles.option,
                          on && { backgroundColor: colors.surfaceSunken },
                          (pressed || focused) && { borderColor: colors.focusRing },
                        ]}
                      >
                        {option.icon ? (
                          drawIcon(option.icon, { size: 28 })
                        ) : (
                          <Text style={styles.emoji} allowFontScaling={false}>
                            {option.emoji ?? option.label.slice(0, 1)}
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1 },
  panel: { position: 'absolute', padding: PAD, gap: GAP, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', gap: GAP },
  option: {
    width: OPTION,
    height: OPTION,
    borderRadius: OPTION / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  emoji: { fontSize: 26, lineHeight: 32 },
});
