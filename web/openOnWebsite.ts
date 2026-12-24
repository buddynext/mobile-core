/**
 * Open a page in the in-app browser sheet. React Native only (expo-web-browser), so this
 * lives behind `@buddynext/mobile-core/ui`, never the node barrel.
 *
 * Both return false when the URL is refused, so a caller can hide a control that cannot work.
 */

import * as WebBrowser from 'expo-web-browser';

import { externalUrl, resolveWebsiteUrl } from './resolveWebsiteUrl';

/**
 * The one way the kit opens a web page: a sheet below the status bar. Full screen, a white page runs under
 * the time and battery, which are white too while the app is dark. The URL must already be checked.
 */
export function openPage(url: string) {
  return WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
}

/** Open `path` on the connected site. */
export async function openOnWebsite(siteUrl: string, path: string): Promise<boolean> {
  const url = resolveWebsiteUrl(siteUrl, path);
  if (!url) {
    return false;
  }
  await openPage(url);
  return true;
}

/** Open a link that may be on another site (apply URLs, listing websites, links in posts). */
export async function openExternal(url: string): Promise<boolean> {
  const safe = externalUrl(url);
  if (!safe) {
    return false;
  }
  await openPage(safe);
  return true;
}
