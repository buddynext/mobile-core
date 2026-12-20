# mobile-core roadmap: what each kit release brings

Owned by the BuddyNext app session. Product terminals never edit the kit. They list a need as a kit request in their TASKS.md, and it lands here. Built from the locked Jetonomy, MediaVerse, Learnomy, Listora, Career Board and Eventonomy plans and the BuddyNext plan (2026-12-20). Sell Services is locked (SWS-KR-01 to 16): config path and shape in 1.6.0, entity types `service` and `order` in 1.6.0, the error-code copy map in 1.6.0, device registration in 1.9.0, and its attachment picker and upload queue is new item K8-7 in 1.8.0.

The file-level build plan for every item (files in the kit, tests, exports added to `index.ts`, the requests each one closes) is `buddynext-app/docs/app-plan/KIT-PLAN.md`. This file is the summary: **75 request ids from six apps (74 kit asks, one host request for BuddyNext) plus the Sell Services asks (SWS-KR-01 to 16, plan locked 2026-12-20) deduplicate into 29 kit items in five releases, and every request has a version.**

Every release is additive, follows `APP-STANDARD.md` and `APP-SKELETON.md`, has unit tests, is tagged so apps pin it, and ships a public tarball. An item an app needs before a release exists stays `blocked: kit <version>` in that app's plan.

## 1.6.0: foundation seams (first, because the layout moves depend on it)

