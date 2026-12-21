/**
 * `@buddynext/mobile-core/i18n` (1.11.0): one i18n runtime for every Wbcom app, lifted from
 * the BuddyNext app so the apps stop carrying their own copy.
 *
 * The app hands over its bundled catalogs; the kit owns the rest: the i18next instance, the
 * device locale (expo-localization, matched to the locales the app ships), owner string
 * overlays, the RTL flag, and routing the kit's own UI strings (uiStrings) through the same
 * `t()`. Precedence for any key: overlay (brand, then site) > the locale's catalog > fallback.
 *
 * Plurals use `Intl.PluralRules`. On Hermes builds without it, import `intl-pluralrules`
 * once at the app entry; the kit does not ship the polyfill.
 */

import i18next, { type i18n as I18nInstance, type TFunction } from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';

import { setUiStrings, setUiLocale, setUiPlural, getUiStrings, type UiStrings } from '../ui/uiStrings';
import { documentDirection, resolveIsRTL } from '../ui/direction';

/** A nested catalog, e.g. `{ feed: { home: 'Home' } }`. */
export type Catalog = Record<string, unknown>;

/** A flat, dot-keyed string map, e.g. `{ 'feed.home': 'Inicio' }`. */
export type FlatStrings = Record<string, string>;

export interface CreateI18nOptions {
  /** The app's bundled catalogs per locale. The fallback locale's catalog is the canonical key set. */
  resources: Record<string, Catalog>;
  /** The locale every missing key falls back to. Default `'en'`. */
  fallback?: string;
  /** Owner copy per locale (flat dot keys), applied over the catalogs at boot and kept across `resetOverlays()`. */
  brandOverrides?: Record<string, FlatStrings>;
  /**
   * Namespaces (first key segment) a runtime `applyOverlay()` may change. Omit to allow every
   * key. List only post-sign-in content so one site can never rewrite login or picker copy.
   */
  overlayNamespaces?: readonly string[];
  /** The catalog key for each kit UI string. Default `ui.<key>`; keys the catalog lacks keep the kit's English. */
  uiStringKey?: (key: keyof UiStrings) => string;
}

export interface I18nRuntime {
  i18n: I18nInstance;
  t: TFunction;
  /** `t` for components: re-renders on a language change or an overlay. */
  useT: () => TFunction;
  /** The active locale. */
  readonly locale: string;
  /** True when the layout is right-to-left: I18nManager on native, the locale or document direction on web. The kit never forces a restart. */
  readonly isRTL: boolean;
  /** Overlay a site's flat translations for a locale; keys outside `overlayNamespaces` are dropped. */
  applyOverlay: (locale: string, map: FlatStrings) => void;
  /** Drop every runtime overlay: back to the catalogs plus brand overrides. Call on every site change. */
  resetOverlays: () => void;
  /** A locale's bundled catalog, flattened. Default: the fallback locale. */
  flatCatalog: (locale?: string) => FlatStrings;
}

interface LocalizationModule {
  getLocales?: () => { languageTag?: string; languageCode?: string | null }[];
}

interface I18nManagerModule {
  I18nManager?: { isRTL?: boolean };
  Platform?: { OS?: string };
}

function load<T>(name: 'expo-localization' | 'react-native'): T | null {
  // Optional peers: required lazily so an app or a node test without them still runs.
  if (name === 'expo-localization') {
    try {
      return require('expo-localization') as T;
    } catch {
      return null;
    }
  }
  try {
    return require('react-native') as T;
  } catch {
    return null;
  }
}

/** The device's preferred locale tags, most preferred first (e.g. `['pt-BR', 'pt']`). Empty without expo-localization. */
export function deviceLocales(): string[] {
  try {
    const locales = load<LocalizationModule>('expo-localization')?.getLocales?.() ?? [];
    return locales.flatMap((l) => [l.languageTag, l.languageCode].filter((tag): tag is string => !!tag));
  } catch {
    return [];
  }
}

/** The device's primary language code (e.g. `'es'`), or `null` when unknown. */
export function deviceLanguage(): string | null {
  try {
    return load<LocalizationModule>('expo-localization')?.getLocales?.()[0]?.languageCode ?? null;
  } catch {
    return null;
  }
}

/** The first device locale the app ships (exact tag, then its language), else `fallback`. */
export function pickLocale(device: readonly string[], shipped: readonly string[], fallback: string): string {
  for (const tag of device) {
    const hit = shipped.find((s) => s.toLowerCase() === tag.toLowerCase()) ?? shipped.find((s) => s.toLowerCase() === tag.split('-')[0]?.toLowerCase());
    if (hit) {
      return hit;
    }
  }
  return fallback;
}

/** Flatten a nested catalog to dot keys. */
export function flattenCatalog(obj: Catalog, prefix = ''): FlatStrings {
  const out: FlatStrings = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') {
      Object.assign(out, flattenCatalog(v as Catalog, key));
    } else if (typeof v === 'string') {
      out[key] = v;
    }
  }
  return out;
}

