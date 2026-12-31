# @buddynext/mobile-core

The shared React Native shell used by every Wbcom app: auth, gate, API clients,
theme, contribution registry and UI primitives.

## Why this is its own repo

It used to live inside `buddynext-app` at `packages/mobile-core`, and every app
consumed it with a relative path:

```json
"@wbcom/mobile-core": "file:../buddynext-app/packages/mobile-core"
```

That works on a laptop with both repos checked out side by side, and nowhere
else. **EAS cloud builds upload only the app directory**, so `../buddynext-app`
does not exist on the build server and the dependency cannot resolve — no app
in the portfolio could produce a store build. Six apps depended on that path.

There was also no version boundary: whatever was on disk was what all six apps
got, so a breaking change here landed in six products at once with nothing to
stage it behind.

## Install

Scoped to `@buddynext` because GitHub Packages requires the npm scope to match
the repository owner. Add to the consuming app's `.npmrc`:

```
@buddynext:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NPM_TOKEN}
```

or install the release tarball attached to each GitHub release (no token needed):

```json
"@buddynext/mobile-core": "https://github.com/buddynext/mobile-core/releases/download/v1.13.2/buddynext-mobile-core-1.13.2.tgz"
```

With the registry, depend on a real version:

```json
"@buddynext/mobile-core": "^1.0.0"
```

CI and EAS need `NPM_TOKEN` set to a GitHub token with `read:packages`.

## Publishing

Ships TypeScript source — there is no build step, and every consumer transpiles
it through `babel-preset-expo`. Bump the version, then:

```
npm publish
```

Breaking changes get a major bump. The point of the version boundary is that
apps adopt on their own schedule, so do not expect consumers to track `latest`.

## UI kit rules

- `uiStrings` holds only the kit's own generic words (Back, Try again, Cancel). Never put a
  site's labels in its defaults: names an owner configures (what a site calls a topic, a
  space, an album) come from the app's `/app/config` and are passed in as props, for
  example `EmptyState title`.
- Back buttons call `backOrHome(router)`, so a screen opened from a push or a deep link
  still has a working back button.
- `ErrorState` and `AsyncBoundary.describeError` take specific copy. Omit the retry for
  errors a retry cannot fix (forbidden, not found).
- Lists use `useRefreshControl(query)` for pull-to-refresh, never a hand-styled RefreshControl.
- `ScreenHeader.right` holds 3 icons at most; further actions go in an ActionSheet.
- A missing kit piece is added here and released as a version, never copied into one app.

## Theming: the site accent

`buildTheme(accent, scheme)` turns the site's accent into tokens for one scheme:

