/**
 * 1.13.1: on web react-native-web's I18nManager.isRTL is always false, so the direction must
 * come from the locale context / document. These fail on the old `I18nManager.isRTL` code.
 */
import { resolveIsRTL } from './direction';

const mockRN = { Platform: { OS: 'web' }, I18nManager: { isRTL: false }, ctx: { direction: 'rtl' }, View: 'View' };
jest.mock('react-native', () => ({
  get Platform() { return mockRN.Platform; },
  get I18nManager() { return mockRN.I18nManager; },
  useLocaleContext: () => mockRN.ctx,
  View: 'View',
}));

import { DirectionalIcon } from './DirectionalIcon';
import { useIsRTL } from './useIsRTL';

const flip = () => (DirectionalIcon({ children: null }) as unknown as { props: { style: unknown } }).props.style;

describe('resolveIsRTL', () => {
  it('native follows I18nManager only', () => {
    expect(resolveIsRTL({ os: 'ios', nativeIsRTL: true, contextDirection: 'ltr' })).toBe(true);
    expect(resolveIsRTL({ os: 'android', nativeIsRTL: false, documentDir: 'rtl' })).toBe(false);
  });
  it('web follows the locale context or the document, never I18nManager', () => {
    expect(resolveIsRTL({ os: 'web', nativeIsRTL: false, contextDirection: 'rtl' })).toBe(true);
    expect(resolveIsRTL({ os: 'web', nativeIsRTL: false, contextDirection: 'ltr', documentDir: 'rtl' })).toBe(true);
    expect(resolveIsRTL({ os: 'web', nativeIsRTL: true, contextDirection: 'ltr' })).toBe(false);
  });
});

describe('useIsRTL / DirectionalIcon on web', () => {
  afterEach(() => {
    mockRN.Platform.OS = 'web';
    mockRN.ctx = { direction: 'rtl' };
    delete (globalThis as { document?: unknown }).document;
  });
  it('mirrors under dir=rtl even though I18nManager.isRTL is false', () => {
    expect(useIsRTL()).toBe(true);
    expect(flip()).toEqual({ transform: [{ scaleX: -1 }] });
  });
  it('falls back to document.dir', () => {
    mockRN.ctx = { direction: 'ltr' };
    (globalThis as { document?: unknown }).document = { documentElement: { dir: 'rtl' } };
    expect(useIsRTL()).toBe(true);
  });
  it('does not mirror in LTR', () => {
    mockRN.ctx = { direction: 'ltr' };
    expect(flip()).toEqual({ transform: [{ scaleX: 1 }] });
  });
  it('native keeps I18nManager.isRTL', () => {
    mockRN.Platform.OS = 'ios';
    mockRN.I18nManager.isRTL = true;
    expect(useIsRTL()).toBe(true);
    mockRN.I18nManager.isRTL = false;
    expect(useIsRTL()).toBe(false);
  });
});
