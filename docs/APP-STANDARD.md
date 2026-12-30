# Wbcom app standard: production quality at Facebook and LinkedIn scale

Owner directive, 2026-12-20. It applies to every Wbcom app: BuddyNext (the master app), Jetonomy, MediaVerse, Learnomy, Eventonomy, Listora, Career Board and Sell Services. The WordPress site is only the data source. The app has to feel like a native social app on a site with millions of rows: instant, smooth, no glitches, professional.

This file is the gate. A screen or section is done only when it meets every rule here and the evidence is recorded (section 12). The plan review checks each wave's plan against it, and QA tests against it.

Where a rule names a library this kit does not yet ship, adopting it is a W0 decision recorded in MASTER-PLAN.md (BuddyNext app repo). This file says what quality to reach, not which package to add.

## 1. Speed budgets (on a mid-range phone, release build)

| Moment | Budget |
|---|---|
| Cold start to first useful content (from cache) | 1.5 s or less |
| Warm start or tab switch | content on the first frame, never a blank screen |
| Tap to visible response | 100 ms or less (press state, optimistic change or skeleton) |
| Opening a detail screen from a list | shows the list item's data at once, the rest streams in |
| Scrolling long lists | 60 fps, no dropped frames on a 1,000-item feed |
| A post, comment, reaction or message | appears at once, confirmed or rolled back later |

Measure with a release build, never Expo Go or dev mode.

## 2. Lists at any size

- Every list is cursor-paginated from the server, with 20 items a page by default, and loads the next page before the end is reached. The app never asks for "all".
- Lists are virtualised (a tuned FlatList or a recycling list), with stable keys and fixed or estimated item sizes. A list rendered with `ScrollView` plus `map` is not allowed.
- Rows are memoised and receive primitive props. There are no inline closures in hot rows, and no layout measurement per row.
- A list keeps its scroll position when returning from a detail screen and when the app comes back to the foreground.
- New items arriving while the member reads show a "New posts" pill. The list never jumps under the member's thumb.
- Pull to refresh fetches only what changed (`since` cursor or ETag) and merges it; it never re-downloads the list.

## 3. Images and media

- Every image goes through one cached image component (memory and disk cache), using the size the server offers that is closest to the displayed size. A full-size original is never downloaded for a thumbnail.
- Every image has fixed dimensions or an aspect ratio before it loads, so nothing shifts. A placeholder (blurhash or dominant colour where the server gives one, otherwise a neutral tint) shows while it loads.
- Video plays only when visible, pauses off screen, and never autoplays sound. At most one video decodes at a time in a feed.
- Uploads are resumable or retryable, show progress, are compressed on the device first, and keep going while the member keeps using the app.

## 4. Data, cache and local-first

- One query layer: TanStack Query, with the persisted cache keyed per site (`persistKey(SITE_URL)`).
- Every screen paints from cache first and refreshes in the background (stale-while-revalidate). A spinner covering content the app already has is a bug.
- Refresh happens on screen focus, on pull to refresh, when the app returns to the foreground, and when a push arrives. Background timers and polling are not allowed. Live updates come from push or the site's realtime server when it offers one. One exception: an open conversation may check for new messages, typing and read receipts every 15 seconds, only while its screen is focused and the app is in the foreground. Push and the realtime server still deliver new messages at once; the timer stops when the member leaves the screen or the app.
- After any write, the app updates every cached copy of that entity (feed, detail, profile, space) through the shared entity patch, so the same post never shows two different like counts.
- The cache has a size cap and eviction. Switching sites never shows the other site's data. Signing out clears that site's cache and credential.
- Prefetch the likely next screen (the first detail rows, the next page) on idle and only on Wi-Fi or good cellular.

## 5. Network discipline

- Ask for only the fields the screen shows (card or `_fields` shapes), and batch where the plugin allows it (badge counts in one call).
- No request waterfalls on screen open: independent requests run in parallel. More than 3 requests to paint one screen needs a server change instead, which goes on the plugin's card list.
- Timeouts, retries with backoff for idempotent reads, and no automatic retry of non-idempotent writes, which go to the outbox.
- Every app's QueryClient uses `retry: shouldRetryQuery`: one retry at most, only for network errors, timeouts, 408, 429 and 5xx; a definite 4xx answer (401, 403, 404, 409, 422 ...) is never repeated.
- Requests are cancelled when the member leaves the screen.
- Errors map through `describeApiError`. Our plugin's own user-facing message (its code and message) is shown as sent. Anything else (HTML, stack traces, network or unknown errors) is never shown raw; the app shows its friendly fallback. Local words only for what the server cannot know (offline, empty).

## 6. Offline

- Every screen that has cached data works offline in read mode, with a quiet "Offline" banner.
- Writes made offline (post, comment, reaction, message, RSVP, enrol, save) go to the outbox, show as pending, send in order when back online, and show a retry on failure. Nothing typed is ever lost: drafts persist across kills and restarts.
- Actions that cannot work offline are disabled with a reason, never left to fail after the tap.

## 7. UX states: every async surface has all of them

Default, loading (a skeleton matching the final layout), empty (what this is and the one next action), error (what happened and Retry), offline, locked ("Available on the website" as plain text, with no link and no selling), and feature off (hidden, or a short note when the member reached it by a link). A blank screen is a bug.

## 8. Feel: motion, touch and feedback

