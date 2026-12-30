/**
 * Brand profiles: one codebase, many store apps (APP-SKELETON section 3).
 *
 * Plain CommonJS on purpose. `app.config.ts` runs in Node at build time, and Expo transpiles
 * only that one file: a `.ts` import from node_modules would fail there. Types: `index.d.ts`.
 *
 *   // app.config.ts
 *   const { resolveBrand, brandExpoConfig } = require('@buddynext/mobile-core/brand');
 *   const brand = resolveBrand(process.env, { default: require('./brand/default') });
 *   export default ({ config }) => brandExpoConfig(brand, config);
 */

'use strict';

const SCHEME = /^[a-z][a-z0-9+.-]*$/;
const BUNDLE_ID = /^[A-Za-z][A-Za-z0-9-]*(\.[A-Za-z][A-Za-z0-9-]*)+$/;
const ANDROID_PACKAGE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function fail(id, field, problem) {
  throw new Error(`Brand profile "${id}": ${field} ${problem}`);
}

function requireText(profile, id, field) {
  const value = field.split('.').reduce((obj, key) => (obj == null ? obj : obj[key]), profile);
  if (typeof value !== 'string' || value.trim() === '') {
    fail(id, field, 'is required');
  }
  return value;
}

function checkPath(id, field, value) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(id, field, 'must be a path to an image, e.g. ./brand/acme/icon.png');
  }
}

function checkHex(id, field, value) {
  if (value !== undefined && !HEX.test(value)) {
    fail(id, field, `"${value}" must be a hex colour such as #7C3AED`);
  }
}

/** icon, adaptiveIcon and splash: the per-brand assets app.config writes into the Expo config. */
function checkAssets(profile, id) {
  if (profile.icon !== undefined) {
    checkPath(id, 'icon', profile.icon);
  }
  if (profile.adaptiveIcon !== undefined) {
    checkPath(id, 'adaptiveIcon.foregroundImage', (profile.adaptiveIcon || {}).foregroundImage);
    checkHex(id, 'adaptiveIcon.backgroundColor', profile.adaptiveIcon.backgroundColor);
    if (profile.adaptiveIcon.monochromeImage !== undefined) {
      checkPath(id, 'adaptiveIcon.monochromeImage', profile.adaptiveIcon.monochromeImage);
    }
  }
  if (profile.splash !== undefined) {
    checkPath(id, 'splash.image', (profile.splash || {}).image);
    checkHex(id, 'splash.backgroundColor', profile.splash.backgroundColor);
    const width = profile.splash.imageWidth;
    if (width !== undefined && !(typeof width === 'number' && width > 0)) {
      fail(id, 'splash.imageWidth', 'must be a positive number');
    }
  }
}

/** Write the brand's splash into the `expo-splash-screen` plugin entry, keeping its other options. */
function withSplash(plugins, splash) {
  const list = Array.isArray(plugins) ? plugins : [];
  const NAME = 'expo-splash-screen';
  const opts = { image: splash.image };
  if (splash.backgroundColor) opts.backgroundColor = splash.backgroundColor;
  if (splash.imageWidth) opts.imageWidth = splash.imageWidth;
  let found = false;
  const next = list.map((entry) => {
    const name = Array.isArray(entry) ? entry[0] : entry;
    if (name !== NAME) return entry;
    found = true;
    return [NAME, { ...(Array.isArray(entry) && entry[1] ? entry[1] : {}), ...opts }];
  });
  return found ? next : [...next, [NAME, { resizeMode: 'contain', ...opts }]];
}

/** Dark mode's page colour (theme/semantic.ts `bg`): the splash in dark mode sits on it, as the app does next. */
const DARK_BG = '#0B0F19';

/**
 * The native places that show the app's mark, the same in every app (owner, 2026-12-30): the splash shows the mark
 * 200 wide on white, and in dark mode the same mark on the dark page colour; Android's notification icon is the
 * monochrome mark, tinted with the accent. Reads what the config already holds (app.json or a brand profile), so a
 * white-label build's own marks follow everywhere and no default-brand picture is left behind.
 */
function withNativeMarks(config, accent) {
  const NAMES = ['expo-splash-screen', 'expo-notifications'];
  const list = Array.isArray(config.plugins) ? config.plugins : [];
  const mono = config.android && config.android.adaptiveIcon && config.android.adaptiveIcon.monochromeImage;
  const plugins = list.map((entry) => {
    const name = Array.isArray(entry) ? entry[0] : entry;
    if (!NAMES.includes(name)) return entry;
    const opts = Array.isArray(entry) && entry[1] ? entry[1] : {};
    if (name === 'expo-splash-screen') {
      if (!opts.image) return entry;
      return [name, { ...opts, imageWidth: opts.imageWidth || 200, backgroundColor: opts.backgroundColor || '#FFFFFF', dark: { image: opts.image, backgroundColor: DARK_BG } }];
    }
    // No monochrome mark: no icon, so a white-label build never keeps app.json's default one.
    const { icon: _default, ...rest } = opts;
    return [name, { ...rest, ...(mono ? { icon: mono } : {}), ...(accent ? { color: accent } : {}) }];
  });
  return { ...config, plugins };
}