- `accent` + `accentFg` are the fill and label of filled controls (primary buttons, selected
  chips, checkboxes). The label is always white, in light and dark. When white reads on the
  site accent below 4.5:1 (a mid blue such as #3B82F6, a yellow), the fill is darkened, hue
  kept, just until it does (`whiteLabelFill`; `dangerFill` uses the same rule).
- `accentInk` (text, links, icons), `accentBorder` (focus borders, underlines, spinners) and
  `focusRing` come from the site accent itself and move only when it cannot reach 4.5:1 / 3:1
  on the page, card and well surfaces.
- Every move is listed in `theme.diagnostics.corrections`, so a site owner sees what shipped,
  for example #3B82F6 ships as "Your accent was darkened to #3372D9 for readable buttons".

## Product config and the app gate (1.6.0)

Every product's `/app/config` is read into one shape: `app_enabled`, `features`, `auth`,
`time`, `links`, `config_version` (plus `contract_version`, `min_app_version` and a
`disabled {code, message}` reason when the plugin sends them). Every key fails closed.

```ts
import { bootstrapProductGate } from '@buddynext/mobile-core';
import { GateScreen } from '@buddynext/mobile-core/ui';

const status = await bootstrapProductGate(siteUrl, brand.product, { appVersion });
if (!status.ok) {
  return <GateScreen status={status} productName={brand.product.name} onRetry={decide} />;
}
```

- The brand profile's `product` gives `name`, `namespace` and, when the route is not
  `/<namespace>/app/config`, `configPath`.
- A product that has not shipped the shape yet maps its body with `unwrap(raw)`:
  `unwrap: (raw) => raw.data` (Learnomy), or
  `unwrap: (raw) => ({ ...raw, app_enabled: raw.app?.app_enabled })` (Eventonomy).
- The top level is read first: a body with `app_enabled` at the top skips `unwrap`, so a
  plugin that moves to the standard shape needs no app release.
- The config is revalidated with `If-None-Match`; a 304 reuses the body this process
  already holds, with `time.server_utc` taken from the HTTP `Date` header (plugins leave
  `server_utc` out of the ETag). Nothing is written to disk.
- Offline, a timeout or a 5xx is `unreachable` and the screen offers Retry. Only a body the
  server sent can say `app-disabled`, so a network failure never reads as "the app is off".
- Gate words are `UiStrings` keys (`gateOfflineTitle` ... `gateDisabledMessage`, with a
  `{product}` placeholder), so they translate with `setUiStrings`.
- `evaluateAppGate` / `bootstrapAppGate` (the BuddyNext-only gate) are unchanged.

## Brand profiles (1.6.0)

`@buddynext/mobile-core/brand` is plain CommonJS, so `app.config.ts` can load it at build
time. Keep the profiles in `brand/<id>.js` for the same reason.

```ts
// app.config.ts
import type { ConfigContext, ExpoConfig } from 'expo/config';
const { brandExpoConfig, resolveBrand } = require('@buddynext/mobile-core/brand');
const brand = resolveBrand(process.env, {
  default: require('./brand/default'),
  'test-whitelabel': require('./brand/test-whitelabel'),
});
export default ({ config }: ConfigContext): ExpoConfig => brandExpoConfig(brand, config);
```

`defineBrand` checks the id, name, slug, scheme, bundle id, Android package, accent, locked
site URL, module list, `product` and the optional assets, and throws naming the field.

Per-brand assets (optional; unset keeps app.json's), paths from the app root:

```js
// brand/acme.js
module.exports = {
  ...,
  icon: './brand/acme/icon.png', // 1024x1024 PNG -> `icon`
  adaptiveIcon: { foregroundImage: './brand/acme/adaptive.png', backgroundColor: '#0E7490' }, // replaces android.adaptiveIcon
  splash: { image: './brand/acme/splash.png', backgroundColor: '#0E7490', imageWidth: 200 }, // -> expo-splash-screen plugin
};
```

`brandExpoConfig` writes them: `splash` merges into the `expo-splash-screen` plugin entry
(keeping options such as `resizeMode`), or adds the entry when app.json has none. In permission texts
(`*Permission`, `*UsageDescription`) app.json's `name` becomes the brand's name. `APP_BRAND` picks the
profile (set it per build profile in `eas.json`); unset means `default`.

## Leaving the app (1.6.0)

- `resolveWebsiteUrl(siteUrl, path)` keeps a link on the connected site (same host, https
  unless the site is http) and refuses `javascript:`, `data:`, userinfo and other hosts.
- `externalUrl(url)` allows plain http(s) links anywhere (apply URLs, listing websites).
- From `/ui`: `openPrivateFile(url, webUrl)` opens a file only this member may see in the phone's viewer, with their login. Needs `expo-file-system` in the app.
- From `/ui`: `openOnWebsite`, `openExternal` (in-app browser), `WebsiteRow` (a link row)
  and `AvailableOnWebsite` (plain text, never pressable, for prices and owner tools).

## Site time (1.6.0)

`formatInSiteZone(utcIso, config.time)` renders in the site's WordPress timezone (or its
bare `gmt_offset`), `serverNow(server_utc, receivedAt)` and `countdown(target, now)` run on
the server's clock, and `weekStart(locale)` gives 0 (Sunday), 1 (Monday) or 6 (Saturday). `openNow(week, zones, now)` says whether a place
is open by its own clock and when that changes; null means it cannot be known, so say nothing.

## Entity types (1.6.0)

`EntityType` adds `album`, `collection`, `application`, `company`, `service` and `order`.
Register a scope per list with `registerEntityScope` and `patchEntityEverywhere` reaches them.

## Dev tooling (1.6.0)

- `tooling/tsconfig.base.json`: `"extends": "@buddynext/mobile-core/tooling/tsconfig.base.json"`.
- `tooling/eslint.preset.js`: spread after the app's parser config. Flags deep kit imports,
  raw hex colours, left/right styles and `ScrollView` + `map` lists.
- `tooling/jest.preset.js`: `module.exports = { ...require('@buddynext/mobile-core/tooling/jest.preset') }`.
- `tooling/maestro/`: connect, five tabs and one write, driven by `-e` variables.
- `tooling/check.sh`: `"check": "bash node_modules/@buddynext/mobile-core/tooling/check.sh"`
  runs typecheck, lint (when there is an `eslint.config.*`) and tests. The kit runs it too.

## Sign-in, sites and sign-out (1.7.0)

One login screen for every app, from `@buddynext/mobile-core/login`:

```tsx
import { LoginScreen } from '@buddynext/mobile-core/login';

<LoginScreen
  product={{ ...brand.product, scheme: brand.scheme, appName: brand.name }}
  sites={siteStore}               // omit with lockedSiteUrl for a white-label build
  onSiteChosen={restoreSavedSignIn} // true when a saved site still has a credential
  onSignedIn={({ siteUrl, credential }) => startSession(siteUrl, credential)}
  notice={expired ? strings.loginExpired : null}
/>
```

- `session.adoptAppPassword({ siteUrl, username, appPassword })` (1.13.0, for dev and test seeds and an owner pasting an app password): verifies an existing application password with core's `/wp/v2/users/me?context=edit`, stores it like any sign-in result, mints nothing and uses no plugin login route. The stored credential carries `adopted: true`; signing out of it clears it locally and never revokes it on the site.
- Doors come from the site's `/app/config` `auth` block (`selectDoors`): the password form
  (the plugin mints an app password from the WordPress password; only that is stored), a
  button per social provider, and "Continue on the website" (the connect-app bridge, or
  core's authorize-application screen on an older plugin). On iOS a provider list without
  Apple is dropped (App Store rule 4.8); Apple's button says "Sign in with Apple".
- The password route is `/<namespace>/auth/login` (`loginPath` to change it). An app
  password typed as the password is never minted from: when the route refuses it, it is
  checked against core's `/wp/v2/users/me` and kept if core accepts it; otherwise
  `*_token_cannot_mint` and a two-factor account each get a clear message that points to the
  website door.
- A password refused with `*_email_unverified` (the email is not confirmed yet) offers
  "Send me a new link" under the message when the product sets `verifyEmailResendPath` (Career
  Board: `/auth/verify-email/resend`). It posts `email` there: the typed sign-in when it is an
  email, else an email field asks for it. Leave it unset for a site that resends on its own (Learnomy).
- The scheme and app name are the brand's: `createAppSession({ scheme, appName })` from
  `@buddynext/mobile-core/auth/appSession`. The 1.6 `signIn` / `connectViaBridge` exports
  stay BuddyNext's.
- The site address field starts empty, and `siteUrlFromInput` keeps the last URL when a paste
  is appended to old text. `createSiteStore({ storage })` keeps saved sites (deduped by site
  key) and the active one; `verifySite` answers `ok`, `wrong-site`, `unreachable`, `app-too-old` (given `appVersion`; the login screen passes the build's) or `app-off`.
- `createClientRegistry({ getSiteUrl, getAuthHeader, onUnauthorized })`: the site is read per
  request, so one registry follows a site switch, and a 401 on a request that carried the
  credential calls `onUnauthorized` once (never for a 403, a public call, or a call with
  `skipUnauthorized: true`).
- Sign-out: `signOutSite({ siteUrl, queryClient, stopPersister, storage, deleteCredential })`
  runs registered cleanups (`registerSignOutCleanup`), clears the credential, stops the
  persister, clears the query cache, removes every persisted cache of that site, then
  deletes the stored credential. Other sites are untouched.
- Persist per member: `persistKey(siteUrl, login)`, and write through
  `createGatedStorage(storage)` so a throttled write cannot land after sign-out.
- Switch site: `switchSite({ queryClient, stopPersister, activate })` keeps the old site's
  credential and disk cache.
- `ErrorBoundary` and `RouteErrorBoundary` (`/ui`) show the kit error state with Retry.
  In expo-router: `export { RouteErrorBoundary as ErrorBoundary } from '@buddynext/mobile-core/ui'`.
  Pass `client={queryClient}` so Retry asks the site again instead of drawing the same crash.

## Local-first data (1.8.0)

From the barrel (pure, node-tested) and `@buddynext/mobile-core/offline` (React, native
modules, the TanStack persister):

- **Storage per site.** `openSiteStorage(siteUrl)` (`/offline`) picks the backend at runtime:
  MMKV (`react-native-mmkv` ^3) when its native module loads, else AsyncStorage with every key
  prefixed by the site. **MMKV needs a development build**: Expo Go cannot load it and falls
  back to AsyncStorage on its own, so one bundle runs in both. Members are kept apart by key
  (`persistKey`, `outboxKey`, `draftKey` all hash the member). Credentials never go here.
- **The kit persister.** `startSitePersistence({ queryClient, storage, siteUrl, memberId, buster })`
  restores and keeps writing one member's cache, skips viewer-state, trims infinite lists to
  page 1, keeps the blob under `capBytes` (default 2 MB, oldest queries dropped first through
  `planEviction`), and resolves to `stop`. Pass `shouldPersistQuery: (queryKey) => boolean` to keep
  more off disk (it can only tighten the kit rule, never loosen it; default allows all).
  **MMKV is not encrypted**, so exclude personal rows (DMs, notifications, notes, answers):
  `shouldPersistQuery: excludeQueryRoots(['attempt', ['core', 'bookmarks'], ['core', 'notifications'], ['dm']])`.
  Keys are module-first (`moduleKey(module, resource, ...)`): a string root is the module
  (`queryKey[0]`); an array root is a prefix matched from the start, e.g.
  `['core', 'notifications']` or `['dm']`. Exact, case-sensitive, never past the prefix. Apps add `@tanstack/react-query-persist-client` and
  `@tanstack/query-async-storage-persister`.
- **Site switching (1.10.8).** The kit keeps one live persistence per QueryClient. Starting a
  new one (another site or member) tears down the previous subscription, and a previous
  restore that finishes late never hydrates, so one site's cached rows cannot appear under
  another; starts never wait on each other, so a slow restore cannot block a switch or
  sign-out. Apps should still key queries per site and member and stop the old persistence
  on sign-out, as before.
- **Prefetch.** `prefetchNextPage(infiniteQuery, { connection, wifiOnly })` and
  `idlePrefetch(queryClient, queries, { connection, wifiOnly })` run only on a good connection.
- **Paged lists.** `onEndReached={useNextPage(query)}` (`/ui`) asks for the next page and waits for a
  running refresh; `uniqueRows(data?.pages.map((p) => p.items))` shows a row that came twice once.
- **Connectivity.** `startConnectivity({ probe, setOnline })` (`/offline`) uses NetInfo when
  installed, and in any case marks the app offline when a request gets no response
  (`trackConnectivity(client, connectivity)`) and probes until the site answers. Pass
  `setOnline: (on) => onlineManager.setOnline(on)` so queries pause offline.
  `useConnectivity(connectivity)` re-renders on change.
- **Outbox.** `createOutbox({ storage, siteUrl, memberId, handlers, isOnline })`: ordered
  sends, `pending` / `sending` / `failed`, retry with backoff (`nextRetryDelay`), refused
  statuses set aside (`isTerminalStatus`), a 409 `*_request_in_progress` retries with the same key and any other 409 is failed, a 429 waits as long as `retry_after` asks (over a minute: failed at once; a handler that rethrows must keep `response.data.data`), `retry(id)`, `discard(id)`.
  Every send carries an `Idempotency-Key` header (`context.headers`), reused when an item is
  resent after a restart, so a plugin that honours it never posts twice; one that does not
  ignores it. Each item records its site and member and is sent only while that is the live
  session, checked again right before each send; pass `context.request` as the axios config so a
  kit client cancels the request if the credential changed before it left (`bindCredential`).
  Sign-out and site switch stop every outbox (`stopAllOutboxes`). `useOutbox(outbox)`.
  What was stored is sent as soon as the outbox is restored, so an app no longer flushes on open itself.
  A web upload reads the picked file with `pickedFileBlob(uri)`: a `blob:` link that died with an earlier page
  throws `fileGoneError()` (410 `file_gone`, `isFileGone`), and the item is set aside with the `fileGone` text.
- **Drafts.** `createDrafts(storage, siteUrl, memberId)`: `get`, `set`, `remove` per target,
  surviving a restart.
- **Conditional GET.** `withConditional(client)` sends `If-None-Match` / `If-Modified-Since`
  and turns a 304 into a 200 with the kept body, in a memory-only LRU keyed by URL, params and
  the live session, cleared on sign-out and switch. `sinceParam(lastSeen)` and
  `mergeSince(old, delta, key)` for delta lists.
- **Sign-out revokes the app password.** `registerSignOutCleanup('revoke-app-password',
  revokeAppPassword)`: core's `/wp/v2/users/me/application-passwords/introspect` finds the one
  in use and deletes only that one, best effort and in the background. `signOutSite` also removes every outbox and
  draft key of the site.
- **The OS HTTP cache.** `clearHttpCache()` (`/offline`) empties iOS's `URLCache.shared`
  through the kit's own Expo module (autolinked in a development or store build; returns
  false in Expo Go). Pass it to `signOutSite` and `switchSite` as `clearHttpCache`.
- **Account links on the login screen.** Under the password form: "Forgot password?" whenever
  the password door shows, and "Create account" only when the site's `auth.register` is true.
  Each opens the site's own page in the in-app browser: `auth.lostpassword_url` (else `links.lost_password`) /
  `auth.register_url` when the site sends one on its own address, else core's
  `wp-login.php?action=lostpassword|register` (`accountLinks`). Strings `loginForgotPassword`
  and `loginCreateAccount`. `footerSlot={(siteUrl, auth) => ...}` adds app-specific extras.
- **Foreground refetch without polling.** `useRefreshControl(query)` also refetches when the
  app returns to the foreground, only while its screen is focused (`useIsFocused`). For
  badges and counts, call `bindAppStateToFocus(focusManager, AppState)` once at boot so
  `refetchOnWindowFocus` queries refresh on return.
- **401s are bound to their request.** `onUnauthorized` now gets `{ header, siteUrl }`; end
  the session only when `isCurrentCredential(context)`, so a late 401 from another site
  never signs the member out of this one.

## Network state and design tokens (1.8.1)

**`useNetworkState()`** (from `/ui` or `/offline`) returns `{ status, known, online, wifi, cellularGeneration }`
live, where `status` is `'online' | 'offline' | 'unknown'`. The source is whichever of
`@react-native-community/netinfo` or `expo-network` is installed (netinfo first); with neither the
status stays `'unknown'`. `cellularGeneration` is `'2g' | '3g' | '4g' | '5g'` while on cellular when
the app also has `expo-cellular`, else `null`. Use it for Wi-Fi-only work such as image prefetch:

```ts
const { wifi } = useNetworkState();
if (wifi) prefetchImages(urls);
```

Both modules are optional peers. Adding them to an app needs a new development or store build
(`npx expo install expo-network expo-cellular`, then rebuild); Expo Go already has them. Without
either source the state is `status: 'unknown', online: true`, so nothing is blocked (the outbox
still attempts sends and keeps a row on failure). **`OfflineBar` needs `@react-native-community/netinfo`
or `expo-network` to ever show:** it draws only when the status is `'offline'`, never on `'unknown'`. Outside React,
`getNetworkState()` and `subscribeNetworkState()` are on the barrel.

**Integrations.** `integrationLive(integrations, key)` is true when the partner is present and
not `live: false` (installed but not open to members yet). `moduleContext()` now hides an
enabled module that is not live.

**Tokens.** `space`, `radius`, `type` and `elevation` (from the barrel or `/theme`) carry the
values the BuddyNext app already uses; kit components read them. `Button` takes an optional
leading `icon` (`({ color, size }) => node`) and a layout `style`; `EmptyState` takes an
optional `icon` and its `message` is optional.

## Push (1.9.0)

**One object router.** The app fills a registry of object type → screen (legacy names and
plural web segments included) and asks it from every door: push taps, notification rows,
search and deep links.

```ts
const objects = createObjectRouter({ routes: { event: numericScreen('event'), evnm_event: numericScreen('event') } });
objects.routeFor({ object_type: 'event', object_id: '9' }, siteUrl); // '/event/9'
```

**Tap decision.** `routePush(data, { router, activeSiteUrl, savedSites, fallback })` reads
`{ type, id, url, site }` and returns `open` (active site, or no `site`), `website` (a same-site
`url` with no screen, through `resolveWebsiteUrl`), `switch` (a saved site: ask first) or
`sign-in` (a site not saved: show "Sign in to <site> to open this", open nothing). Anything else
opens `fallback` (Activity). `actOnPush(decision, actions)` carries it out and never switches
or navigates to another site unless `confirmSwitch` resolves true.

**Registration.** The route is the product's, in the brand profile:

```js
product: { ..., push: { path: '/buddynext-pro/v1/me/push-tokens', unregisterPath: '/buddynext-pro/v1/me/push-tokens/{id}' } }
```

From `@buddynext/mobile-core/push` (peer `expo-notifications`): `startPush({ siteUrl, push, appId, projectId })`
asks permission (never throws; a denial is just no push), registers `{ token, app_id, platform }` (`app_id` is the app name, e.g. `brand.slug`, sanitized like `sanitize_key`, never a per-install id),
re-registers when the token changes (deleting the old row) and adds the `push-token` sign-out
cleanup with `order: -1`, so it runs before the app password is revoked. The local device record
is dropped only after the plugin answers 2xx or 404; otherwise it stays pending, `signOutSite`
reports `cleanup:push-token` as failed, and `retryPendingUnregisters(authHeaderFor)` at launch (or
the same member's next registration on that site) settles it. A parked row is deleted only with
the header of the member who registered it, never another member's (`pendingPushUnregisters()`
lists them). A skipped app-password revoke is reported as failed. Call `setPushDeviceStorage(appStorage)` once so the device id survives a relaunch.
`signOutSite` deletes the row; for a saved site that is not the live session, pass
`authHeader` (from `authHeaderFor(siteUrl)`) and `LoginScreen`'s `onRemoveSite` hook.

Pass `ready: false` until the saved sign-in is read and the first screen is up: a tap is held until then.

**Three starts.** `usePushTaps({ onTap, onForeground, ready })` reads the tap that cold-started the app,
warm taps, and hands a push that arrives in front to `onForeground` for an in-app banner (it
never navigates). `showForegroundPushInApp()` turns the system alert off in front.
`invalidateForPush(queryClient, data, { keys, fallback })` refreshes exactly what a push names.

**Start cover.** `useStartCover(isMoving)` (ui) is true until the first real page is on screen: draw the splash over
the navigator while it is, and pass `ready: !covered` to `usePushTaps`.

**Long text.** `useWritingBox(minHeight)` (ui) keeps the line being typed above the keyboard: the box grows, then
scrolls inside itself.

## Haptics, reactions and skeletons (1.10.0)

**Haptics.** `haptic('light' | 'success' | 'warning')` from `/ui`, over the optional peer
`expo-haptics` (add it to the app and make a new build; without it the call does nothing). It
is silent when the OS reports Reduce Motion and never throws, so fire it without awaiting.
Light for small confirmations (a vote, a reaction), success for a finished action (send, join),
warning for an error toast.

**Reaction picker.** The set comes from the plugin config, never from the kit:

```tsx
<ReactionPicker
  reactions={config.reaction_types.map((key) => ({ key, label: labels[key], emoji: glyphs[key] }))}
  selected={item.my_reaction}
  onPress={() => toggleLike(item)}
  onPick={(key) => react(item, key)}
  accessibilityLabel={t('like')}
>
  <HeartIcon />
</ReactionPicker>
```

A tap runs `onPress`; a long press opens the row above the button (up to 6 per row, mirrored
under RTL) with a light haptic; a pick closes it and calls `onPick`. Screen readers get a
"Choose a reaction" action on the trigger and a labelled, selectable button per reaction; an
`icon` render prop replaces the emoji for sites that draw their own.

**Skeletons.** `MediaCardSkeleton` (`aspectRatio`), `GridTileSkeleton` (`aspectRatio`,
`columns`), `StoryRingSkeleton`, `ChatBubbleSkeleton` and the list-row `Skeleton`. Blocks use
`surfaceSunken`, so light and dark are both right; the shimmer pulses and stands still under
Reduce Motion. Build other shapes from `Shimmer` and `SkeletonBlock`.

## i18n (1.11.0)

One i18n runtime for every app, from `@buddynext/mobile-core/i18n`. The app ships its catalogs;
the kit owns the i18next instance, the device locale, overlays, the RTL flag and the kit's own
UI strings. Add `i18next` (`^23`) and `react-i18next` (`^14`); `expo-localization` (`~58.0.0`) is
optional (without it the app boots in the fallback locale).

```ts
import { createI18n } from '@buddynext/mobile-core/i18n';
import en from './en.json';
import es from './es.json';

export const { i18n, t, useT, applyOverlay, resetOverlays, flatCatalog } = createI18n({
  resources: { en, es },
  fallback: 'en',
  brandOverrides: { en: { 'feed.home': 'Clubhouse' } },
  overlayNamespaces: ['feed', 'space', 'dm'],
  uiStringKey: (key) => `ui.${key}`,
});
```

- **Locale.** The first device locale (expo-localization) the app ships, matching the exact tag
  and then the language, else `fallback`. Change it with `i18n.changeLanguage()`; `locale` is live.
- **Precedence.** Overlay > the locale's catalog > `fallback`. `brandOverrides` (owner copy, flat
  dot keys per locale) apply at boot and survive `resetOverlays()`. `applyOverlay(locale, map)`
  lays a site's translations on top; with `overlayNamespaces` set, keys outside those namespaces
  are dropped, so one site can never rewrite login or site-picker copy. Call `resetOverlays()`
  on every site change. Keys with an empty, `__proto__`, `constructor` or `prototype` segment are
  always dropped.
- **Kit strings.** Every `UiStrings` key the catalog has (`ui.<key>` by default, or your
  `uiStringKey`) goes through `t()`, on boot, on a language change and on an overlay; the rest
  keep the kit's English. Without `createI18n` nothing changes.
- **Plurals.** `t('count.post', { count })` with `_one` / `_other` keys, via `Intl.PluralRules`.
  On Hermes without it, import `intl-pluralrules` once at the app entry.
- **RTL.** `isRTL` reads `I18nManager.isRTL` on native and the locale direction on web (react-native-web's `I18nManager.isRTL` is always false). In components use `useIsRTL()` from `/ui`. The kit never calls
  `forceRTL` or restarts the app.
- `useT()` is `t` for components; `flatCatalog(locale?)` flattens a bundled catalog (for a
  server string lookup); `deviceLanguage()` is the raw device language code.

## Kit additions (unreleased)

- **The outbox sends on open.** What an earlier session stored goes as soon as `createOutbox` has restored it, not
  only on the next write or network change. An app's own `ready.then(() => outbox.flush())` is now redundant and
  harmless (sends coalesce; nothing goes twice). Nothing to pass.
- **`pickedFileBlob(uri)`** reads a picked file on the web; one whose `blob:` link died with an earlier page throws
  `fileGoneError()` (410, `file_gone`, carrying `code`/`status`/`message` and an axios `response`), which the outbox
  sets aside as failed with `UiStrings.fileGone` ("pick it again") instead of retrying. `isFileGone(error)`.
- **Sign-out does not wait for the site.** The push device and the app password are removed in the background
  (`report.remote` settles when they are done), so a site that does not answer no longer keeps the member on the
  screen for 8 to 16 seconds. Nothing to pass. A cleanup of your own that only talks to the site can set `remote = true`.
- **PromptSheet shows the site's sentence** when a request is refused, never "Request failed with status code 403".
  Text of an `Error` the app throws itself still shows. Nothing to pass; `fallbackError` covers the rest.
- **ChipRow shows the chosen pill in full** when something is drawn before the pills (`leading`). Nothing to pass.
- **Error and offline pages have an icon** (`ErrorState`: a warning circle, `OfflineState`: wifi off), like
  `EmptyState`. Nothing to pass; a screen test that mocks lucide needs `CircleAlert` and `WifiOff`.
- **Sign-in always shows the agree step** (Apple 1.2): the site's terms, else the app's `legalFallback.terms`, else
  Apple's standard EULA (`APPLE_STANDARD_EULA`). The checkbox agrees to the conduct line (`loginTermsConduct`: no
  tolerance for objectionable content or abusive members, report and block) and the terms together; Apple's EULA
  does not say this, so an app that overrides the line must keep it saying so. An app that passes `termsSlot` or
  `termsAccepted` still shows its own.
- **`LoginScreen` `legalFallback`** (`{ privacy?, guidelines?, terms? }`): the publisher's own pages, shown where the
  site's `legal` block sets none, so a community without a privacy page still shows a Privacy Policy before sign-in
  (Apple 5.1.1(i)). The site's own page always wins; a fallback `terms` replaces Apple's EULA.
- **Sign-in wears the site's colour** (`branding.accent_color`) from the moment the site is known. A site with
  no colour keeps the app's own. `<AccentTheme accent>` (`/theme/ThemeProvider`) does the same for any screen.

- **SwipeRow.** `<SwipeRow accessibilityLabel={title} onPress={open} trailingActions={[{ key: 'delete', label: t('delete'), tone: 'destructive', icon: (p) => <Trash2 {...p} />, onPress: confirmDelete }]}><ListRow title={title} /></SwipeRow>`
  (`/ui`). Leading and trailing actions, mirrored under RTL, 80pt full-height buttons in token
  colours, honours Reduce Motion, and every action is also a screen-reader custom action on the
  row. PanResponder + Animated, no native gesture peer. Put the tap on SwipeRow, not on the
  content; a destructive action confirms or offers Undo in its own `onPress`. `background` takes a solid colour
  for a row that is not on `surface` (unread tint, flat list on the page).

- **RichText.** `<RichText html={post.content_html} siteUrl={siteUrl} onLinkPress={routeInApp} />`
  or `<RichText text={body} style={styles.body} onHashtag={openTag} />` (`/ui`). Native text for
  the site's sanitized HTML (p, br, strong/b, em/i, code, pre, a, ul/ol/li, blockquote, h1-h6,
  img), no WebView. Inline `code` is monospace on `surfaceSunken`; `pre` keeps its whitespace and
  scrolls sideways; h1-h6 map to title1, title2, title3, headline, callout, body, each a header
  for screen readers. `renderImage={({ src, alt, width, height }) => <Zoomable uri={src} />}`
  replaces the image drawing; `renderLinkCard={(url) => <LinkPreview url={url} />}` draws a
  paragraph that is only one http(s) link (bare, or text equal to its URL). Both get checked,
  absolute URLs only. `onLinkPress(url)` sees each link first (return true to route in the app); otherwise
  http(s) goes to `openExternal` and mailto: to `openSystemLink`. Content is member-written, so
  tel:, sms: and maps open only when listed in `systemSchemes` (default `['mailto']`) and
  otpauth: never opens from content; refused links render as plain text. Bare URLs and
  emails link; #hashtags and @mentions do when `onHashtag` / `onMention` is set. One paragraph
  renders as a single `Text`. `htmlToText(html)` and `firstUrl(text)` (root) replace the apps'
  `lib/html` helpers.
