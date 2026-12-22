/**
 * The product-agnostic app gate: fetch `/app/config` for any Wbcom product, decide whether
 * the app may run, and say why not in words a member can act on.
 *
 * Same rules as the BuddyNext gate (`appGate.ts`), which stays exported unchanged:
 *   - order: reachable -> this product -> contract -> version -> `app_enabled`;
 *   - `app_enabled` fails closed, `min_app_version` fails open;
 *   - never persisted, re-decided on every cold start and resume.
 *
 * The one behaviour this adds on purpose: a network failure is `unreachable` (retry), and
 * can never read as "the app is turned off". Only a body the server actually sent can
 * close the app for licence or owner reasons.
 */

import axios, { type AxiosInstance } from 'axios';

import { conditionalGet, createConditionalCache, type ConditionalCache } from '../api/conditional';
import { normalizeSiteUrl } from '../api/siteKey';
import {
  productConfigPath,
  readProductConfig,
  type DisabledReason,
  type ProductConfig,
  type ProductProfile,
} from '../config/productConfig';
import { meetsMinimum } from './semver';

export type ProductGateReason =
  /** Offline, timeout, DNS, TLS or a 5xx: try again. */
  | 'unreachable'
  /** The site answered, but not with this product's app config. */
  | 'wrong-site'
  | 'contract-too-new'
  | 'app-too-old'
  /** The site answered and the app is off: Pro inactive, licence lapsed, or the owner's switch. */
  | 'app-disabled';

export type ProductGateStatus =
  | { ok: true; config: ProductConfig }
  | { ok: false; reason: ProductGateReason; disabled?: DisabledReason | null; minAppVersion?: string };

/** What the fetch hands the gate. `status` lets a 404 read as wrong-site, not offline. */
export type ProductConfigFetch =
  /** `serverError`: the host answered with a 5xx (it exists but is failing), not a network failure. */
  | { reachable: false; serverError?: boolean }
  /** `serverUtc`: the HTTP Date of a 304, the only fresh server clock a kept body has. */
  | { reachable: true; status: number; body: unknown; serverUtc?: string | null };

export interface FetchProductConfigOptions {
  /** Injectable for tests; defaults to a fresh axios instance that never throws on status. */
  client?: AxiosInstance;
  timeoutMs?: number;
  /** ETag memory. Defaults to one shared in-process cache; never written to disk. */
  cache?: ConditionalCache;
}

const BOOTSTRAP_TIMEOUT_MS = 12_000;
const SERVER_ERROR_FLOOR = 500;
const sharedCache = createConditionalCache();

/** Drop remembered config ETags, e.g. on a site switch. */
export function clearProductConfigCache(): void {
  sharedCache.clear();
}

/** GET the product's config with If-None-Match. Never throws. */
export async function fetchProductConfig(
  siteUrl: string,
  profile: ProductProfile,
  { client, timeoutMs = BOOTSTRAP_TIMEOUT_MS, cache = sharedCache }: FetchProductConfigOptions = {}
): Promise<ProductConfigFetch> {
  const http =
    client ??
    axios.create({
      timeout: timeoutMs,
      headers: { Accept: 'application/json' },
      validateStatus: () => true,
    });
  const result = await conditionalGet(http, `${normalizeSiteUrl(siteUrl)}${productConfigPath(profile)}`, cache);
  // 429: a busy or rate-limited site has said nothing about the app, so it must not lock a member out.
  if (!result.ok || result.status === 429 || result.status >= SERVER_ERROR_FLOOR) {
    return result.ok ? { reachable: false, serverError: true } : { reachable: false };
  }
  return {
    reachable: true,
    status: result.status,
    body: result.body,
    serverUtc: result.revalidated ? result.date : null,
  };
}

export interface ProductGateParams {
  /** This build's version, e.g. from expo-constants. */
  appVersion: string;
}

export function evaluateProductGate(
  fetched: ProductConfigFetch,
  profile: ProductProfile,
  { appVersion }: ProductGateParams
): ProductGateStatus {
  if (!fetched.reachable) {
    return { ok: false, reason: 'unreachable' };
  }
  const config = fetched.status < 400 ? readProductConfig(fetched.body, profile, fetched.serverUtc) : null;
  if (!config) {
    return { ok: false, reason: 'wrong-site' };
  }
  if (
    config.contract_version !== null &&
    profile.understoodContract !== undefined &&
    config.contract_version > profile.understoodContract
  ) {
    return { ok: false, reason: 'contract-too-new' };
  }
  if (!meetsMinimum(appVersion, config.min_app_version)) {
    return { ok: false, reason: 'app-too-old', minAppVersion: config.min_app_version };
  }
  if (!config.app_enabled) {
    return { ok: false, reason: 'app-disabled', disabled: config.disabled };
  }
  return { ok: true, config };
}

/** Fetch, then gate: what a cold start and a resume both call. Use the result, then drop it. */
export async function bootstrapProductGate(
  siteUrl: string,
  profile: ProductProfile,
  params: ProductGateParams,
  options?: FetchProductConfigOptions
): Promise<ProductGateStatus> {
  return evaluateProductGate(await fetchProductConfig(siteUrl, profile, options), profile, params);
}
