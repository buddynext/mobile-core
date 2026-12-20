/**
 * Safe URLs for leaving the app. Pure: the RN openers in `web/openOnWebsite.ts` only call
 * these and then open what they return.
 *
 * `resolveWebsiteUrl` keeps a "do this on the website" link on the connected site: same
 * host and port, https unless the site itself is http (a Local dev site), and never a
 * `javascript:`, `data:`, userinfo or protocol-relative trick. `externalUrl` is for links
 * that may go anywhere (a job's apply URL, a listing's website): http and https only.
 */

function parse(value: string, base?: string): URL | null {
  try {
    return new URL(value, base);
  } catch {
    return null;
  }
}

/** A URL for `path` on the connected site, or null when it would leave that site. */
export function resolveWebsiteUrl(siteUrl: string, path: string): string | null {
  const site = parse(siteUrl.trim());
  if (!site || (site.protocol !== 'https:' && site.protocol !== 'http:')) {
    return null;
  }
  const raw = path.trim();
  // `//evil.com/x` and `\\evil.com` are host changes dressed as paths.
  if (raw.startsWith('//') || raw.startsWith('\\')) {
    return null;
  }
  const target = parse(raw) ?? parse(raw.startsWith('/') ? raw : `/${raw}`, site.href);
  if (!target || target.username || target.password) {
    return null;
  }
  if (target.host !== site.host) {
    return null;
  }
  // https always; http only when the site itself is http.
  if (target.protocol !== 'https:' && !(target.protocol === 'http:' && site.protocol === 'http:')) {
    return null;
  }
  return target.href;
}

/** `url` when it is a plain http(s) link without credentials, else null. */
export function externalUrl(url: string): string | null {
  const target = parse(url.trim());
  if (!target || (target.protocol !== 'https:' && target.protocol !== 'http:')) {
    return null;
  }
  return target.username || target.password ? null : target.href;
}