- `toEditable(html)` / `toStored(text)` (root): stored HTML in and out of an edit box, for body and description
  routes that keep HTML. Send the field only when it changed. Not for titles, which are plain text.
- **CachedImage `fill`.** `<CachedImage uri={cover} fill />` fills a parent that already has
  its size (a fixed tile, a hero). `width="100%" height="100%"` works too. `onError` is kept.
- **Remove from every list.** `removeFromCollectionsEverywhere(qc, (p) => isRef(p, { type: 'post', id }))`
  (root barrel) drops a deleted, blocked or hidden entity from every cached list shape (arrays,
  `{ items }` / `{ data }`, infinite `{ pages }`) and returns a rollback for the queries it
  touched. Detail caches are left alone; pass a third `filters` argument to narrow the walk.
- **System links.** `openSystemLink(url)` (`/ui`) hands `mailto:`, `tel:`, `sms:`, `geo:` /
  `maps:` / Apple and Google Maps links and `otpauth:` to the app that owns them, after
  `Linking.canOpenURL`. When nothing can open it, it shows a toast (`linkCannotOpen`) and
  resolves false. `geo:` becomes Apple Maps on iOS. It is for links the app itself builds
  (a 2FA setup screen's otpauth:, a listing's phone button); RichText never sends otpauth: to it. Declare extra schemes (e.g. `otpauth`) in
  `ios.infoPlist.LSApplicationQueriesSchemes`.
