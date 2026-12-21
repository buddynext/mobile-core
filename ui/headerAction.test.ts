/** HeaderAction: a 44pt accent text action with a readable disabled fade and a busy spinner. */
import type { ReactElement } from 'react';

jest.mock('react-native', () => ({ ActivityIndicator: 'ActivityIndicator', Pressable: 'Pressable', Text: 'Text', View: 'View', StyleSheet: { create: (s: unknown) => s } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0 }) }));
jest.mock('lucide-react-native', () => ({ ChevronLeft: 'ChevronLeft', X: 'X' }));
jest.mock('./DirectionalIcon', () => ({ DirectionalIcon: 'DirectionalIcon' }));
jest.mock('./uiStrings', () => ({ useUiStrings: () => ({}) }));
// Real theme colours, so the disabled fade is the real one.
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => jest.requireActual('../theme').buildTheme('#7C3AED', 'dark').colors }));

import { buildTheme } from '../theme';
import { HeaderAction } from './ScreenHeader';

type El = ReactElement<Record<string, unknown>>;
const colors = buildTheme('#7C3AED', 'dark').colors;
const label = (el: El) => (el.props.children as (s: { pressed: boolean }) => El)({ pressed: false });

describe('HeaderAction', () => {
  it('is a 44pt text button in accent ink', () => {
    const el = HeaderAction({ label: 'Save', onPress: () => {} }) as El;
    expect(el.props.style).toMatchObject({ minHeight: 44, minWidth: 44 });
    expect(label(el).props.children).toBe('Save');
    expect((label(el).props.style as object[])[1]).toEqual({ color: colors.accentInk });
  });

  it('fades when disabled, and ignores taps', () => {
    const el = HeaderAction({ label: 'Save', onPress: () => {}, disabled: true }) as El;
    expect(el.props.disabled).toBe(true);
    expect((label(el).props.style as { color: string }[])[1]!.color).not.toBe(colors.accentInk);
  });

  it('shows a spinner while busy', () => {
    const el = HeaderAction({ label: 'Save', onPress: () => {}, busy: true }) as El;
    expect(label(el).type).toBe('ActivityIndicator');
    expect(el.props.accessibilityState).toEqual({ disabled: true, busy: true });
  });
});