/** The reasons the phone shows for a permission name the app: put this brand's name in them. */
function withName(value, from, to) {
  if (!from || from === to || !value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => withName(v, from, to));
  return Object.fromEntries(
    Object.entries(value).map(([key, v]) => [key, typeof v === 'string' && /(Permission|UsageDescription)$/.test(key) ? v.split(from).join(to) : withName(v, from, to)])
  );
}

/** Validate a brand profile and return it unchanged. Throws an Error naming the field. */
function defineBrand(profile) {
  const id = profile && typeof profile.id === 'string' && profile.id ? profile.id : '(no id)';
  if (!profile || typeof profile !== 'object') {
    throw new Error('Brand profile must be an object');
  }
  for (const field of ['id', 'name', 'slug', 'scheme', 'bundleId', 'product.name', 'product.namespace']) {
    requireText(profile, id, field);
  }
  if (!SCHEME.test(profile.scheme)) {
    fail(id, 'scheme', `"${profile.scheme}" must be lower case, start with a letter, and use only a-z 0-9 + . -`);
  }
  if (!BUNDLE_ID.test(profile.bundleId)) {
    fail(id, 'bundleId', `"${profile.bundleId}" must be reverse-DNS, e.g. com.example.app`);
  }
  if (profile.androidPackage !== undefined && !ANDROID_PACKAGE.test(profile.androidPackage)) {
    fail(id, 'androidPackage', `"${profile.androidPackage}" must be lower-case reverse-DNS, e.g. com.example.app`);
  }
  if (profile.accent !== undefined && !HEX.test(profile.accent)) {
    fail(id, 'accent', `"${profile.accent}" must be a hex colour such as #7C3AED`);
  }
  checkAssets(profile, id);
  if (profile.product.unwrap !== undefined && typeof profile.product.unwrap !== 'function') {
    fail(id, 'product.unwrap', 'must be a function');
  }
  if (profile.lockedSiteUrl !== undefined) {
    let url = null;
    try {
      url = new URL(profile.lockedSiteUrl);
    } catch (e) {
      url = null;
    }
    if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) {
      fail(id, 'lockedSiteUrl', `"${profile.lockedSiteUrl}" must be an http(s) URL`);
    }
  }
  if (profile.modules !== undefined) {
    if (!Array.isArray(profile.modules)) {
      fail(id, 'modules', 'must be a list of module ids');
    }
    const seen = new Set();
    for (const mod of profile.modules) {
      if (typeof mod !== 'string' || mod === '') {
        fail(id, 'modules', 'must hold only non-empty module ids');
      }
      if (seen.has(mod)) {
        fail(id, 'modules', `lists "${mod}" twice`);
      }
      seen.add(mod);
    }
  }
  return profile;
}

/**
 * Pick the profile named by `env.APP_BRAND` (set it per EAS build profile in eas.json),
 * else `default`, and validate it. Throws naming the profile when it does not exist.
 */
function resolveBrand(env, profiles) {
  const name = (env && env.APP_BRAND) || 'default';
  if (!profiles || !Object.prototype.hasOwnProperty.call(profiles, name)) {
    const known = Object.keys(profiles || {}).join(', ') || 'none';
    throw new Error(`Unknown brand profile "${name}" (APP_BRAND). Known profiles: ${known}`);
  }
  return defineBrand(profiles[name]);
}

/**
 * Lay a brand's identity (and its icon, adaptive icon and splash when set) over the base Expo
 * config (app.json), leaving every other key alone. app.json's `name` inside a permission text
 * becomes the brand's name.
 */
function brandExpoConfig(brand, base) {
  const config = base || {};
  const plugins = withName(config.plugins, config.name, brand.name);
  const android = { ...(config.android || {}), package: brand.androidPackage || brand.bundleId };
  if (brand.adaptiveIcon) {
    android.adaptiveIcon = { ...brand.adaptiveIcon };
  }
  return withNativeMarks({
    ...config,
    name: brand.name,
    slug: brand.slug,
    scheme: brand.scheme,
    ...(brand.icon ? { icon: brand.icon } : {}),
    ios: { ...withName(config.ios || {}, config.name, brand.name), bundleIdentifier: brand.bundleId },
    android,
    ...(brand.splash ? { plugins: withSplash(plugins, brand.splash) } : plugins ? { plugins } : {}),
    extra: { ...(config.extra || {}), brand: brand.id },
  }, brand.accent);
}

module.exports = { defineBrand, resolveBrand, brandExpoConfig, withNativeMarks };