- **Gate states.** `<ModuleMissingState moduleName="MediaVerse" openOnWebsite={{ siteUrl, path: '/media/' }} />`
  when the site lacks a module a screen needs, and `<AccessOnHoldState message={serverMessage(error)} />`
  for a 403 that means the member's access is paused. Both are `EmptyState`s with no Retry. The
  "Open on the website" button comes from `onOpenWebsite` (your handler) or `openOnWebsite`
  (a `WebsiteTarget`; the kit opens it in the in-app browser, and a path that would leave the
  site draws no button). The copy only mentions the website when the button is there
  (`moduleMissingMessage` vs `moduleMissingMessageNoWebsite`, same for `accessOnHold*`).
- **Danger fill.** `colors.dangerFill` is `danger` as a fill under a white label (count badges,
  a recording dot): the same hue darkened in dark mode until white reads at AA
  (`whiteLabelFill`, the accent rule). `danger` stays the ink colour. Badge uses it.
- **Disabled buttons.** `resolveButtonTreatment(variant, colors, disabled)` fades a disabled
  button in solid colours, never layer opacity: a filled label stays a dimmed white in dark
  mode and every disabled label still clears 3:1. Button applies it to every variant; a busy
  button keeps its full colours with the spinner.
- **Skeleton shapes.** `<Skeleton shape="post" />` (author row, two lines, media block) and
  `<Skeleton shape="row" />` (avatar and two lines), next to the default `shape="block"`.
