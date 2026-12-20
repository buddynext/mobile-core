# mobile-core roadmap: what each kit release brings

Owned by the BuddyNext app session. Product terminals never edit the kit. They list a need as a kit request in their TASKS.md, and it lands here. Built from the locked Jetonomy, MediaVerse, Learnomy and Career Board plans (2026-12-20). The Learnomy, Eventonomy, Listora, Career Board, Sell Services and BuddyNext requests are added as their plans lock.

Every release is additive, follows `APP-STANDARD.md` and `APP-SKELETON.md`, has unit tests, and is tagged so apps pin it. An item an app needs before a release exists stays `blocked: kit <version>` in that app's plan.

## 1.6.0: foundation seams (first, because the layout moves depend on it)
- **Module contract v1:** how a product module registers routes, tabs, Discover tiles, feed card renderers, profile panels, settings rows and push routes through the existing contribution registry. Used the same way by a standalone app and by the BuddyNext app. (JET-KR-10, MVA-KR-11)
- **Product-agnostic config reader and app gate:**
  - the namespace and the config path come from the brand profile (today they assume BuddyNext);
  - it reads `app_enabled` (Pro active and licence active), `features`, `auth`, `time` and `config_version`;
  - the calm "app not available" screen. (JET-KR-06, MVA-KR-02)
- **Entity types for the shared cache patch,** album included. (MVA-KR-13)
- **Brand profile loader** for `app.config.ts` (APP-SKELETON section 3).
- **Shared dev tooling:** tsconfig, ESLint, Jest and Maestro presets plus a `check` script, so every app runs the same gates. (KR-LRN-10, Career Board dev-tooling request)
- **Site settings freshness:** `/app/config` is revalidated with ETag/304 on the existing route. There is no separate `config_version` key and no new plugin option. (Decision 2026-12-20; Learnomy PLAN-AUDIT finding 12)

## 1.7.0: sign-in and sites
- The kit login screen, driven by `/app/config` `auth`: password, providers, "Continue on the website", and Sign in with Apple wording. (JET-KR-03, MVA-KR-01)
- Site connect and saved sites with a switcher. The address field replaces prefilled text.
- **401 reset:** clears the stored credential and returns to sign-in.
- **Error boundary** with Retry. (MVA-KR-06)

## 1.8.0: local-first data
- **Per-site storage:** MMKV-backed persister with a size cap, eviction, and a prefetch helper. (JET-KR-01, MVA-KR-03)
- **Offline outbox:** ordered sends, pending state, retry, and drafts that survive restarts. Comes with a connectivity signal. (JET-KR-02, MVA-KR-04)
- **Conditional GET in the API client:** ETag/304 and `since` deltas. (JET-KR-09)

## 1.9.0: push
- **Device registration:** app id, platform, locale and site.
- **Tap router** for the contract `{type,id,url,site}`, with each module's routes from the module contract. (JET-KR-05, MVA-KR-05)

## 1.10.0: shared UI
- cached image component (JET-KR-07, MVA-KR-09)
- `openOnWebsite` helper and row, with the plain-text "Available on the website" (JET-KR-04, MVA-KR-07)
- haptic map, swipe row and reaction picker (JET-KR-08, MVA-KR-08)
- skeleton variants (MVA-KR-12)
- translation runtime, per-brand string overrides and RTL helpers (MVA-KR-10)
- rich-text renderer for server HTML (bold, italic, links, lists; safe links only), shared by events, jobs, courses and listings (Career Board request; Eventonomy has an app-local copy to replace)
- authenticated file download and open, for resumes, certificates and attachments (Career Board request)

## Order and parallel work
- 1.6.0 comes first. Product terminals meanwhile run Expo 58, W1 broken flows and W2 removals, none of which need the kit.
- 1.7.0 and 1.8.0 can be built in parallel by this session. 1.9.0 follows once the plugins' push payload items are on their development branches.
- Each release ends with a note in every app's PROGRESS.md listing the kit request IDs it closes.
