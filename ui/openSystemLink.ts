/**
 * openSystemLink(url) — for links the APP builds (never raw member content): hand a mailto:, tel:, sms:, geo: / maps link or an otpauth: link to
 * the app that owns it, through Linking. When no app can take it (no mail account, an iPad
 * with no phone, no authenticator) or the link is not one of those, it shows a kit toast and
 * resolves false. Web pages go through openExternal / openOnWebsite instead.
 *
 * iOS answers canOpenURL only for schemes the app declares: list the ones you use beyond
 * mailto/tel/sms (e.g. `otpauth`) in `ios.infoPlist.LSApplicationQueriesSchemes`.
 */

import { Linking, Platform } from 'react-native';

import { runOpenSystemLink } from './openSystemLinkModel';
import { showToast } from './Toast';
import { getUiStrings } from './uiStrings';

export function openSystemLink(url: string): Promise<boolean> {
  return runOpenSystemLink(url, {
    os: Platform.OS,
    canOpen: (u) => Linking.canOpenURL(u),
    open: (u) => Linking.openURL(u),
    notify: showToast,
    strings: getUiStrings(),
  });
}