- **Offline with nothing saved.** AsyncBoundary reads `query.fetchStatus` (pass the React Query
  result as before): a paused fetch with no cached data draws `<OfflineState onRetry={refetch} />`,
  "Nothing saved here yet" with Try again, instead of a skeleton forever. `OfflineState()` with
  no props is unchanged.
- **Removed items.** On a detail screen (an AsyncBoundary without `isEmpty`) a 404 from the site hides
  the saved copy too and shows the not-found state, so a removed post keeps no buttons. A list keeps
  its rows, and `rest_no_route` (plugin switched off) never counts as removed.
- **One sheet style.** ActionSheet has a grab handle and `loading` / `loadingRows` placeholder
  rows that hold its height. Pickers pass `selected` (a check on the current choice, read out
  as selected) and `description` (its own line): `{ label: t('allPosts'), description: t('allPostsHint'), selected: level === 'all', onPress }`.
  Never put "(current)" or a dash-joined description in a label. PromptSheet has the same handle.
- **MediaViewer.** `<MediaViewer visible={open} images={[{ uri, alt }]} startIndex={i} onClose={close} />` (sheets its `actions` open go in as `children`, and `showToast` shows above the photo while it is open)
  (`/ui`): black stage, horizontal swipe, "2 / 5" counter, 44pt ✕, pinch-zoom on iOS (native
  ScrollView zoom; Android and web have none, the kit has no gesture-handler peer), each image
  labelled with its alt and position, swipe up/down to move between images with a screen reader.
- **ListRow trailing is a sibling.** `trailing` (Follow, Join, a Switch) now sits beside the
  row's button instead of inside it, so it is its own tap target and its own screen-reader
  element. Subtitles wrap to two lines (`subtitleSingleLine` keeps one).
- **ListRow accessory.** Something that only shows (an icon, a status, the words "Turn on") goes in
  `accessory`: it is inside the row's target, so a tap on it is a tap on the row. In `trailing` it would ignore taps.
- **HeaderAction.** `<ScreenHeader title={t('editProfile')} onBack={back} right={<HeaderAction label={t('save')} onPress={save} disabled={!dirty} busy={saving} />} />`
  (`/ui`): an accent text action, 44pt, inset from the edge, with the disabled fade and a busy spinner.
- **Switch.** `<Switch value={on} onValueChange={set} accessibilityLabel={title} />` (`/ui`): the
  accent track, a 3:1 off track and an explicit near-white thumb (web drew teal).
- **Sign-in screen.** Field errors show under their field with a danger outline and focus the
  first bad field (`FormField inputRef`); the Show toggle, Forgot password, Create account and
  the Terms/Privacy links are 44pt targets; the "accept the terms" reason sits under the
  disabled Sign in button. A typed address that answers but is not a community reads
  "We couldn't find a community at <host>. Check the address." (`loginSiteNotFound`); one that
  never answers (DNS, timeout, refused, 5xx) reads "We couldn't reach <host>..." (`loginSiteUnreachable`);
  offline and a saved site stay connection errors. Opened from inside the app as Switch community, pass
  `onClose` (a ✕) and `currentSiteUrl`: the saved sites show each site's name and logo from
  its config (refreshed on every visit), the host only when it differs, and a check on the current one.
- **SearchField.** `<SearchField value={text} onChangeText={setText} placeholder={t('searchJobs')} />` (`/ui`):
  the search box of every Find screen, with a 44pt Clear once there is text. Search while typing with
  `useDebouncedValue(text)`, or on the return key with `onSubmit`.
- **FormSheet.** `<FormSheet visible={open} onClose={close} title={t('apply')} error={error} busy={sending} footer={<Button block label={t('send')} busy={sending} onPress={send} />}>…</FormSheet>`
  (`/ui`): the bottom sheet for a form. The body scrolls, the footer and `error` stay in view above the
  keyboard, and it cannot be closed while `busy`. The screen owns the values, so a failed send keeps them.
  Show errors in `error`: a toast draws under the sheet. `scrollRef` gives the body's ScrollView, to scroll to a field with an error.
- **StarRating.** `<StarRating value={4.3} />` shows an average with part-filled stars;
  `<StarRating value={stars} onChange={setStars} label={t('yourRating')} />` is the input, 44pt a star (`/ui`).
  New strings to translate: `clearSearch` and `ratingOutOf` (`{value}`, `{max}`).

## Age check

`<AgeGate waiting={<Splash />} privacyUrl={…}>` (`/ui`) goes around the whole app, inside the theme and outside the
navigator, so guests and opened links wait behind it. The rule is 16 or older (`gate/ageRule.ts`).

- The iPhone is asked first, on iOS 26 and newer. It needs `npx expo install expo-age-range`, the entitlement
  `com.apple.developer.declared-age-range: true` in `ios.entitlements`, and a new build. Without them, on an older
  iPhone, on Android and on web, the member is asked for the month and year of birth.
- When the iPhone does not answer within 10 seconds, the member is asked too. Whichever answer comes first counts.
- Kept on the phone: `passed`, or `refused` with its day. A refusal ends after 12 months, or when the phone says so.
- `leave={() => leaveSites({ siteUrls, session, signedIn, removeSite })}`: a refusal signs the phone out of every saved
  community, so notifications stop and stored content is wiped. The refusal then links to each website, where the
  member can delete the account.
