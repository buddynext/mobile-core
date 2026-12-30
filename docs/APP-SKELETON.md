# Wbcom app skeleton: one foundation for store apps, white label and custom work

Owner direction, 2026-12-20. These apps and plugins are not one-off builds. They are our foundation for:
- the free store apps site owners connect to;
- white-label apps;
- a future SaaS;
- custom solutions for owners who come to us.

Site owners use them as they want, and we customize on request. So every app and every plugin has to be organized, predictable and easy for a developer to extend, without forking.

Companion to `APP-STANDARD.md`, which covers quality. This file covers structure.

## 1. Where things are today (checked 2026-12-20)

- **Folder layouts differ.**
  - BuddyNext is a monorepo app at `apps/buddynext/` with `app/ features/ lib/ components/ hooks/`.
  - Jetonomy, MediaVerse, Learnomy, Eventonomy, Listora, Career Board and Sell Services sit at the repo root with `api/ app/ stores/ theme/ utils/ types/` (each with small extras).
- **Brand settings are static in five apps:** `app.json` only in BuddyNext, Jetonomy, MediaVerse, Eventonomy and Career Board.
- **Learnomy, Listora and Sell Services** use `app.config.js`, which can build several brands from one codebase.
- **The kit** (`@buddynext/mobile-core`) already ships:
  - the module contribution registry (`resolveContributions`);
  - theme building;
  - auth;
  - the app gate;
  - the shared cache helpers.

## 2. One app layout

Every app moves to this layout (in W0, alongside kit 1.5 and Expo 58):

```
app/                 routes only (expo-router); a route file wires a feature screen, nothing else
features/<name>/     one folder per feature: screens, components, queries, types, tests
modules/             product modules this app mounts (the BuddyNext app mounts several; a product app mounts its own)
lib/                 app-only helpers that are not a feature (env, analytics hooks)
brand/               the brand profile (section 3): the ONLY place names, ids, icons and colours live
docs/                ARCHITECTURE.md, DEVELOPER.md, app-plan/
```

- Shared code goes in the kit, not copied between apps. If two apps need it, it belongs in mobile-core.
- A product feature is written once as a module. Its standalone app and the BuddyNext app mount the same module, so the screens never drift.

## 3. Brand profiles (store apps, white label, SaaS)

- `app.config.ts` reads one brand profile from `brand/<profile>.ts`, chosen by an env variable or the EAS build profile. A profile holds:
  - app name and bundle id or package;
  - URL scheme;
  - icon, splash and store assets;
  - default accent;
  - optional locked site URL (a white-label app built for one site skips site connect);
  - the module list;
  - optional feature defaults.
- Our free store apps are simply the `default` profile. A white-label or custom app is a new profile, never a fork.
- Nothing in a screen hard-codes a name, colour, site or id. It reads them from the brand profile or from the site's `/app/config`.

## 4. Extension points for custom work

A developer customizes through these, in this order, and never by editing kit or module internals:
1. **Site settings** through `/app/config`: features on or off, branding, limits. These need no app change.
2. **The brand profile**: identity, modules and defaults.
3. **Theme tokens**: colours, type, radius and spacing, through the kit theme.
4. **String overrides** per brand, layered over the translation files.
5. **Module registration**: add, remove or reorder tabs, Discover tiles, feed card renderers, profile panels and settings rows through the contribution registry.
6. **A custom module** in `modules/` that registers its own routes and contributions.

Each extension point is documented in the kit README with a short example.

## 5. Developer friendliness

- Every repo has `docs/ARCHITECTURE.md` (layers and data flow) and `docs/DEVELOPER.md`. DEVELOPER.md covers:
  - setup in one command;
  - running against a local site;
  - adding a screen;
  - adding a module;
  - making a brand build;
  - testing;
  - releasing.
- TypeScript is strict. Public kit APIs have types and a one-line purpose, and the kit's `index.ts` is the only public surface (enforced by `boundary.test.ts`).
- Every app has the same scripts: start, typecheck, lint, test, and a check that runs all three.
- Every app's `npm run check` runs the kit's two source gates first: `mobile-core-check-peers` (native peers) and `mobile-core-check-standard` (the APP-STANDARD rules a source read can prove: kit error boundary, persistent hydrated saved sites, no `Alert`, `shouldRetryQuery`, no polling timers, `expo.updates.url`). Exceptions live in `.app-standard-allow` with a reason; see the kit README.
- One naming scheme: files in kebab-case, components in PascalCase, hooks as `useX`, and query keys from the kit helpers.
- Tests:
  - kit logic has unit tests;
  - every feature has at least a render and state test;
  - every app has a simulator smoke harness (Maestro, as Jetonomy uses).

## 6. The plugin side (same foundation)

Each plugin is the data source, and the app never re-implements a plugin rule. For apps and custom work, every plugin exposes the same contract, in the same shape:
- `GET /{ns}/v1/app/config`, with features, branding, auth, limits, `app_enabled` (Pro active and licence active), and `config_version`;
- the sign-in doors from the app auth standard (`~/.claude/workflows/wp-app-auth.md`);
- the push contract `{type,id,url,site}` with device registration;
- list routes with cursor pagination, card shapes and deltas (`APP-STANDARD.md` section 13).

Custom work on a plugin uses its documented hooks, filters and integration seams (Core-First and Integration Standards), never a patched copy. A new member-facing feature ships with its REST route in the same release, so every app and custom build can reach it. Each plugin keeps its manifest (`audit/manifest.json`) current, so a developer finds a hook or route without reading the code.

## 7. Done means

A repo meets this skeleton when:
- its layout matches section 2;
- its brand profile builds the store app;
- a second test profile builds with a different name, icon, accent and locked site, with no code change;
- ARCHITECTURE.md and DEVELOPER.md exist and are correct;
- `npm run check` runs `mobile-core-check-peers` and `mobile-core-check-standard`, and both pass.

Checking this is part of W0 for each app.
