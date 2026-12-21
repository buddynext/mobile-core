/**
 * Toast — a transient confirmation line. NOT a dialog: it acknowledges a completed action
 * (reported, muted, link copied) and dismisses itself, so the flow keeps moving.
 *
 * Imperative API (`toast('Reported')`) via a host mounted once near the root, matching the
 * ConfirmSheet pattern — any code can acknowledge without threading state through props.
 * A single toast at a time; a new one replaces the current.
 */

import { useColors } from '../theme/ThemeProvider';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Keyboard, Platform, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { routeToast, toastBottom, toastDuration } from './toastModel';

type ToastFn = (message: string) => void;

const ToastContext = createContext<ToastFn | null>(null);
const ClearanceContext = createContext<(height: number) => void>(() => undefined);

// The mounted host's toast, so non-React code (shareLink) can acknowledge. Null until a provider mounts.
let hostToast: ToastFn | null = null;

/** Show a toast from outside React. With no ToastProvider mounted it is dropped (a console.warn in __DEV__ only). */
export function showToast(message: string): void {
  routeToast(hostToast, message, typeof __DEV__ !== 'undefined' && __DEV__, console.warn);
}

/** Mount once near the root. Provides `useToast()` to everything below. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState<string | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [clearance, setClearance] = useState(0);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback<ToastFn>((next) => {
    setMessage(next);
  }, []);

  useEffect(() => {
    hostToast = toast;
    return () => {
      if (hostToast === toast) hostToast = null;
    };
  }, [toast]);

  // Lift the toast above the keyboard (iOS fires the Will* events before the animation starts).
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) =>
      setKeyboardHeight(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (message === null) {
      return;
    }
    Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }).start(({ finished }) => {
        if (finished) setMessage(null);
      });
    }, toastDuration(message));
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [message, opacity]);

  return (
    <ToastContext.Provider value={toast}>
      <ClearanceContext.Provider value={setClearance}>{children}</ClearanceContext.Provider>
      {message !== null ? (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[
            styles.toast,
            { backgroundColor: colors.ink, bottom: toastBottom(insets.bottom, keyboardHeight, clearance), opacity },
          ]}
        >
          <Text style={[styles.text, { color: colors.bg }]} numberOfLines={4}>
            {message}
          </Text>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastFn {
  const toast = useContext(ToastContext);
  if (!toast) {
    throw new Error('useToast must be used within a <ToastProvider>.');
  }
  return toast;
}

/**
 * Keep toasts above a bar pinned to the screen's bottom (a tab bar) while the caller is mounted
 * and `height` is its full height, safe area included. Pass 0 when the bar is not on screen
 * (a pushed screen covers it). The last caller wins; unmounting clears it.
 */
export function useToastClearance(height: number): void {
  const set = useContext(ClearanceContext);
  useEffect(() => {
    set(height);
    return () => set(0);
  }, [height, set]);
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    start: 24,
    end: 24,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  text: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
});