**Shipped 2026-12-20 as v1.6.0** (K6-2 to K6-7). Not in it: the K6-5 frontend-only gate script and boundary test template (no spec for the gate yet; the ESLint preset already fails deep kit imports), and the per-product `disabled` copy map beyond the plugin's own message.
- ~~K6-1 Module contract~~ **Removed by amendment A2 (2026-12-20):** the BuddyNext app is standalone and builds its own bridges, so no product module packages exist. The requests JET-KR-10, MVA-KR-11, LST-KR-01, EVT-KR-07, KR-LRN-8 and KR-CB-1 are closed as not needed.
- **K6-2 Product-agnostic config reader and app gate:** the config path, namespace and key shape come from a product profile; `app_enabled` (Pro active and licence active), `features`, `auth`, `time`, `account`, `legal` and the plugin's `disabled` reason are read; every key fails closed; the calm "app not available" screen per reason; `/app/config` is revalidated with ETag and 304 on the existing route (no `config_version` key and no new plugin option). (JET-KR-06, MVA-KR-02, LST-KR-02, EVT-KR-06, KR-LRN-2, KR-CB-2)
- **K6-3 Entity types** for the shared cache patch: `album`, `collection`, `application`, `company`. (MVA-KR-13, KR-CB-3)
- **K6-4 Brand profile loader** for `app.config.ts` (APP-SKELETON section 3). (KR-CB-4)
- **K6-5 Shared dev tooling:** tsconfig, ESLint, Jest and Maestro presets, a `check` script, the frontend-only gate and the module boundary test template. (KR-LRN-10, KR-CB-16)
- **K6-6 `openOnWebsite` and the plain-text "Available on the website" row** (moved up from 1.10.0: the product plans' W1 and W2 hand-off items need it, so it cannot wait for 1.10.0). (JET-KR-04, MVA-KR-07, LST-KR-07, EVT-KR-04, KR-LRN-7, KR-CB-12)
- **K6-7 Time helpers:** format a UTC instant in the site's timezone from the config `time` block, a countdown anchored to the server clock, and the week start for a locale. (EVT-KR-12)

## 1.7.0: sign-in, sites and sign-out (shipped; the create-account door moves to a later release)
- **K7-1 The kit login screen,** driven by `/app/config` `auth`: password, providers, "Continue on the website", the Apple rule, create account; the scheme, namespace, password route and app name are parameters; a pre-sign-in terms slot; the address field starts empty and replaces. (JET-KR-03, MVA-KR-01, LST-KR-03, EVT-KR-03, KR-LRN-1, KR-CB-5)
- **K7-2 Site connect and saved sites** with a switcher. (same requests)
- **K7-3 401 reset and error boundary** with Retry. (MVA-KR-06, KR-CB-6)
- **K7-4 Site-scoped sign-out (new, found while planning):** today the kit's sign-out deletes only the SecureStore credential; the per-site query cache (memory and persisted) survives, and it is keyed per site, not per member, so the next member to sign in on the same site restores the previous member's cached feed, inbox and DMs. `signOutSite` clears the query client, the persisted cache, drafts, the outbox and the push token through a cleanup registry. (Listora LST-W1-06, BuddyNext BNA-W0-10)

## 1.8.0: local-first data (K8-1 to K8-4 shipped; K8-5, K8-6 and K8-7 move to a later release)
- **K8-1 Per-site, per-member MMKV storage** with a size cap and oldest-first eviction, wiped per site on sign-out, and a prefetch helper. (JET-KR-01, MVA-KR-03, LST-KR-04, EVT-KR-01, KR-LRN-3, KR-CB-7)
- **K8-2 Connectivity signal** into the query client's `onlineManager`.
- **K8-3 Offline outbox and drafts:** ordered sends, pending and failed states, retry with backoff, an idempotency key, terminal statuses, drafts that survive restarts. (JET-KR-02, MVA-KR-04, LST-KR-05, EVT-KR-02, KR-LRN-4, KR-CB-8)
- **K8-4 Conditional GET and `since`:** ETag and Last-Modified with 304 in the API client, and list merging. (JET-KR-09, LST-KR-09, EVT-KR-11, KR-LRN-6, KR-CB-9)
- **K8-5 `removeFromCollectionsEverywhere`** beside `patchEntityEverywhere`. (LST-KR-14)
- **K8-7 Attachment picker and upload queue** (SWS-KR-14).
- **K8-6 Freshness table and a query client factory** so no app invents its own `staleTime`.

## 1.9.0: push
- **K9-1 Device registration:** app id, platform, locale and site, with the route and field names as parameters (Listora, Career Board and Sell Services differ), permission helper, removal on sign-out. (JET-KR-05, MVA-KR-05, LST-KR-06, EVT-KR-05, KR-LRN-5, KR-CB-10)
- **K9-2 Tap router** for the contract `{type,id,url,site}` with each module's routes and legacy aliases from the module contract, site switching, and app links such as `eventonomy://event/{id}?site=`.
- **K9-3 A push invalidates exactly the data it names** (no polling).

## 1.10.0: shared UI
- **K10-1** cached image component (JET-KR-07, MVA-KR-09, LST-KR-08, EVT-KR-09, KR-LRN-7, KR-CB-11)
- **K10-2** skeleton variants (MVA-KR-12, EVT-KR-09, KR-CB-11)
- **K10-3** haptic map, motion tokens and swipe row (JET-KR-08, MVA-KR-08, LST-KR-10, EVT-KR-08, KR-CB-12)
- **K10-4** reaction picker (MVA-KR-08)
- **K10-5** translation runtime, per-brand string overrides and RTL helpers, with an adapter so an app on `react-i18next` (BuddyNext) keeps its runtime (MVA-KR-10, LST-KR-11, EVT-KR-10, KR-LRN-9, KR-CB-13)
- **K10-6** rich-text renderer for server HTML (bold, italic, links, lists; safe links only), shared by events, jobs, courses, listings and articles (KR-CB-14)
- **K10-7** authenticated file download and open, for resumes, certificates and attachments (KR-CB-15)
- **K10-8** current-location hook with permission states (LST-KR-12)

## Order and parallel work
- 1.6.0 comes first. Product terminals meanwhile run Expo 58, W1 broken flows and W2 removals; their hand-off rows need only 1.6.0's `openOnWebsite`.
- 1.7.0 and 1.8.0 can be built in parallel by the BuddyNext session; K8-1 needs K7-4's cleanup registry, so K7-4 lands first. 1.9.0 follows once the plugins' push payload items are on their development branches. 1.10.0 items are independent; if it grows too large it ships `1.10.0-rc.1` with K10-1 to K10-4 and `1.10.0` with all eight.
- Each release ends with a note in every app's PROGRESS.md listing the kit request IDs it closes.
