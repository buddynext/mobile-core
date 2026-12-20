/**
 * The product-agnostic `/app/config` reader.
 *
 * Every Wbcom plugin answers one shape at the top level of its config route:
 *
 *   { app_enabled, features, auth, time, links, config_version }
 *
 * plus two optional compatibility keys BuddyNext already sends (`contract_version`,
 * `min_app_version`) and an optional `disabled {code, message}` reason. A product whose
 * route has not shipped that shape yet (Learnomy wraps it in `data`, Eventonomy nests
 * `app.app_enabled`) supplies `unwrap(raw)` in its brand profile and returns the shape.
 * The reader itself never learns a product's quirks.
 *
 * Every key FAILS CLOSED: `app_enabled` is true only on `=== true`, a feature is on only
 * when its value is `true`, and a missing block reads as empty or null, never as "allowed".
 */

import type { PushRouteProfile } from '../push/registerPush';
import type { AppTime } from './configStore';

/** What the kit needs to know about the plugin an app talks to. */
export interface ProductProfile {
  /** The product's name as members see it, used in the gate copy ("BuddyNext", "Learnomy"). */
  name: string;
  /** REST namespace, e.g. "buddynext/v1". */
  namespace: string;
  /** Config route under `/wp-json`. Defaults to `/<namespace>/app/config`. */
  configPath?: string;
  /** Maps a raw body that is not yet the standard shape onto it. Throwing reads as "not this product". */
  unwrap?: (raw: unknown) => unknown;
  /** Highest `contract_version` this build reads. Checked only when the site sends one. */
  understoodContract?: number;
  /** The plugin's push-device route (1.9.0). Omit when the product has no push. */
  push?: PushRouteProfile;
}

/** The plugin's own reason for turning the app off, when it gives one. */
export interface DisabledReason {
  code: string;
  message: string;
}

/** `/app/config`, read into the one shape. `raw` is the unwrapped body for product-specific keys. */
export interface ProductConfig {
  app_enabled: boolean;
  features: Record<string, boolean>;
  auth: Record<string, unknown> | null;
  time: AppTime | null;
  links: Record<string, string>;
  config_version: string | number | null;
  disabled: DisabledReason | null;
  contract_version: number | null;
  min_app_version: string;
  raw: Record<string, unknown>;
}

const SHAPE_KEYS = ['app_enabled', 'features', 'auth'] as const;

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function pick<T>(source: unknown, keep: (v: unknown) => v is T): Record<string, T> {
  const out: Record<string, T> = {};
  if (isObject(source)) {
    for (const [key, value] of Object.entries(source)) {
      if (keep(value)) {
        out[key] = value;
      }
    }
  }
  return out;
}

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isString = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

function readTime(value: unknown): AppTime | null {
  if (!isObject(value)) {
    return null;
  }
  const offset = Number(value.gmt_offset);
  return {
    site_timezone: typeof value.site_timezone === 'string' ? value.site_timezone : '',
    gmt_offset: Number.isFinite(offset) ? offset : 0,
    server_utc: typeof value.server_utc === 'string' ? value.server_utc : '',
  };
}

function withServerUtc(time: AppTime | null, serverUtc?: string | null): AppTime | null {
  return time && serverUtc ? { ...time, server_utc: serverUtc } : time;
}

function readDisabled(value: unknown): DisabledReason | null {
  if (!isObject(value)) {
    return null;
  }
  const code = typeof value.code === 'string' ? value.code : '';
  const message = typeof value.message === 'string' ? value.message : '';
  return code || message ? { code, message } : null;
}

/** The full config URL for a site: `<site>/wp-json<configPath>`. */
export function productConfigPath(profile: ProductProfile): string {
  const path = profile.configPath ?? `/${profile.namespace.replace(/^\/+|\/+$/g, '')}/app/config`;
  return `/wp-json${path.startsWith('/') ? path : `/${path}`}`;
}

/**
 * Read a raw `/app/config` body into the one shape, or null when the body is not this
 * product's config at all (an HTML page, a WordPress `rest_no_route` error, a stranger's API).
 * A body counts as a config when it carries at least one of `app_enabled`, `features`, `auth`.
 *
 * The top level is read first: a body that already has `app_enabled` there is the standard
 * shape and `unwrap` is skipped, so a plugin that moves to the shape needs no app release.
 *
 * `serverUtc` replaces `time.server_utc` when given: on a 304 the kept body's `server_utc`
 * is stale (plugins leave it out of the ETag), so the caller passes the HTTP `Date` header.
 */
export function readProductConfig(raw: unknown, profile: ProductProfile, serverUtc?: string | null): ProductConfig | null {
  let body: unknown = raw;
  if (profile.unwrap && !(isObject(raw) && 'app_enabled' in raw)) {
    try {
      body = profile.unwrap(raw);
    } catch {
      return null;
    }
  }
  if (!isObject(body) || !SHAPE_KEYS.some((key) => key in body)) {
    return null;
  }
  const version = body.config_version;
  return {
    app_enabled: body.app_enabled === true,
    features: pick(body.features, isBool),
    auth: isObject(body.auth) ? body.auth : null,
    time: withServerUtc(readTime(body.time), serverUtc),
    links: pick(body.links, isString),
    config_version:
      typeof version === 'number' || (typeof version === 'string' && version !== '') ? version : null,
    disabled: readDisabled(body.disabled),
    contract_version: typeof body.contract_version === 'number' ? body.contract_version : null,
    min_app_version: typeof body.min_app_version === 'string' ? body.min_app_version : '',
    raw: body,
  };
}
