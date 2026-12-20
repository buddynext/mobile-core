/**
 * One object router (1.9.0): which app screen opens an object a plugin names. Push taps,
 * notification rows, search results and incoming deep links all ask the same router, so a
 * course, event or job opens the app's own screen from every door.
 *
 * The app fills the registry (type → screen); the kit owns the lookup, the same-site link
 * rules and the push decision. Pure: no React Native.
 */

import { normalizeSiteUrl } from '../api/siteKey';

/** What a payload, notification row or search result says about its object. */
export interface ObjectRef {
  /** Push: the notification type (`jetonomy.reply_to_post`); search: the object type. */
  type?: string;
  object_type?: string;
  id?: string | number;
  object_id?: string | number;
  /** A web link on the site (absolute) or a site-relative path. */
  url?: string;
  path?: string;
}

/** Builds the screen for an object id, or null when the id is not one this screen takes. */
export type ScreenFor = (id: string) => string | null;

/** `/<base>/<id>` for a numeric id. The common registry entry. */
export const numericScreen =
  (base: string): ScreenFor =>
  (id) =>
    /^\d+$/.test(id) ? `/${base}/${id}` : null;

export interface ObjectRouterOptions {
  /** Object type (and legacy alias, and plural web segment) → screen. Keys are matched lower-case. */
  routes: Record<string, ScreenFor>;
  /**
   * The registry key for a ref when `object_type`, then `type`, is not the right one (a
   * product that names its topic `post` under a `jetonomy.*` type). Return undefined to use the default.
   */
  typeOf?: (ref: ObjectRef) => string | undefined;
}

export interface ObjectRouter {
  /** The screen for an object, or null when the app has none. A link on another site never resolves. */
  routeFor(ref: ObjectRef, siteUrl: string): string | null;
  /** A site path (`/events/12/`, `/lrn_course/3`) → the screen, or null. */
  routeForPath(path: string): string | null;
}

/** A site address compared by host and path only (http/https and one leading `www.` agree). */
function siteIdentity(siteUrl: string): string {
  return normalizeSiteUrl(siteUrl).replace(/^https?:\/\/(www\.)?/, '');
}

/** True when two site addresses are the same WordPress install. */
export function sameSite(a: string, b: string): boolean {
  return !!a && !!b && siteIdentity(a) === siteIdentity(b);
}

/** The site-relative path of a link on `siteUrl`, or null when it points anywhere else. */
export function sitePath(link: string, siteUrl: string): string | null {
  const raw = link.trim();
  if (raw.startsWith('/') && !raw.startsWith('//')) {
    return raw;
  }
  const match = /^https?:\/\/([^/?#]+)([^?#]*)/i.exec(raw);
  if (!match || !siteUrl) {
    return null;
  }
  const site = siteIdentity(siteUrl);
  const host = site.split('/')[0] ?? '';
  const base = site.slice(host.length);
  if ((match[1] ?? '').toLowerCase().replace(/^www\./, '') !== host) {
    return null;
  }
  const path = match[2] || '/';
  if (base && path !== base && !path.startsWith(`${base}/`)) {
    return null;
  }
  return path.slice(base.length) || '/';
}

export function createObjectRouter({ routes, typeOf }: ObjectRouterOptions): ObjectRouter {
  const table = new Map(Object.entries(routes).map(([key, fn]) => [key.toLowerCase(), fn]));
  const lookup = (type: string, id: string): string | null => {
    const row = table.get(type.toLowerCase());
    return row && id ? row(id) : null;
  };

  const routeForPath = (path: string): string | null => {
    const [type, id] = (path.split(/[?#]/)[0] ?? '').split('/').filter(Boolean);
    if (!type || !id) {
      return null;
    }
    try {
      return lookup(type, decodeURIComponent(id));
    } catch {
      return null; // A malformed escape is not a link to anything.
    }
  };

  const routeFor = (ref: ObjectRef, siteUrl: string): string | null => {
    // `||`, not `??`: a payload sends '' for a key it does not use (`{type, id}` has no object_id).
    const id = String(ref.object_id ?? '').trim() || String(ref.id ?? '').trim();
    const kind = typeOf?.(ref) ?? (String(ref.object_type ?? '').trim() || String(ref.type ?? '').trim());
    const direct = lookup(kind, id);
    if (direct) {
      return direct;
    }
    const path = ref.path ? sitePath(ref.path, siteUrl) : ref.url ? sitePath(ref.url, siteUrl) : null;
    return path ? routeForPath(path) : null;
  };

  return { routeFor, routeForPath };
}
