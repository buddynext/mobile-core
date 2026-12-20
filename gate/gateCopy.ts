/**
 * The words on the gate screen, per reason. Pure, so the decision is unit-tested in node and
 * `GateScreen` (`@buddynext/mobile-core/ui`) only draws it.
 *
 * Retry is offered ONLY for `unreachable`: it is the one failure a second try can fix. The
 * other reasons are calm statements, never "something went wrong".
 */

import type { UiStrings } from '../ui/uiStrings';
import type { ProductGateStatus } from './productGate';

export interface GateCopy {
  title: string;
  message: string;
  /** Draw a Retry button. */
  retry: boolean;
}

export type GateStrings = Pick<
  UiStrings,
  | 'gateOfflineTitle'
  | 'gateOfflineMessage'
  | 'gateWrongSiteTitle'
  | 'gateWrongSiteMessage'
  | 'gateUpdateTitle'
  | 'gateUpdateMessage'
  | 'gateDisabledTitle'
  | 'gateDisabledMessage'
>;

type GateFailure = Extract<ProductGateStatus, { ok: false }>;

export function gateCopyFor(status: GateFailure, productName: string, strings: GateStrings): GateCopy {
  const fill = (text: string) => text.split('{product}').join(productName);
  switch (status.reason) {
    case 'unreachable':
      return { title: fill(strings.gateOfflineTitle), message: fill(strings.gateOfflineMessage), retry: true };
    case 'wrong-site':
      return { title: fill(strings.gateWrongSiteTitle), message: fill(strings.gateWrongSiteMessage), retry: false };
    case 'contract-too-new':
    case 'app-too-old':
      return { title: fill(strings.gateUpdateTitle), message: fill(strings.gateUpdateMessage), retry: false };
    case 'app-disabled':
      return {
        title: fill(strings.gateDisabledTitle),
        // The plugin's own reason, when it sent one, is more useful than ours.
        message: status.disabled?.message || fill(strings.gateDisabledMessage),
        retry: false,
      };
  }
}
