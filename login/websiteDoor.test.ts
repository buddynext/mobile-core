/**
 * "Continue on the website" (owner, 2026-12-30): a small text link beside a working password
 * form, the main button without one. Native-only path (web hides this door when the form
 * works), so this render test is the proof: it renders `WebsiteDoor` with the doors a phone gets.
 */

import type { ReactElement } from 'react';

jest.mock('react-native', () => ({
  Pressable: 'Pressable',
  Text: 'Text',
  StyleSheet: { create: (s: unknown) => s },
}));
jest.mock('../theme/ThemeProvider', () => ({ useColors: () => ({ accentInk: 'ACCENT_INK', ink3: 'INK3' }) }));
jest.mock('../ui/Button', () => ({ Button: 'Button' }));

import { WebsiteDoor } from './WebsiteDoor';
import { selectDoors, showOrDivider, websiteDoorKind, type LoginDoors } from './loginModel';
import { FALLBACK_AUTH_CONFIG } from '../auth/authConfig';

type El = ReactElement<Record<string, unknown>>;
const LABEL = 'Continue on the website';
const doors = (over: Partial<LoginDoors>): LoginDoors => ({ password: true, providers: [], website: true, passwordInsecure: false, ...over });
const render = (d: LoginDoors, disabled = false) =>
  WebsiteDoor({ doors: d, label: LABEL, disabled, onPress: () => {} }) as El | null;

describe('WebsiteDoor', () => {
  it('password form shown (password + website): a text link, not a Button', () => {
    const el = render(doors({ password: true }))!;
    expect(el.type).toBe('Pressable');
    expect(el.type).not.toBe('Button');
    expect(el.props.accessibilityRole).toBe('link');
    expect(el.props.accessibilityLabel).toBe(LABEL);
    expect(el.props.style).toMatchObject({ minHeight: 44 });
    const text = el.props.children as El;
    expect(text.type).toBe('Text');
    expect(text.props.children).toBe(LABEL);
    expect((text.props.style as object[])[1]).toEqual({ color: 'ACCENT_INK' });
  });

  it('no password form: the main (primary) Button, unchanged', () => {
    const el = render(doors({ password: false }))!;
    expect(el.type).toBe('Button');
    expect(el.props).toMatchObject({ label: LABEL, variant: 'primary', block: true, disabled: false });
  });

  it('held or busy: both shapes are disabled', () => {
    const link = render(doors({ password: true }), true)!;
    expect(link.props.disabled).toBe(true);
    expect(link.props.accessibilityState).toEqual({ disabled: true });
    expect(render(doors({ password: false }), true)!.props.disabled).toBe(true);
  });

  it('no website door: nothing', () => {
    expect(render(doors({ website: false }))).toBeNull();
  });

  it('a phone with the password door gets the link; with no auth block it gets the button', () => {
    const on = { ...FALLBACK_AUTH_CONFIG, password: true };
    expect(websiteDoorKind(selectDoors(on, 'ios', 'https://example.com'))).toBe('link');
    expect(websiteDoorKind(selectDoors(on, 'android', 'https://example.com'))).toBe('link');
    expect(websiteDoorKind(selectDoors(FALLBACK_AUTH_CONFIG, 'ios', 'https://example.com'))).toBe('button');
    // Web hides the door when the form works, and keeps it as the main button when there is no form.
    expect(websiteDoorKind(selectDoors(on, 'web', 'https://example.com'))).toBeNull();
    expect(websiteDoorKind(selectDoors(FALLBACK_AUTH_CONFIG, 'web', 'https://example.com'))).toBe('button');
  });
});

describe('showOrDivider', () => {
  it('only between the password form and social buttons', () => {
    expect(showOrDivider(doors({ password: true, providers: [] }))).toBe(false);
    expect(showOrDivider(doors({ password: true, providers: [{ id: 'google', label: 'Google' }] }))).toBe(true);
    expect(showOrDivider(doors({ password: false, providers: [{ id: 'google', label: 'Google' }] }))).toBe(false);
  });
});
