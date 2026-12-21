/**
 * Wraps an icon that points somewhere (back/forward chevrons, arrows, send, reply) so it
 * mirrors in right-to-left layouts. Use it for any directional icon in an app too; leave
 * symmetric icons (check, X, heart) unwrapped.
 *
 *   <DirectionalIcon><ChevronLeft size={26} color={colors.ink} /></DirectionalIcon>
 */

import type { ReactNode } from 'react';
import { View } from 'react-native';
import { rtlFlip } from './rtlFlip';
import { useIsRTL } from './useIsRTL';

export function DirectionalIcon({ children }: { children: ReactNode }) {
  return <View style={rtlFlip(useIsRTL())}>{children}</View>;
}
