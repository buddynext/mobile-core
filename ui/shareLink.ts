/**
 * shareLink(url, message) — open the share sheet on iOS, Android and web; if it fails, say so
 * with a toast and open the page in the in-app browser instead. A member who closes the web
 * share sheet (AbortError) is a cancel and gets nothing.
 *
 * `url` carries the link and `message` carries words only. Do NOT put the URL in both: iOS
 * then shows "2 Links" in the sheet. Needs a mounted ToastProvider to show the failure toast
 * (the page still opens without one). Only http(s) urls are shared; anything else is ignored.
 */

import * as WebBrowser from 'expo-web-browser';
import { Share } from 'react-native';

import { showToast } from './Toast';
import { runShareLink } from './shareLinkModel';
import { getUiStrings } from './uiStrings';

export function shareLink(url: string, message: string): Promise<void> {
  return runShareLink(url, message, {
    share: (content) => Share.share(content),
    notify: showToast,
    openPage: (u) => WebBrowser.openBrowserAsync(u),
    strings: getUiStrings(),
  });
}