const UNSAFE_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

/** A dot key is safe to walk when no segment is empty or a prototype path (overlays are site data). */
function safeKey(dotKey: string): boolean {
  return dotKey.split('.').every((segment) => segment.length > 0 && !UNSAFE_SEGMENTS.has(segment));
}

function unflatten(map: FlatStrings): Catalog {
  const root: Catalog = Object.create(null) as Catalog;
  for (const [dotKey, value] of Object.entries(map)) {
    if (typeof value !== 'string' || !safeKey(dotKey)) {
      continue;
    }
    const parts = dotKey.split('.');
    const leaf = parts.pop() as string;
    let node = root;
    for (const segment of parts) {
      const child = Object.prototype.hasOwnProperty.call(node, segment) ? node[segment] : undefined;
      if (typeof child !== 'object' || child === null) {
        node[segment] = Object.create(null) as Catalog;
      }
      node = node[segment] as Catalog;
    }
    node[leaf] = value;
  }
  return root;
}

// i18next deep-merges overlays INTO the stored object, so it must never hold the app's module.
const copy = (catalog: Catalog): Catalog => JSON.parse(JSON.stringify(catalog)) as Catalog;

const KIT_DEFAULTS = getUiStrings();

export function createI18n(options: CreateI18nOptions): I18nRuntime {
  const { resources, brandOverrides = {}, overlayNamespaces, uiStringKey = (key) => `ui.${key}` } = options;
  const fallback = options.fallback ?? 'en';
  const allowed = overlayNamespaces ? new Set(overlayNamespaces) : null;
  const instance = i18next.createInstance();

  void instance.use(initReactI18next).init({
    resources: Object.fromEntries(Object.entries(resources).map(([lng, catalog]) => [lng, { translation: copy(catalog) }])),
    lng: pickLocale(deviceLocales(), Object.keys(resources), fallback),
    fallbackLng: fallback,
    // Bundled resources: init synchronously so the first render is already localized.
    initImmediate: false,
    returnNull: false,
    // React Native escapes text itself; i18next HTML-escaping would corrupt strings.
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  });

  const merge = (locale: string, map: FlatStrings): void => {
    instance.addResourceBundle(locale, 'translation', unflatten(map), true, true);
  };

  // Every kit string the catalog has goes through t(); the rest keep the kit's English.
  const syncUiStrings = (): void => {
    const strings: Partial<UiStrings> = {};
    for (const key of Object.keys(KIT_DEFAULTS) as (keyof UiStrings)[]) {
      const catalogKey = uiStringKey(key);
      strings[key] = instance.exists(catalogKey) ? instance.t(catalogKey) : KIT_DEFAULTS[key];
    }
    setUiStrings(strings);
    setUiLocale(instance.language || fallback);
  };

  // Count-aware lookup for the kit's plural strings (`ui.timeMinutes_one` / `_other`).
  setUiPlural((key, count) => {
    const catalogKey = uiStringKey(key);
    return instance.exists(catalogKey, { count }) ? instance.t(catalogKey, { count }) : undefined;
  });

  const resetOverlays = (): void => {
    for (const lng of Object.keys(instance.store.data)) {
      instance.removeResourceBundle(lng, 'translation');
    }
    for (const [lng, catalog] of Object.entries(resources)) {
      instance.addResourceBundle(lng, 'translation', copy(catalog), true, true);
    }
    for (const [lng, map] of Object.entries(brandOverrides)) {
      merge(lng, map);
    }
    syncUiStrings();
  };

  for (const [lng, map] of Object.entries(brandOverrides)) {
    merge(lng, map);
  }
  syncUiStrings();
  instance.on('languageChanged', syncUiStrings);

  return {
    i18n: instance,
    t: instance.t.bind(instance) as TFunction,
    useT: () => useTranslation(undefined, { i18n: instance }).t as TFunction,
    get locale() {
      return instance.language;
    },
    get isRTL() {
      const rn = load<I18nManagerModule>('react-native');
      // Web: react-native-web's I18nManager.isRTL is always false, so the locale decides.
      return resolveIsRTL({
        os: rn?.Platform?.OS ?? 'web',
        nativeIsRTL: rn?.I18nManager?.isRTL ?? instance.dir() === 'rtl',
        contextDirection: instance.dir(),
        documentDir: documentDirection(),
      });
    },
    applyOverlay(locale, map) {
      if (!locale || !map) {
        return;
      }
      const kept = Object.fromEntries(
        Object.entries(map).filter(([key]) => {
          const dot = key.indexOf('.');
          return typeof map[key] === 'string' && safeKey(key) && (!allowed || (dot > 0 && allowed.has(key.slice(0, dot))));
        })
      );
      if (Object.keys(kept).length === 0) {
        return;
      }
      merge(locale, kept);
      syncUiStrings();
    },
    resetOverlays,
    flatCatalog: (locale = fallback) => flattenCatalog(resources[locale] ?? {}),
  };
}