- Every tappable element has a press state and a 44pt minimum touch target, and gives haptic feedback on meaningful actions (react, send, success).
- Motion runs on the UI thread (Reanimated), lasts 150 to 300 ms, follows the platform's own curves, and respects "Reduce motion".
- Native gestures stay native: swipe back, pull to refresh, long press for reactions, double tap to like where the catalog says so.
- Keyboard: inputs are never covered, send stays reachable, and the list scrolls to the newest message.
- No layout shift after paint. Counts and timestamps update in place.

## 9. Accessibility, language, theming

- Screen reader labels on every control, a logical focus order, and dynamic type up to the largest accessibility size without clipping. Containers of scalable text use `minHeight` plus padding, never a fixed `height` (the kit scan `ui/fixedHeightSource.test.ts` fails on one; fixed sizes are only for pinned text or pure icons). A site name wraps at word breaks and a host or URL stays on one line with a middle ellipsis, both with a scale cap (`ROW_TITLE_MAX_SCALE`, `ROW_HOST_MAX_SCALE`). A short label (Chip, Button, SegmentedControl) carries a scale cap too (`PILL_LABEL_MAX_SCALE`, `SEGMENT_LABEL_MAX_SCALE`) so a word never splits across lines; the scan fails a label without one. Contrast is at least 4.5:1 for text and 3:1 for UI, and the kit darkens a light site accent automatically.
- Light and dark from the start, using tokens only, with no raw colour values in screens.
- Right-to-left layouts mirror correctly. Every string comes from the translation files, and dates and numbers use the locale. Times follow the timestamp standard: UTC from the server, shown in the site's time zone, never the device clock.

## 10. Reliability and production behaviour

- No crash, red box or unhandled promise. Every screen has an error boundary that shows the error state with Retry.
- A 401 on a stored credential clears it and returns to sign-in. A 403 for a disabled module turns the module off; it is not an error. App access closed by the licence rule shows one calm "This community's app is not available" screen.
- Push taps land on the exact item, using the shared push contract `{type,id,url,site}`.
- Memory stays flat while scrolling a long feed or opening 50 screens in a row: no growing listeners, timers or image buffers.
- No secrets in the bundle. Credentials stay in the secure store only. Logs never contain credentials or personal data.

## 11. Professional presentation

- One design system from the kit: spacing scale, type scale, radius, elevation, icons. A screen never invents its own values.
- Text never truncates mid-word without an ellipsis and never overflows its container at any supported text size. Long names, empty bios and zero counts are designed, not left to chance.
- Sign-in has one main button. Beside the password form, "Continue on the website" is a small link under it; without the form it is the main button (kit `WebsiteDoor`, `docs/UX.md` section 6).
- Copy is short and human, in the member's terms, with no plugin or developer words.
- Each section matches its board in the app's UX design artifact (`docs/app-plan/design/`). A difference is either fixed or recorded in the design README as an accepted change.

## 12. Evidence: how a section is marked done

For each section (a tab or a feature group), the pull request or card records:

1. The catalog rows it closes, and that each state in section 7 was seen.
2. Simulator screenshots in light, dark and large text, with Android on key flows. Screenshots go in `~/work-artifacts/screenshots/<YYYY-MM>/<app>/`, never in a repo or a WordPress folder.
3. A release-build check of the section 1 budgets for its main screen. Record a list scroll at 60 fps and the cold start time.
4. An offline pass: actions queue and send.
5. A large-data pass against a seeded site (feed, members and spaces at 1,000+ rows, long threads, long names). Pagination, memory and scroll behave.
6. `tsc --noEmit`, lint and tests pass.

A section missing any of these is not done, whatever the code looks like.

## 13. What the plugins owe the apps

The app cannot be fast on its own. Each plugin used by an app provides:
- cursor pagination with total counts on demand;
- card-shaped list responses;
- ETag or `since` deltas on lists;
- a batched counts endpoint;
- image sizes in responses;
- the `/app/config` contract (features, auth, licence-gated `app_enabled`, `config_version`);
- the push contract.

Every gap here becomes a plugin card on that plugin's board, labelled `app`, and is built on its development branch.

## 14. The app is the plugin's front end

Folded in from Jetonomy's mobile app standard (2026-12-30); this file is now the one rule book for every app. The app renders and calls; it invents nothing.

- **The plugin owns every rule, word, permission, limit and calculation.** The app reads them: `viewer_can_*` flags on content, `capabilities` on `/users/me`, labels, report reasons and limits on `/app/config`. A missing door is added to the plugin, never guessed in the app.
- **No selling in the app.** No in-app purchase, pricing, plans, licence or upgrade wording, and no payment dependency. A paid or locked feature shows "Available on the website" as plain text (section 7). Each app's gate fails on payment code or selling words.
- **Admin stays on the website.** The app has member screens only. Moderation, space or course administration, site admin, and creating or editing site settings (badges, categories, fields, moderation rules, space settings) are website work. Each app's coverage gate fails when the app calls those routes.
- **Sign-in is the kit's LoginScreen; sign-up is WordPress core's.** The screen offers only the doors the site's `/app/config` `auth` block lists. Every door ends in an Application Password stored by the kit per site, and the kit SiteStore is the only saved-sites list. The community terms are agreed before any door. Registration opens core's own page in the browser when `auth.register` is true. The app has no sign-up form and no credential storage of its own.
- **Per-identity state resets together.** Query cache, optimistic slices and push registration clear in one place when the signed-in site or member changes. Only a 401 signs a member out (section 10).
- **The minimum plugin version is declared.** A control that depends on a server flag is hidden when the flag is absent; no client fallback re-derives the rule.