- Strings to translate: the `age…` keys of `UiStrings`.

## Checking native peers

Add `mobile-core-check-peers` to your app's `npm run check` (for example `mobile-core-check-peers && tsc --noEmit`). Run from the app root, it exits non-zero and lists every required peer of the kit that is missing from your `dependencies` or installed outside the kit's range; optional peers are only listed. Required peers are every native module the kit loads at start (`expo-constants`, `expo-crypto`, `expo-secure-store`, `expo-web-browser`, `react-native-safe-area-context`, `lucide-react-native`); optional ones are loaded lazily or only by an opt-in entry (`/push`, `/i18n`, `/offline`).

## Checking the app standard

Add `mobile-core-check-standard` to your app's `npm run check` too (`mobile-core-check-peers && mobile-core-check-standard && tsc --noEmit`). Run from the app root (the folder with `app.json`), it reads the app's source and fails, naming the file and line, on: a root layout without the kit's `ErrorBoundary` or `RouteErrorBoundary`; saved sites not from `createSiteStore({ storage })` or never hydrated; any `Alert` from `react-native`; a QueryClient without `retry: shouldRetryQuery` or a query that sets more retries; any `setInterval` or `refetchInterval`; and an `app.json` without `expo.updates.url` set to `https://u.expo.dev/<extra.eas.projectId>`. A genuine exception (a clock tick, the 15 s conversation check of `docs/APP-STANDARD.md` rule 4) goes in `.app-standard-allow` at the app root, one line each: `<rule> <path>  # reason`.

## Changelog

= Unreleased =

New: a new confirmation link from the sign-in screen.

* New      - A member refused because their email is not confirmed can ask for a new link from the sign-in screen (`verifyEmailResendPath` on the product).
* Dev      - `resendConfirmationLink()` posts the email to the product's resend route and returns the site's own words.
* Dev      - The right-to-left icon scan reads icons in code only, so a word like "Send" in copy no longer trips it.

= 1.13.2 =

Fix: a lost connection reported as status 0.

* Fix      - A lost connection is retried once even when the app reports it as status 0.

= 1.13.1 =

Fix: right-to-left arrows on web.

* Fix      - Back and next arrows point the right way in right-to-left languages on web.
* Fix      - Apps no longer repeat a request the site has already refused.
* Dev      - `shouldRetryQuery(failureCount, error)` is the one QueryClient retry rule: once, for network errors, timeouts, 408, 429 and 5xx only.
* Dev      - `useIsRTL()` (exported from `/ui`) is the one direction source: `I18nManager` on native, the nearest `dir` / locale context then `document.dir` on web. `DirectionalIcon`, `ThemeProvider` and `createI18n().isRTL` use it.

= 1.11.6 =

Fix: the offline bar on a working connection.

* Fix      - The offline bar no longer shows on a working connection when the network state is unknown.
* Improve  - `useNetworkState()` reads `@react-native-community/netinfo` first, then `expo-network`, and adds `status: 'online' | 'offline' | 'unknown'`.
* Dev      - `OfflineBar` needs netinfo or expo-network to ever show. `known` and `online` are unchanged.

= 1.11.5 =

Fix: toasts and the keyboard.

* Fix      - Toasts stay above the keyboard and show long messages in full.
* Dev      - `toastBottom` and `toastDuration` are pure helpers with node tests.

= 1.11.4 =

Fix: directional icons mirror in right-to-left languages.

* Fix      - Back arrows and other directional icons point the right way in right-to-left languages.
* Dev      - `DirectionalIcon` (exported from `/ui`) wraps an icon in a View that mirrors in RTL; a test fails when a directional lucide icon is used without it, or when kit UI uses marginLeft/Right or paddingLeft/Right.

= 1.11.3 =

Fix: a missing start-up peer is caught before the build.

* Fix      - expo-crypto (and any other peer the kit loads at start) is a required peer, so mobile-core-check-peers catches a missing one.
* Dev      - `expo-secure-store`, `expo-web-browser`, `react-native-safe-area-context`, `lucide-react-native`, `react` and `react-native` are required peers too; a test keeps the optional set in step with the lazily loaded modules.

= 1.11.2 =

Fix: kit text follows the app's language.

* Fix      - Relative times and other kit text follow the app's language.
* Fix      - Relative times ("now", "5m", "3h", "2d") and the "Unknown error" fallback translate through `ui.<key>`; plural forms use i18next `_one` / `_other` keys.
* Fix      - The date after a week uses the app's chosen language (never the device locale) in the site timezone; English output is unchanged.
* Fix      - LoginScreen keeps the status-bar inset when the keyboard opens, so the title no longer slides under the clock.
* Dev      - New uiStrings keys: `timeNow`, `timeMinutes`, `timeHours`, `timeDays`, `unknownError`.
* Dev      - mobile-core-check-peers flags missing native peers before a build crashes.

= 1.11.1 =

New: `LoginScreen` asks for the site's terms before sign-in (Apple guideline 1.2), with no app code.

* New      - LoginScreen asks members to accept the site's terms before signing in when the site sets a terms page.
* New      - The terms step shows the community's zero-tolerance line and links to the site's Terms of Use, Privacy Policy and Community guidelines when set.
* Improve  - Acceptance is remembered on the device per site and terms URL, so a returning member is asked again only when the terms page changes.
* Dev      - `legalLinks(legal)` normalises the BuddyNext and WPMediaVerse `legal` blocks; an app that passes `termsAccepted` or `termsSlot` keeps its own step.
* Dev      - `openAppStorage()` on `/offline` is app-wide storage that a site sign-out does not clear.

= 1.11.0 =

New: one shared i18n runtime, `@buddynext/mobile-core/i18n`.

* New      - `createI18n({ resources, fallback, brandOverrides, overlayNamespaces, uiStringKey })` returns `{ i18n, t, useT, locale, isRTL, applyOverlay, resetOverlays, flatCatalog }`, lifted from the BuddyNext app.
* New      - The device locale comes from `expo-localization`, matched to the locales the app ships; `isRTL` reads `I18nManager` and never forces a restart.
* New      - Kit UI strings (`uiStrings`) resolve through the app's `t()` once `createI18n` runs; English stays the default without it.
* Security - Overlay and brand keys with an empty, `__proto__`, `constructor` or `prototype` segment are dropped, so site strings cannot pollute object prototypes.
* Dev      - `i18next` (`^23`), `react-i18next` (`^14`) and `expo-localization` (`~58.0.0`) are optional peers.

= 1.10.10 =

New: `LoginScreen` can hold sign-in until terms are accepted.

* New      - `LoginScreen` `termsAccepted` holds sign-in until the site's terms are accepted.
* Dev      - `AvailableOnWebsite` takes a `testID` (default `'available-on-website'`) for e2e; `WebsiteRow` passes its own `testID` to the plain-text fallback.

= 1.10.9 =

New: `CachedImage` for remote images in lists and cards.

* New      - `CachedImage` (`/ui`): `expo-image` with a memory and disk cache, `placeholder`, `recyclingKey`, `contentFit` (default `cover`), a required `aspectRatio` or `width` + `height` so nothing shifts, and `accessibilityLabel` or `decorative`. Without `expo-image` it falls back to react-native `Image` with the same props and a one-time dev warning.
* Dev      - `expo-image` (`~58.0.0`) is an optional peer, like `expo-haptics`; add it to the app and make a new build to get the cache.

= 1.10.8 =

Fix: switching site or member can no longer show the previous site's cached rows.

* New      - `AvailableOnWebsite` takes `variant: 'row' | 'inline'` (default `'row'`, unchanged); `'inline'` drops the 16px side inset for use inside a content block.
* Fix      - `startSitePersistence` keeps one live persistence per QueryClient: a newer start stops the older one, and an older restore that lands late never hydrates.

= 1.10.7 =

Fix: a site with and without `www.` is one site, and thrown plain objects no longer show as "[object Object]".

