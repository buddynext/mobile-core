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
"@buddynext/mobile-core": "https://github.com/buddynext/mobile-core/releases/download/v1.6.1/buddynext-mobile-core-1.6.1.tgz"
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
site URL, module list and `product`, and throws naming the field. `APP_BRAND` picks the
profile (set it per build profile in `eas.json`); unset means `default`.

## Leaving the app (1.6.0)

- `resolveWebsiteUrl(siteUrl, path)` keeps a link on the connected site (same host, https
  unless the site is http) and refuses `javascript:`, `data:`, userinfo and other hosts.
- `externalUrl(url)` allows plain http(s) links anywhere (apply URLs, listing websites).
- From `/ui`: `openOnWebsite`, `openExternal` (in-app browser), `WebsiteRow` (a link row)
  and `AvailableOnWebsite` (plain text, never pressable, for prices and owner tools).

## Site time (1.6.0)

`formatInSiteZone(utcIso, config.time)` renders in the site's WordPress timezone (or its
bare `gmt_offset`), `serverNow(server_utc, receivedAt)` and `countdown(target, now)` run on
the server's clock, and `weekStart(locale)` gives 0 (Sunday), 1 (Monday) or 6 (Saturday).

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

## Changelog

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
