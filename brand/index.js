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

/** Lay a brand's identity over the base Expo config (app.json), leaving every other key alone. */
function brandExpoConfig(brand, base) {
  const config = base || {};
  return {
    ...config,
    name: brand.name,
    slug: brand.slug,
    scheme: brand.scheme,
    ios: { ...(config.ios || {}), bundleIdentifier: brand.bundleId },
    android: { ...(config.android || {}), package: brand.androidPackage || brand.bundleId },
    extra: { ...(config.extra || {}), brand: brand.id },
  };
}

module.exports = { defineBrand, resolveBrand, brandExpoConfig };