* Fix      - `sameSite` and `sitePath` ignore one leading `www.` on both sides, so a push from `https://www.example.com` matches a saved `https://example.com`. Other subdomains still differ; stored site URLs and credential keys are unchanged.
* Fix      - The outbox failure message uses a thrown object's `message`, then its JSON, then "Unknown error", never "[object Object]".

= 1.10.6 =

New: keep personal rows off disk.

* New      - `startSitePersistence` takes `shouldPersistQuery(queryKey)`; a query is persisted only if the kit rule (viewer-state stays off disk) and this callback both allow it.
* New      - `excludeQueryRoots(roots)` (`/offline`) builds that callback; a string is the module (`queryKey[0]`), an array is a key prefix such as `['core', 'notifications']`.

= 1.10.5 =

Fix: offline cache lasts 7 days again, the gate sees an app switched off at once, and optimistic patches reach `data` lists.

* Fix      - `startSitePersistence` takes `maxAge` (ms), default 7 days (TanStack drops the cache after 24 h by default); it raises the QueryClient default `gcTime` to `maxAge` when lower, so restored queries are not garbage-collected.
* Fix      - `/app/config` reads (`verifySite`, the boot gate, `fetchAuthConfig`) bypass the HTTP cache, so a site whose app was just switched off no longer looks on at sign-in.
* Fix      - `patchInData` (so `patchEntityEverywhere`) also patches `pages[].data` infinite lists and a plain top-level `{ data: [...] }` response, besides `items`; a cache with no match keeps its reference.

= 1.10.4 =

New: `ActionSheet` can carry your own content.

* New      - `ActionSheet` takes an optional `header` node, drawn between the title and the actions inside the sheet's normal padding; leave it out and the sheet renders as before.

= 1.10.3 =

Fix: the kit runs on web.

* Fix      - `passwordSignIn` no longer throws on web: the app session reads and writes its credential and app id through `auth/credentialStore`, which is expo-secure-store on native and sessionStorage on web (expo-secure-store has no web build; sessionStorage, not localStorage, so the long-lived app password is never left on disk for injected script to read, and the member signs in again in a new tab).
* Fix      - `SiteSwitcher` draws the remove button beside the row, not inside it, so web no longer nests a button in a button.
* Fix      - `ReactionPicker` drops the `direction` style key that react-native-web rejects; the option rows still flip under RTL.
* Fix      - `LoginScreen` names the device "Web" on web instead of "Android".

= 1.10.2 =

Fix: the kit typechecks again in apps on React Native 0.88 and TypeScript 6.

* Fix      - `ReactionPicker` types its trigger ref as the host element, so apps' `tsc` no longer fails on `measureInWindow` and the `Pressable` ref.
* Dev      - The SDK 58 typecheck now runs against the apps' exact react-native 0.88.2, react 19.3.0, @types/react ~19.3.0 and typescript ~6.0.3, with bundler resolution like `expo/tsconfig.base`.

= 1.10.1 =

Fix: a plugin that answers no device id still gets unregistered on sign-out.

* Fix      - `registerPush()` stores the Expo token it just registered as the device id when the answer carries no usable id; a real id is still preferred.
* Dev      - `unregisterPath` profile values for token-deleting plugins (DELETE, token in the query): Jetonomy Pro `/jetonomy/v1/push/register-device?expo_push_token={id}`, Career Board Pro `/wcb/v1/push/register-device?expo_push_token={id}`, Eventonomy `/eventonomy/v1/push/devices?token={id}`.

= 1.10.0 =

Haptics, a long-press reaction picker and skeletons shaped like media, tiles, stories and chat.

* New      - `haptic(kind)`: light, success and warning feedback over the optional `expo-haptics` peer; silent under Reduce Motion or without the peer.
* New      - `ReactionPicker`: long-press reaction row fed by the site's reaction set, with a haptic on open and on pick, labelled options and a screen-reader action to open it.
* New      - `MediaCardSkeleton`, `GridTileSkeleton`, `StoryRingSkeleton` and `ChatBubbleSkeleton`, plus `Shimmer` and `SkeletonBlock` for other shapes.
* Improve  - The list-row `Skeleton` shimmers, and stands still under Reduce Motion.
* Dev      - `normalizeReactions` and `reactionRows` for the picker's set; `uiStrings` adds `chooseReaction` and `close`.

= 1.9.2 =

Fix: push registration keeps the device id from Learnomy's enveloped answer, so sign-out can unregister it.

* Fix      - `registerPush()` reads the device id from `res.data.id`, or from `res.data.data.id` when the body has a `data` envelope; a number or a string is kept, anything else counts as no id.

= 1.9.1 =

Fix: the foreground push handler no longer fails `tsc` on Expo SDK 58.

* Fix      - `showForegroundPushInApp()` returns `shouldShowBanner` and `shouldShowList` (both false), as `NotificationBehavior` requires in expo-notifications 53 and later.
* Dev      - CI typechecks every public entry against the SDK 58 type packages (`npm run typecheck:sdk58`); the kit's expo-notifications dev dependency is now `~58.1.12`.

= 1.9.0 =

Push: device registration, one object router and the push tap router.

* New      - `createObjectRouter()`: one registry the app fills for push taps, notification rows, search and deep links.
* New      - `routePush()` and `actOnPush()` route `{type, id, url, site}`: the active site opens, a saved site asks before switching, an unsaved site asks the member to sign in.
* New      - `registerPush()` posts the token with the app's name as `app_id` (`pushAppId`: lowercase, at most 36 characters) to the product route from the brand profile (`product.push`).
* New      - `@buddynext/mobile-core/push`: `startPush()`, `askPushPermission()`, `usePushTaps()` for cold, warm and foreground pushes, `showForegroundPushInApp()`.
* New      - `invalidateForPush()` refreshes only the data a push names.
* New      - `LoginScreen` takes `onRemoveSite`, so removing a saved site can sign out of it.
* Improve  - A changed push token is registered again and the old device row deleted.
* Improve  - `registerSignOutCleanup` takes an `order`; the push unregister runs before the app password revoke.
* Security - A push device the server did not confirm deleting stays pending, is reported by `signOutSite`, and is retried at launch with `retryPendingUnregisters()`.
* Security - A pending push device is deleted only with the header of the member who registered it, never with the next member's.
* Security - Signing out of a saved site that is not the live one revokes its app password with its own header; a skipped revoke is reported as failed.
* Dev      - A test pins that patching an album updates every cached query holding it (`album` and `collection` are entity types since 1.6.0).
* Improve  - `signOutSite` takes an `authHeader` for a saved site that is not the live session, and leaves the live session alone.
* Dev      - Tests for every tap case, including a payload for another site that never navigates without asking.

= 1.8.4 =

React Native's `AppState` and `useNetworkState()` now type-check against the kit without a cast.

* Fix      - `AppStateLike.currentState` accepts `undefined`, so `bindAppStateToFocus(focusManager, AppState)` compiles as is.
* Fix      - `mayPrefetch`, `prefetchNextPage` and `idlePrefetch` accept the kit's `NetworkState` (what `useNetworkState()` returns) as well as a NetInfo `ConnectionState`. A known, online, non-Wi-Fi state counts as cellular for `wifiOnly`.
* Dev      - A type fixture compiled by `tsc` and unit tests pin both.

= 1.8.3 =

`useOutbox` no longer crashes a screen on first sign-in.

* Fix      - `outbox.getState()` returns the same snapshot until the outbox changes, so `useOutbox` and any `useSyncExternalStore` reader no longer loop forever.
* Dev      - Tests pin the snapshot identity of `getState()` and `useOutbox`.

= 1.8.2 =

The outbox no longer loses an item when the server answers 409.

* Fix      - A 409 `*_request_in_progress` (the first send with the same key is still saving) is retried with backoff and the same Idempotency-Key, instead of counting as sent.
* Fix      - Any other 409 keeps the item as failed with the server's message, so the member can edit or discard it.
* Dev      - A 2xx, including a plugin's replay of an already-created item, is the only result that counts as sent.

