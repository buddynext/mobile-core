/**
 * useKeyboardVisible — true while the software keyboard is up.
 *
 * Composers drop their home-indicator inset then: the keyboard already covers it, and
 * keeping `paddingBottom: insets.bottom` floats the input a full inset above the keys.
 */

import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

// 'Will' (iOS only) moves with the keys. 'Did' corrects a component mounted while they were still sliding.
const EVENTS = [
  ['keyboardWillShow', true],
  ['keyboardDidShow', true],
  ['keyboardWillHide', false],
  ['keyboardDidHide', false],
] as const;

export function useKeyboardVisible(): boolean {
  // Asked at the start: a "no results" hint mounts with the keyboard already up and gets no event.
  const [visible, setVisible] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const subs = EVENTS.map(([event, up]) => Keyboard.addListener(event, () => setVisible(up)));
    return () => subs.forEach((sub) => sub.remove());
  }, []);
  return visible;
}
