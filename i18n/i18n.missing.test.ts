/** createI18n without the optional expo-localization peer (not installed in the kit): boots in the fallback. */
import { createI18n, deviceLanguage } from './index';

it('boots in the fallback locale without expo-localization', () => {
  expect(deviceLanguage()).toBeNull();
  const { locale, t } = createI18n({ resources: { en: { a: 'A' }, es: { a: 'Á' } } });
  expect(locale).toBe('en');
  expect(t('a')).toBe('A');
});
