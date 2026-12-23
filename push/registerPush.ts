/**
 * Push device registration (1.9.0, K9-1). Node-safe: the token itself comes from
 * `@buddynext/mobile-core/push` (expo-notifications); this file only talks to the plugin.
 *
 * The route is the product's, from the brand profile (`product.push`), never written here:
 * BuddyNext `POST /buddynext-pro/v1/me/push-tokens`, Listora `/listora/v1/me/push-tokens`,
 * Career Board `/wcb/v1/push/register-device` with field `expo_push_token`, Sell Services
 * `/auth/devices`. The body carries the app's own `app_id` so a member with two of our apps
 * is pushed once per app.
 *
 * The id the plugin returns is kept per site (in `storage` when given, so it survives a
 * relaunch) and the `unregisterPush` cleanup deletes it on sign-out and site removal, with
 * the member's captured header. A token that changes is registered again and the old row
 * deleted.
 */

import axios, { type AxiosInstance } from 'axios';

import { normalizeSiteUrl, siteKey } from '../api/siteKey';
import { REMOTE_TIMEOUT_MS, type CleanupContext, type SignOutCleanup } from '../session/cleanup';
import { getAuthHeader, getCredentialSiteUrl, sessionStore } from '../session/sessionStore';
import type { KeyValueStorage } from '../storage/keyValueStorage';

/** The product's push-device route, from `brand.product.push`. Paths are under `/wp-json`. */
export interface PushRouteProfile {
  /** Registration route, POSTed, e.g. `/buddynext-pro/v1/me/push-tokens`. */
  path: string;
  /** Body field for the token. Defaults to `token`. */
  tokenField?: string;
  /** Removal route with `{id}`, sent as DELETE, e.g. `/buddynext-pro/v1/me/push-tokens/{id}`. Omit when the plugin has none. */
  unregisterPath?: string;
}

export interface PushRegistrationInput {
  token: string;
  /**
   * The app's NAME from its brand profile ('buddynext', 'mediaverse', 'learnomy'), so two of our
   * apps on one phone are two devices. Never a per-install id. Sent `sanitize_key`-style: lowercase
   * `a-z0-9_-`, at most 36 characters.
   */
  app_id: string;
  platform: 'ios' | 'android';
  /** Optional: plugins use the member's WordPress locale for push text. */
  locale?: string;
}

/** `sanitize_key`-style app name: lowercase `a-z0-9_-`, at most 36 characters. */
export function pushAppId(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 36);
}

/** The request for one registration. Pure. */
export function buildRegistration(push: PushRouteProfile, input: PushRegistrationInput): { path: string; body: Record<string, string> } {
  const body: Record<string, string> = {
    [push.tokenField || 'token']: input.token,
    app_id: pushAppId(input.app_id),
    platform: input.platform,
  };
  if (input.locale) {
    body.locale = input.locale;
  }
  return { path: push.path, body };
}

interface Device {
  id: string;
  token: string;
  siteUrl: string;
  /** The login of the member who registered it: only that member's header may delete it. */
  member: string;
  unregisterPath?: string;
}

const STORAGE_KEY = 'kit.push.devices';
/** The live registration per site. */
const devices = new Map<string, Device>();
/** Rows sign-out or a member change could not delete yet, keyed by site + id. Never overwritten. */
const pending = new Map<string, Device>();
/** Sign-out removals still waiting for the site, by site. */
const removing = new Map<string, Promise<void>>();
let deviceStorage: KeyValueStorage | null = null;
let loaded = false;

const pendingKey = (device: Device) => `${siteKey(device.siteUrl)}#${device.id}`;
const isDevice = (d: unknown): d is Device =>
  !!d && typeof (d as Device).id === 'string' && typeof (d as Device).siteUrl === 'string' && typeof (d as Device).member === 'string';

