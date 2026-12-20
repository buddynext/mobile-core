/**
 * The push tap router (1.9.0, K9-2). A payload `{ type, id, url, site }` (plus the legacy
 * `object_type`, `object_id`, `path`) becomes one decision:
 *
 *   - `open`: the payload is for the active site (or names no site: an older plugin) and the
 *     app has a screen for it, or for its same-site `url`;
 *   - `website`: the active site's own link, passed through `resolveWebsiteUrl`, with no screen;
 *   - `switch`: a saved site; the member is asked first, then the app switches and opens it;
 *   - `sign-in`: a site not saved in the app. Nothing opens; show "Sign in to <site> to open this".
 *
 * Anything else lands on the app's fallback screen (Activity). A payload for another site
 * never yields `open` or `website`: it cannot navigate without asking. `actOnPush` carries the
 * decision out with the app's own navigation, confirm sheet and site switch.
 */

import { resolveWebsiteUrl } from '../web/resolveWebsiteUrl';
import { sameSite, type ObjectRouter } from './objectRouter';

export type PushDecision =
  | { kind: 'open'; route: string }
  | { kind: 'website'; url: string }
  | { kind: 'switch'; siteUrl: string; name: string; route: string }
  | { kind: 'sign-in'; site: string };

export interface RoutePushOptions {
  router: ObjectRouter;
  /** The active site, or '' when none. */
  activeSiteUrl: string;
  savedSites: { siteUrl: string; name: string }[];
  /** The screen for a payload the app has no screen for (the Activity or notifications list). */
  fallback: string;
}

const text = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

/** The host a member recognises, for "Sign in to <site> to open this". */
function siteLabel(site: string): string {
  return site.replace(/^[a-z]+:\/\//i, '').replace(/\/+$/, '');
}

export function routePush(data: Record<string, unknown> | undefined, { router, activeSiteUrl, savedSites, fallback }: RoutePushOptions): PushDecision {
  const ref = {
    type: text(data?.type),
    id: text(data?.id),
    object_type: text(data?.object_type),
    object_id: text(data?.object_id),
    path: text(data?.path),
    url: text(data?.url),
  };
  const site = text(data?.site);

  if (!site || sameSite(site, activeSiteUrl)) {
    const route = router.routeFor(ref, activeSiteUrl);
    if (route) {
      return { kind: 'open', route };
    }
    const url = ref.url && activeSiteUrl ? resolveWebsiteUrl(activeSiteUrl, ref.url) : null;
    return url ? { kind: 'website', url } : { kind: 'open', route: fallback };
  }

  const saved = savedSites.find((s) => sameSite(s.siteUrl, site));
  if (!saved) {
    return { kind: 'sign-in', site: siteLabel(site) };
  }
  return { kind: 'switch', siteUrl: saved.siteUrl, name: saved.name, route: router.routeFor(ref, saved.siteUrl) ?? fallback };
}

/** What the app does with each decision. */
export interface PushActions {
  navigate(route: string): void;
  openWebsite(url: string): unknown;
  /** Ask before switching sites. Resolves true to switch. */
  confirmSwitch(name: string, siteUrl: string): Promise<boolean>;
  /** Switch to the saved site, then open `route` there (or after sign-in). */
  switchTo(siteUrl: string, route: string): unknown;
  /** Show "Sign in to <site> to open this". */
  signInNotice(site: string): void;
}

/** Carry a decision out. A site switch never happens, and nothing opens, unless the member agrees. */
export async function actOnPush(decision: PushDecision, actions: PushActions): Promise<void> {
  switch (decision.kind) {
    case 'open':
      actions.navigate(decision.route);
      return;
    case 'website':
      await actions.openWebsite(decision.url);
      return;
    case 'sign-in':
      actions.signInNotice(decision.site);
      return;
    case 'switch':
      if (await actions.confirmSwitch(decision.name, decision.siteUrl)) {
        await actions.switchTo(decision.siteUrl, decision.route);
      }
  }
}
