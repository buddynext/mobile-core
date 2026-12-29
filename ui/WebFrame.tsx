/**
 * WebFrame: on a desktop browser the phone layout would sprawl across a wide window, so the app is framed as a
 * centred phone-width column on a neutral backdrop. Put it inside the ThemeProvider and around ToastProvider and the
 * sheet host, so a toast or a sheet is as wide as the column. Native is full-screen.
 */

import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { useColors } from '../theme/ThemeProvider';

export function WebFrame({ children }: { children: ReactNode }) {
  const colors = useColors();
  if (Platform.OS !== 'web') return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSunken, alignItems: 'center' }}>
      <View
        style={{
          flex: 1,
          width: '100%',
          maxWidth: 440,
          backgroundColor: colors.bg,
          borderStartWidth: 1,
          borderEndWidth: 1,
          borderColor: colors.line,
        }}
      >
        {children}
      </View>
    </View>
  );
}