async function load(): Promise<void> {
  if (loaded || !deviceStorage) {
    return;
  }
  loaded = true;
  try {
    const stored = JSON.parse((await deviceStorage.getItem(STORAGE_KEY)) ?? '{}') as { devices?: Record<string, unknown>; pending?: Record<string, unknown> };
    for (const [key, device] of Object.entries(stored.devices ?? {})) {
      if (!devices.has(key) && isDevice(device)) {
        devices.set(key, device);
      }
    }
    for (const [key, device] of Object.entries(stored.pending ?? {})) {
      if (!pending.has(key) && isDevice(device)) {
        pending.set(key, device);
      }
    }
  } catch {
    // A corrupt entry only means a stale row on the server; the plugin's token pruning ends it.
  }
}

async function save(): Promise<void> {
  await deviceStorage?.setItem(STORAGE_KEY, JSON.stringify({ devices: Object.fromEntries(devices), pending: Object.fromEntries(pending) }));
}

/** Keep registered device ids in this storage (app-wide, not per site), so sign-out after a relaunch can remove them. */
export function setPushDeviceStorage(storage: KeyValueStorage | null): void {
  deviceStorage = storage;
  loaded = false;
}

/** The login in a Basic header, or null when it cannot be read. */
function headerMember(header: string | null): string | null {
  const encoded = /^Basic\s+(\S+)$/i.exec(header ?? '')?.[1];
  const decode = (globalThis as { atob?: (s: string) => string }).atob;
  if (!encoded || !decode) {
    return null;
  }
  try {
    const plain = decode(encoded);
    const colon = plain.indexOf(':');
    return colon > 0 ? plain.slice(0, colon) : null;
  } catch {
    return null;
  }
}

/** Park a row for a later delete by its own member. An existing entry is kept as it is. */
function park(device: Device): void {
  if (!pending.has(pendingKey(device))) {
    pending.set(pendingKey(device), device);
  }
}

function client(siteUrl: string, http?: AxiosInstance, timeout = 8_000): AxiosInstance {
  return (
    http ??
    axios.create({
      baseURL: `${normalizeSiteUrl(siteUrl)}/wp-json`,
      timeout,
      allowAbsoluteUrls: false,
      validateStatus: () => true,
    })
  );
}

/** DELETE the row with its own member's header. Resolves on 2xx or 404; throws otherwise, and for anyone else's header. */
async function remove(siteUrl: string, device: Device, authHeader: string | null, http?: AxiosInstance, timeout?: number): Promise<void> {
  if (!device.unregisterPath) {
    return;
  }
  if (!authHeader || headerMember(authHeader) !== device.member) {
    throw new Error('push unregister pending: needs the header of the member who registered it');
  }
  const res = await client(siteUrl, http, timeout).delete(device.unregisterPath.replace('{id}', encodeURIComponent(device.id)), {
    headers: { Authorization: authHeader, Accept: 'application/json' },
    skipUnauthorized: true,
  });
  // 404: already gone (another device signed out, or the owner cleared it). Anything else is a failure to report.
  if (res.status >= 300 && res.status !== 404) {
    throw new Error(`push unregister answered ${res.status}`);
  }
}

export interface RegisterPushOptions {
  siteUrl: string;
  push: PushRouteProfile;
  http?: AxiosInstance;
}

/**
 * Register this device's token with the signed-in member on `siteUrl`. Returns the plugin's
 * device id, or null when there is no credential for that site. Throws on a refused request.
 */
