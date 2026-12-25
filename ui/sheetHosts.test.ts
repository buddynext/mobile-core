/** SheetHosts: a sheet screen carries its own question and toast; a normal page uses the app's. */
jest.mock('./ConfirmSheet', () => ({ ConfirmSheetProvider: 'ConfirmSheetProvider' }));
jest.mock('./Toast', () => ({ ToastProvider: 'ToastProvider' }));

import type { ReactElement } from 'react';

import { SheetHosts } from './SheetHosts';

type El = ReactElement<{ children: unknown }>;

it.each(['modal', 'formSheet', 'fullScreenModal'])('%s gets its own hosts', (presentation) => {
  const toast = SheetHosts({ options: { presentation }, children: 'page' }) as El;
  expect(toast.type).toBe('ToastProvider');
  expect((toast.props.children as El).type).toBe('ConfirmSheetProvider');
  expect((toast.props.children as El).props.children).toBe('page');
});

it.each([undefined, 'card'])('%s is left to the app root', (presentation) => {
  expect((SheetHosts({ options: { presentation }, children: 'page' }) as El).props.children).toBe('page');
});
