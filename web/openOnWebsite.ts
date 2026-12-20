/**
 * Open a page in the in-app browser sheet. React Native only (expo-web-browser), so this
 * lives behind `@buddynext/mobile-core/ui`, never the node barrel.
 *
 * Both return false when the URL is refused, so a caller can hide a control that cannot work.
 */

import * as WebBrowser from 'expo-web-browser';

import { externalUrl, resolveWebsiteUrl } from './resolveWebsiteUrl';

/** Open `path` on the connected site. */
export async function openOnWebsite(siteUrl: string, path: string): Promise<boolean> {
  const url = resolveWebsiteUrl(siteUrl, path);
  if (!url) {
    return false;
  }
  await WebBrowser.openBrowserAsync(url);
  return true;
}

/** Open a link that may be on another site (apply URLs, listing websites, links in posts). */
export async function openExternal(url: string): Promise<boolean> {
  const safe = externalUrl(url);
  if (!safe) {
    return false;
  }
  await WebBrowser.openBrowserAsync(safe);
  return true;
}
