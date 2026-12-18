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

then depend on a real version:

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

## Changelog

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
