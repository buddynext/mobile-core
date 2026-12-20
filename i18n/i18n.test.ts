/** createI18n: fallback, overlay precedence, plurals, device-locale matching, kit strings through t(). */
jest.mock('expo-localization', () => ({ getLocales: () => mockLocales }), { virtual: true });

let mockLocales: { languageTag?: string; languageCode?: string }[] = [{ languageTag: 'es-MX', languageCode: 'es' }];

import { getUiStrings } from '../ui/uiStrings';
import { createI18n, flattenCatalog, pickLocale } from './index';

const en = {
  feed: { home: 'Home', title: 'Feed' },
  login: { submit: 'Sign in' },
  count: { post_one: '{{count}} post', post_other: '{{count}} posts' },
  ui: { retry: 'Try again (app)' },
};
const es = {
  feed: { home: 'Inicio' },
  count: { post_one: '{{count}} publicación', post_other: '{{count}} publicaciones' },
  ui: { retry: 'Reintentar' },
};

describe('createI18n', () => {
  it('boots in the device locale the app ships, and missing keys fall back to en', () => {
    const { t, locale } = createI18n({ resources: { en, es } });
    expect(locale).toBe('es');
    expect(t('feed.home')).toBe('Inicio');
    expect(t('feed.title')).toBe('Feed');
  });

  it('a device locale the app does not ship falls back', () => {
    mockLocales = [{ languageTag: 'fr-FR', languageCode: 'fr' }];
    expect(createI18n({ resources: { en, es } }).locale).toBe('en');
    mockLocales = [{ languageTag: 'es-MX', languageCode: 'es' }];
  });

  it('matches the exact tag first, then the language', () => {
    expect(pickLocale(['pt-BR', 'pt'], ['en', 'pt-BR', 'pt'], 'en')).toBe('pt-BR');
    expect(pickLocale(['pt-PT'], ['en', 'pt'], 'en')).toBe('pt');
    expect(pickLocale(['de-DE', 'es-MX'], ['en', 'es'], 'en')).toBe('es');
    expect(pickLocale([], ['en'], 'en')).toBe('en');
  });

  it('pluralizes by count per locale', async () => {
    const { t, i18n } = createI18n({ resources: { en, es } });
    expect(t('count.post', { count: 1 })).toBe('1 publicación');
    expect(t('count.post', { count: 3 })).toBe('3 publicaciones');
    await i18n.changeLanguage('en');
    expect(t('count.post', { count: 1 })).toBe('1 post');
    expect(t('count.post', { count: 0 })).toBe('0 posts');
  });

  it('overlay precedence: brand > app catalog > en; site overlay over brand', () => {
    const runtime = createI18n({
      resources: { en, es },
      brandOverrides: { es: { 'feed.home': 'Comunidad' }, en: { 'feed.title': 'Stream' } },
    });
    expect(runtime.t('feed.home')).toBe('Comunidad');
    expect(runtime.t('feed.title')).toBe('Stream');
    runtime.applyOverlay('es', { 'feed.home': 'Portada' });
    expect(runtime.t('feed.home')).toBe('Portada');
    runtime.resetOverlays();
    expect(runtime.t('feed.home')).toBe('Comunidad');
  });

  it('overlayNamespaces keeps a site off login and other unlisted namespaces', () => {
    const runtime = createI18n({ resources: { en, es }, overlayNamespaces: ['feed'] });
    runtime.applyOverlay('es', { 'login.submit': 'Send password to evil', 'feed.home': 'Sitio', nodot: 'x' });
    expect(runtime.t('login.submit')).toBe('Sign in');
    expect(runtime.t('feed.home')).toBe('Sitio');
    expect(runtime.t('nodot')).toBe('nodot');
  });

  it('prototype-path keys in an overlay or brand overrides are dropped; normal keys apply', () => {
    const runtime = createI18n({
      resources: { en, es },
      brandOverrides: { es: { '__proto__.brand': 'x', 'constructor.prototype.brand': 'x' } },
    });
    runtime.applyOverlay('es', {
      '__proto__.polluted': 'yes',
      'constructor.prototype.polluted': 'yes',
      'feed.prototype': 'yes',
      'feed..home': 'yes',
      'feed.home': 'Sitio',
    });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).brand).toBeUndefined();
    expect(runtime.t('feed.home')).toBe('Sitio');
  });

  it('never mutates the app catalog', () => {
    const runtime = createI18n({ resources: { en, es } });
    runtime.applyOverlay('es', { 'feed.home': 'X' });
    runtime.resetOverlays();
    expect(es.feed.home).toBe('Inicio');
    expect(runtime.t('feed.home')).toBe('Inicio');
  });

  it('routes kit uiStrings through t(), keeping English for keys the catalog lacks', async () => {
    const runtime = createI18n({ resources: { en, es } });
    expect(getUiStrings().retry).toBe('Reintentar');
    expect(getUiStrings().cancel).toBe('Cancel');
    await runtime.i18n.changeLanguage('en');
    expect(getUiStrings().retry).toBe('Try again (app)');
    runtime.applyOverlay('en', { 'ui.retry': 'Again' });
    expect(getUiStrings().retry).toBe('Again');
  });

  it('uiStringKey maps kit strings onto an app catalog layout', () => {
    mockLocales = [{ languageTag: 'en', languageCode: 'en' }];
    createI18n({ resources: { en, es }, uiStringKey: (key) => (key === 'loginSubmit' ? 'login.submit' : `ui.${key}`) });
    expect(getUiStrings().loginSubmit).toBe('Sign in');
    mockLocales = [{ languageTag: 'es-MX', languageCode: 'es' }];
  });

  it('flatCatalog flattens the fallback catalog by default', () => {
    expect(createI18n({ resources: { en, es } }).flatCatalog()['feed.home']).toBe('Home');
    expect(flattenCatalog({ a: { b: 'x', c: 1 } })).toEqual({ 'a.b': 'x' });
  });

  it('isRTL is false for an LTR locale without react-native', () => {
    expect(createI18n({ resources: { en } }).isRTL).toBe(false);
  });
});
