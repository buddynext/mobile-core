/**
 * SheetHosts — questions and toasts for a screen that opens as a sheet.
 *
 * On an iPhone such a screen covers the app's root: a confirm mounted there never appears (the root
 * is already presenting the sheet) and a toast draws behind it. So a sheet screen carries its own
 * pair. One line in the root Stack covers every sheet, also ones added later; put it inside the
 * SafeAreaProvider:
 *
 *   screenLayout={({ options, children }) => <SafeAreaProvider><SheetHosts options={options}>{children}</SheetHosts></SafeAreaProvider>}
 */

import type { ReactNode } from 'react';

import { ConfirmSheetProvider } from './ConfirmSheet';
import { ToastProvider } from './Toast';

export function SheetHosts({ options, children }: { options: { presentation?: string }; children: ReactNode }) {
  if (!options.presentation || options.presentation === 'card') return <>{children}</>;
  return (
    <ToastProvider>
      <ConfirmSheetProvider>{children}</ConfirmSheetProvider>
    </ToastProvider>
  );
}