export async function registerPush(input: PushRegistrationInput, { siteUrl, push, http }: RegisterPushOptions): Promise<string | null> {
  // Sign-out does not wait for its delete: landing after this registration, it would take the new row (same token, same id).
  await removing.get(siteKey(siteUrl));
  const authHeader = getAuthHeader();
  const credentialSite = getCredentialSiteUrl();
  if (!authHeader || !credentialSite || siteKey(credentialSite) !== siteKey(siteUrl)) {
    return null;
  }
  await load();
  const { path, body } = buildRegistration(push, input);
  const res = await client(siteUrl, http).post(path, body, {
    headers: { Authorization: authHeader, Accept: 'application/json' },
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`push register answered ${res.status}`);
  }
  // Flat `{ id }`, or the `{ data: { id } }` envelope (Learnomy).
  const answer = res.data as { id?: unknown; data?: { id?: unknown } | null } | null;
  const raw = answer?.id ?? answer?.data?.id;
  // No usable id (plugins that delete by token): the token just registered is the id, for `?token={id}`-style unregister paths.
  const id = typeof raw === 'number' || (typeof raw === 'string' && raw) ? String(raw) : input.token;
  const key = siteKey(siteUrl);
  // From the header that was sent: the session may be signed out, or someone else's, by the time the site answers.
  const member = headerMember(authHeader) ?? '';
  const previous = devices.get(key);
  const next: Device | null = id ? { id, token: input.token, siteUrl: normalizeSiteUrl(siteUrl), member, unregisterPath: push.unregisterPath } : null;
  if (previous && previous.id !== id) {
    // Another row (a rotated token, or another member's): delete it only as its own member.
    try {
      await remove(siteUrl, previous, previous.member === member ? authHeader : null, http);
    } catch {
      park(previous);
    }
  }
  if (next) {
    devices.set(key, next);
    // The plugin re-assigned this token's row to the member signing in: a parked delete of it would now remove theirs.
    pending.delete(pendingKey(next));
  } else {
    devices.delete(key);
  }
  // This member's own parked rows on this site can go now, with their header.
  for (const [k, row] of [...pending.entries()]) {
    if (row.member === member && siteKey(row.siteUrl) === key) {
      await remove(siteUrl, row, authHeader, http).then(
        () => pending.delete(k),
        () => undefined // still pending; reported again at the next sign-out or retry
      );
    }
  }
  await save();
  return id || null;
}

/**
 * The sign-out cleanup: delete this site's device row, with the member's captured header. It
 * must run before the app password is revoked (`startPush` registers it with `order: -1`). The
 * local record is dropped only after the plugin answers 2xx or 404; otherwise it is kept as
 * pending, retried by `retryPendingUnregisters` (launch) and settled by the next registration
 * on that site, and the cleanup throws so `signOutSite` reports `cleanup:push-token` as failed.
 */
export function createPushUnregister({ http }: { http?: AxiosInstance } = {}): SignOutCleanup {
  const unregister: SignOutCleanup = async ({ siteUrl, authHeader }: CleanupContext) => {
    await load();
    const key = siteKey(siteUrl);
    const device = devices.get(key);
    if (!device) {
      return;
    }
    devices.delete(key);
    // shortcut: a plugin with no removal route (device.unregisterPath unset) only loses the local record; its token pruning ends the row.
    const removal = remove(siteUrl, device, authHeader, http, REMOTE_TIMEOUT_MS);
    removing.set(key, removal.catch(() => undefined));
    try {
      await removal;
    } catch (error) {
      park(device);
      throw error;
    } finally {
      removing.delete(key);
      await save();
    }
  };
  unregister.remote = true;
  return unregister;
}

/**
 * Retry every parked delete (call at launch). `headerFor` gives the stored header for a site,
 * e.g. `authHeaderFor` from the auth runtime; a row is deleted only when that header is its
 * own member's. Resolves how many are still pending.
 */
export async function retryPendingUnregisters(
  headerFor: (siteUrl: string) => Promise<string | null>,
  { http }: { http?: AxiosInstance } = {}
): Promise<number> {
  await load();
  for (const [key, device] of [...pending.entries()]) {
    try {
      await remove(device.siteUrl, device, await headerFor(device.siteUrl), http);
      pending.delete(key);
    } catch {
      // stays pending
    }
  }
  await save();
  return pending.size;
}

/** Parked deletes (site and id), for a warning or a test. */
export function pendingPushUnregisters(): { siteUrl: string; id: string; member: string }[] {
  return [...pending.values()].map(({ siteUrl, id, member }) => ({ siteUrl, id, member }));
}

/** The default cleanup. `startPush` registers it as `push-token`; register it yourself when you call `registerPush` directly. */
export const unregisterPush: SignOutCleanup = createPushUnregister();

/** Test seam. */
export function resetPushDevices(): void {
  devices.clear();
  pending.clear();
  removing.clear();
  deviceStorage = null;
  loaded = false;
}