= 1.8.1 =

Network state, integration live flag and design tokens.

* New      - `useNetworkState()` with online, Wi-Fi and cellular generation from `expo-network`, for Wi-Fi-only work.
* New      - Design tokens for spacing, radius, type scale and elevation, with the BuddyNext app's values.
* New      - `Button` takes an optional leading icon and a layout style.
* New      - `EmptyState` takes an optional icon, and its message is optional.
* New      - `integrationLive()` tells whether a partner is installed and open to members.
* Improve  - The offline bar hides itself when the device is online.
* Improve  - A module that is enabled but not yet live stays hidden.
* Dev      - Additive only. New optional peers: `expo-network` and `expo-cellular`; adding them needs a new build.

= 1.8.0 =

Local-first data: per-site storage, an offline outbox, drafts and conditional GET.

* New      - Per-site storage on MMKV in a development build and AsyncStorage in Expo Go, picked at runtime.
* New      - The kit persister with a disk cap and oldest-first eviction, and prefetch helpers that respect the connection.
* New      - A connectivity signal from NetInfo or from request outcomes, wired to the query client.
* New      - An offline outbox: ordered sends, pending and failed states, retry with backoff and an idempotency key header on every send.
* New      - Drafts that survive a restart.
* New      - Lists refetch when the app returns to the foreground, only on the focused screen, and `bindAppStateToFocus` wires the query focus manager for badges.
* New      - Conditional GET with ETag and Last-Modified, and `since` helpers for delta lists.
* New      - Sign-out revokes the app password in use on the site, best effort.
* New      - The login screen shows Forgot password and, when the site allows registration, Create account, opening the site's own pages, plus a `footerSlot` for app extras.
* Security - Sign-out and site switch empty the OS HTTP response cache, stop every outbox and forget kept 304 bodies.
* Security - A queued write is sent only as the member and to the site that wrote it.
* Security - A 401 is bound to the request that got it, so a late 401 from another site never ends this session.
* Fix      - The kit typechecks in an app without node types.
* Dev      - Additive only. New optional peers: `react-native-mmkv` ^3 (development build), `@react-native-community/netinfo`, `@react-native-async-storage/async-storage`, `@tanstack/react-query-persist-client`, `@tanstack/query-async-storage-persister`, `expo-modules-core`.
* Dev      - The kit now ships a small iOS Expo module (`MobileCoreHttpCache`), autolinked into the next development or store build; Expo Go runs without it.


= 1.7.0 =

Sign-in, saved sites and a sign-out that leaves nothing behind.

* New      - One login screen for every app: password door, social and Apple buttons, and Continue on the website, driven by the site's auth block.
* New      - The password door mints an app password from the WordPress password; an app password typed as the password still signs in, or gets a clear message when the site refuses it.
* New      - Saved sites with a switcher, site verification, and an address field that replaces instead of appending.
* New      - The client registry can read the site per request and resets the session once on a 401.
* New      - `signOutSite` clears the credential, the persister, the query cache and the site's persisted caches, with a cleanup registry.
* New      - Error boundaries with Retry for screens and expo-router routes.
* Fix      - The persisted cache key can be per site and per member, so the next member on a site never restores the previous member's data.
* Security - A credential is sent only to the site it was issued for, checked against where each request really resolves, and kit clients no longer follow absolute URLs.
* Security - The password door needs https; on a plain-http site it is hidden and the member continues on the website. Loopback is allowed, and development builds also allow plain http such as `*.local`.
* Dev      - `createAppSession({ scheme, appName })` takes the brand's scheme and name. Additive only: every 1.6 export behaves as before.

= 1.6.1 =

* Improve  - The config reader reads the top level first and calls `unwrap` only when `app_enabled` is not there.
* Fix      - After a 304 the server time comes from the HTTP `Date` header, not the cached `server_utc`.

= 1.6.0 =

* New      - Product-agnostic config reader and app gate: one config shape for every product, an `unwrap` hook for products that have not shipped it, ETag revalidation and a calm gate screen.
* New      - A network failure shows an offline state with Retry, never "the app is not available".
* New      - Brand profile loader (`defineBrand`, `resolveBrand`, `brandExpoConfig`) that runs in `app.config.ts`.
* New      - Entity types album, collection, application, company, service and order for the shared cache patch.
* New      - `openOnWebsite`, `openExternal`, `WebsiteRow` and the plain-text `AvailableOnWebsite` row with safe URL checks.
* New      - Site-time helpers: format in the site timezone, a countdown on the server clock, week start per locale.
* New      - Shared tooling: tsconfig, ESLint, Jest and Maestro presets and a `check` script.
* Fix      - The package tarball now includes `upload/`, which the entry point already exported.
* Dev      - Additive only: every 1.5.0 export behaves as before. Native peers: none new (`expo-web-browser` was already an optional peer).


= 1.5.0 =

* New      - ScreenHeader `leading` also works with `large`: a mark such as the community's logo sits beside the large title.
* Improve  - A long large title shrinks to 70% before it is cut off.

= 1.4.1 =

* Fix      - PromptSheet stays above the keyboard on Android (edge-to-edge builds no longer resize the window).

= 1.4.0 =

One grouped-list style and buttons that keep their shape.

* New      - ListSection and SectionTitle: uppercase section label over one rounded card of ListRow rows with inset hairlines; bare and footer options.
* New      - useKeyboardVisible: lets composers drop the bottom inset while the keyboard is up.
* Improve  - ListRow titles wrap to two lines instead of cutting off.
* Fix      - Button, ActionSheet and OptionCard keep their size, padding and background on React Native 0.88.

= 1.3.0 =

Shared pieces both apps had built separately.

* New      - SegmentedControl: pill or underline tab strip with 44pt tabs and selected state for screen readers.
* New      - PromptSheet: one-line text prompt that keeps errors inside the sheet and the text for a retry.
* New      - useDebouncedValue: search-as-you-type without a request per key.
* New      - createSerialQueue: run sign-in, switch and sign-out one after another so they never interleave.
* New      - uploadRefusal and uploadTimeoutMs: check a file against the site's upload rules before sending it; messages are localizable via setUiStrings.
* Improve  - ActionSheet actions take an optional icon.

= 1.2.3 =

* Fix      - Avatar shows initials for Gravatar stand-in images (mystery person, blank) instead of the grey placeholder.
* Improve  - Avatar accepts a null uri.

= 1.2.2 =

* Fix      - ConfirmSheet and ActionSheet buttons are reachable with VoiceOver and TalkBack; the dialog no longer reads as one merged element.
* Improve  - ConfirmSheet and ActionSheet titles are announced as headings.

= 1.2.1 =

* Fix      - describeApiError shows the server's message from clients that normalize errors to { status, message }.
* Improve  - 403 and 404 keep the fixed title but show the server's reason when it gives one.
* Fix      - axios's own error text and WordPress's no-route text are never shown to members.

= 1.2.0 =

* New      - ScreenHeader takes leading (e.g. an Avatar), subtitle and onTitlePress for conversation-style headers.
* New      - useRefreshControl(query): accent-tinted pull-to-refresh that spins only for a refresh the member pulled.
* New      - describeApiError(error): 401, 403 and 404 copy without Retry, else the server message with Retry. It is AsyncBoundary's default describeError.
* Improve  - Chip truncates long labels with an ellipsis (maxWidth, default 220) and carries its label for screen readers.
* Improve  - ScreenHeader lays out several trailing actions in a row.
* Dev      - uiStrings adds signedOut, forbidden and notFound titles and messages.

= 1.1.0 =

* New      - backOrHome(router) back action: goes back, or home when a screen was opened cold.
* New      - ErrorState takes optional title and message; Retry is hidden when onRetry is omitted.
* New      - AsyncBoundary.describeError maps an error to specific copy and can hide Retry.
* Improve  - Chip keeps its 34pt pill but has a 44pt tap target.
* Dev      - README: uiStrings defaults never carry a site's own labels.

## History

Extracted from `buddynext-app` with `git subtree split`, so the full commit
history and `git blame` are preserved.
