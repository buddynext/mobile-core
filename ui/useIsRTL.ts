/**
 * Whether the layout is right-to-left, on every platform. Use it (never `I18nManager.isRTL`
 * directly) for any direction decision: icon mirroring, swipe direction, slide animations.
 */

import * as RN from 'react-native';
import { documentDirection, resolveIsRTL } from './direction';

// react-native-web exports useLocaleContext (the nearest View `dir`); native RN does not.
const useLocaleContext = (RN as unknown as { useLocaleContext?: () => { direction?: string } }).useLocaleContext;

export function useIsRTL(): boolean {
  // Platform.OS is constant for the life of the app, so this hook order never changes.
  const ctx = RN.Platform.OS === 'web' && useLocaleContext ? useLocaleContext() : null;
  return resolveIsRTL({
    os: RN.Platform.OS,
    nativeIsRTL: RN.I18nManager.isRTL,
    contextDirection: ctx?.direction,
    documentDir: documentDirection(),
  });
}
