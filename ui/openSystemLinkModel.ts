/**
 * The decision behind openSystemLink, with its effects injected so it is testable without
 * react-native. See openSystemLink.ts for the wired version.
 */

/** Schemes handed to another app on the device. Anything else (http pages, javascript:, file:) is refused. */
const SYSTEM_SCHEME = /^(mailto|tel|sms|geo|maps|otpauth):/i;

/** Web map hosts the OS hands to its maps app (or opens in the browser when there is none). */
const MAP_HOSTS = new Set(['maps.apple.com', 'maps.google.com']);

function isWebMap(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    return MAP_HOSTS.has(u.hostname) || (/^(www\.)?google\.com$/.test(u.hostname) && u.pathname.startsWith('/maps'));
  } catch {
    return false;
  }
}

/**
 * The URL to hand to the OS, or null when `url` is not a system link. iOS has no `geo:`
 * handler, so there a `geo:lat,lng?q=place` link becomes the Apple Maps equivalent.
 */
export function systemLinkUrl(url: string, os: string): string | null {
  const raw = url.trim();
  if (isWebMap(raw)) return raw;
  if (!SYSTEM_SCHEME.test(raw) || /\s/.test(raw)) return null;
  if (os === 'ios' && /^geo:/i.test(raw)) {
    const [coords, query = ''] = raw.slice(4).split('?');
    const q = new URLSearchParams(query).get('q');
    const params = new URLSearchParams();
    if (coords && coords !== '0,0') params.set('ll', coords);
    if (q) params.set('q', q);
    return `https://maps.apple.com/?${params.toString()}`;
  }
  return raw;
}

export interface SystemLinkDeps {
  os: string;
  canOpen: (url: string) => Promise<boolean>;
  open: (url: string) => Promise<unknown>;
  /** Shown when no app can take the link, or the link is not a system link. */
  notify: (text: string) => void;
  strings: { linkCannotOpen: string };
}

/** True when the OS took the link. Never throws. */
export async function runOpenSystemLink(url: string, d: SystemLinkDeps): Promise<boolean> {
  const target = systemLinkUrl(url, d.os);
  try {
    if (target && (await d.canOpen(target))) {
      await d.open(target);
      return true;
    }
  } catch {
    // Fall through to the toast: a rejected openURL is the same "nothing can open this".
  }
  d.notify(d.strings.linkCannotOpen);
  return false;
}
