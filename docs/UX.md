# UX: the one rule book for every Wbcom app

Every app follows this file: BuddyNext, MediaVerse, Jetonomy, Learnomy, Eventonomy, Listora, Career Board, Sell Services
and any app after them. **There is no other list of design rules.** An app, a skill or a plan links here and never restates
a rule. An app keeps only facts about itself: its tabs, its plan, its screen scores, its list of finished screens.

A rule that is wrong or missing is changed here, in the same pull request as the kit part it concerns. Replace the old
wording; never add a second rule beside it.

The plugin is the source and the app is the frontend for its essential features. Every rule, word, price, state and link
comes from the site. If a flow is wrong in the plugin, fix the plugin first, then build the screen.

## 1. The look

1. **Three surfaces, by rule.** Grey page (`bg`) holds cards. A **card** (inset, radius 16) holds a bounded group. A **sheet** (white, edge to edge) holds an unbounded list. A **reader** page is white all over.
2. **Unbounded lists are sheets, not inset cards.** People, members, inbox, notifications, discussions. An inset card costs 32pt of row width, which wraps names beside a button.
3. **Detail pages open with a Hero on white, edge to edge**, then titled cards. This gives details a different outline from lists, so the app is not a page of identical boxes.
4. **One main action per page.** Details with a commit action get a sticky ActionBar. Report, share and save live in the header.
5. **One section title: sentence case, 17/700, ink, on the page above its card.** No uppercase grey labels. Uppercase survives only as the small type eyebrow (LISTING, EVENT).
6. **One object card** for courses, events, jobs, listings and every "my" or "saved" list: leading picture, date tile or logo, title, two meta lines, status, one corner action. It is the list form of the feed's object embed.
7. **Numbers get weight**: StatStrip (2 to 4 columns, 20/800).
8. **Chips filter one list. Tabs (SegmentedControl) switch between lists.**
9. **A fact with no value is not drawn.** No "not disclosed", no dash, no zero, no heading over nothing.
10. **Side gap is 16 everywhere**, feed cards included.
11. **Hairline border, no shadow** on cards. Shadow only on floating things (toast, sheet, new posts pill).
12. `surfaceSunken` never sits directly on `bg`. It is a well inside a white surface only.

## 2. Tokens

All in `theme/tokens.ts` and `theme/semantic.ts`. A screen never writes a raw size, weight or colour. The accent and the logo come from the site.

**Typeface:** the phone's own system font everywhere (SF Pro on iPhone, Roboto on Android), so text follows the
platform's Dynamic Type and accessibility settings. A site does not set the app's font and `/app/config` sends no font
key; only the accent and the logo are the site's (owner, 2026-12-28).

**Layout** (`layout`)

| Token | Value | Use |
|---|---|---|
| gutter | 16 | page side gap, card and sheet text inset |
| cardGap | 12 | between sibling cards in a list |
| sectionGap | 24 | between titled sections |
| titleGap | 8 | section title to its card |
| cardPad | 16 | inside Section cards (ObjectCard: 12) |
| innerGap | 12 | between items inside a card, icon to text |
| rowMin | 56 | row with leading (48 without) |
| leading | 40 | row avatar, IconDisc (48 in inbox and notifications) |
| tap | 44 | minimum real layout of any control |
| pageBottom | 32 | end of scroll content |

**Type roles** (`text`): size/line, weight, colour

| Role | Spec | Use |
|---|---|---|
| largeTitle | 30/36, 800, ink | tab root header |
| navTitle | 17/24, 700, ink | pushed header |
| heroTitle | 22/28, 800, ink | Hero title, status page title |
| bigStat | 26/32, 800, ink | one hero number (points total, review average) |
| stat | 20/26, 800, ink | StatStrip value |
| sectionTitle | 17/24, 700, ink | SectionTitle, sentence case |
| cardTitle | 16/22, 700, ink | ObjectCard and OptionCard title |
| rowTitle | 16/22, 600, ink | ListRow title, Fact text is 15/22, 600 |
| reading | 16/24, 400, ink | reader body (post, article, lesson, discussion) |
| body | 15/22, 400, ink | card text |
| rowSub | 14/20, 400, ink2 | row subtitle, chip label (600) |
| meta | 13/18, 400, ink2 or ink3 | times, counts, footers; form label is 13/18, 600, ink2 |
| eyebrow | 12/16, 700, accentInk, uppercase, 0.6 | object type only |
| caption | 12/16, 400, ink3 | stat label, counters |
| button | 16/22, 600 (block), 14/20, 600 (small) | |

Allowed sizes: 12, 13, 14, 15, 16, 17, 20, 22, 26, 30 (10 only in the count badge). Allowed weights: 400, 600, 700, 800.

**Radius**: card 16; thumb, tile, input, button, well, chat bubble 12 (bubble 16); small thumb 8; chip and small button 999; discs round. Nothing else.

**Borders**: card and sheet edge `line` hairline; input and outline button `lineStrong` 1; selected option `accentBorder` 1.5.

**Colours by token** (light / dark values come from `semantic.ts`, never a hex in a screen)

| Job | Token |
|---|---|
| page | `bg` |
| card, sheet, reader page, hero, bars | `surface` |
| well inside a surface, IconDisc, Thumb fallback, skeleton | `surfaceSunken` |
| text | `ink`, `ink2`, `ink3` |
| links, tappable facts, icons in discs, eyebrow | `accentInk` |
| main button fill and its label | `accent` + `accentFg` (white) |
| free, passed, plus points, open | `success` |
| minus points, delete, leave, failed | `danger`; fill is `dangerFill`; warning card `dangerBg` |
| chat: incoming / outgoing | `surface` + `line` / `accent` + `accentFg` |

Dark mode: a filled accent always carries a white label. The kit darkens the fill and keeps the hue. Fills take fill tokens
(`accent`, `dangerFill`); `accentInk` and `danger` are for words and icons only.

## 3. Parts

A missing part is added to the kit, never copied into an app. "App" below means a part an app builds from kit parts.

| Part | Props | Used by |
|---|---|---|
| `Section` | title, action, footer, fields | details, forms, About panels |
| `ListSection` | title, action, footer, leadingSize (40, 48) | settings family, You, Discover, curriculum, services, related |
| `inCard(count, render, {leadingSize})` |  | bounded virtual lists: licences, devices, group members |
| `inSheet(render, {leadingSize})` | white edge to edge slice, hairline from the text | every unbounded row list |
| `SectionTitle` | children | all |
| `sectionPage` |  | card pages |
| `Hero` | cover, coverAspect (16:9, 3:1), leading, overlap, eyebrow, title, subtitle, onSubtitlePress, tags, children | profile, space, all details |
| `StatStrip` | items[2..4] {value, label, onPress} | member, You, course, points, leaderboard, quiz result, listing reviews |
| `Fact` | icon, text, note, tone, onPress, action | Details cards |
| `IconDisc` | icon, tone, directional | navigation and settings rows, status pages (size 64) |
| `ActionBar` | children, note | job, course, listing, lesson, quiz, job apply, contact |
| `ObjectCard` | leading, eyebrow, title, meta[0..2] {icon, text}, status {text, tone}, end, action, footer, onPress | all object lists |
| `Thumb` | uri, icon, size (40, 48, 56, 88), round, logo | ObjectCard, Hero leading, related rows |
| `ProgressBar` | value 0..1, label | course, my courses, lesson, quiz, profile completion |
| `EmptyState` | icon, title, message, action (icon in a 64 disc) | all empty and status pages |
| `DateBlock` (app) | | event cards and event Hero |
| `PostCard`, `RsvpPanel`, `ListingReviews` (app) | | feed, event, listing |

Also shared: `ScreenHeader`, `SiteLogo`, `SiteBrandTitle`, `AppBrandMark`, `Button`, `FormField`, `Chip`, `SegmentedControl`, `OptionCard`, `Sheet`, `FormSheet`, `ConfirmSheet`,
`Toast`, `AsyncBoundary`, `ListRow`, `Avatar`, `RichText`, `OfflineBar`, `WebsiteRow`, `AvailableOnWebsite`.

## 4. Page templates, top to bottom

1. **Tab root**: ScreenHeader large (title, up to 3 actions) / SearchField / ChipRow / content / tab bar. The first tab's title is the site's identity (`brand`, see "Site identity" below); the other tabs keep their own titles.
2. **Card list** (courses, events, jobs, listings, saved, my lists, explore): header / SearchField / ChipRow or SegmentedControl / ObjectCard or PostCard list, gutter 16, gap 12 / EmptyState.
3. **Row list** (people, inbox, notifications, discussions, members): header / SearchField / ChipRow / optional ListSection of action rows / SectionTitle (count or day) / rows through `inSheet` / EmptyState.
4. **Detail** (event, job, listing, course, album, badge, ticket, membership): header with the plain noun, save, share, menu / Hero / StatStrip when there are numbers / the main action card when it has states (event reply) / Section "Details" of Facts / Section "About" (RichText, 6 lines then Read more) / module sections (ListSection) / ActionBar.
5. **Profile** (member, space): header / Hero with cover 3:1, avatar overlap, name, tags, bio, StatStrip, one action row (one filled, rest outline or icon) / sticky SegmentedControl / tab content: PostCards on grey, or Sections.
6. **Form**: header (close for a modal; text action for composers: post, topic, space, album, group, profile) / Section per field group with title / footer help / for requests (apply, contact, email, password, handle, delete) one block Button under the last card, or ActionBar when the form is longer than a screen.
7. **Settings**: header / ListSection groups, IconDisc leading, chevron, Switch or value trailing, footer help / destructive group last and alone.
8. **Conversation**: header with avatar and name / day caption / bubbles / composer bar on `surface`.
9. **Reader** (post, discussion, article): white page / author row / title / body in `reading` / action row / hairline / SectionTitle "Comments 12" / comment rows / reply bar.
10. **Player** (lesson, quiz, story): media edge to edge / position line and ProgressBar / title and body / ActionBar (previous, main, next).
11. **Status** (empty, no access, two-factor off, verify email, on hold, not found): centred IconDisc 64, heroTitle, body text, one Button, other choices as text links.

### Site identity (owner, 2026-12-29)

The same in every app, from WordPress Site Identity, read with `siteBrandFrom(branding, siteTitle)` from the `/app/config`
`branding` block (`site_icon_url`, `logo_light_url`, `logo_dark_url`; an older plugin sends only `logo_url`, read as the light logo).
The light logo is the owner's own app logo when one is set (plugin setting or white label), else the theme's Custom Logo; with
the owner's own, `logo_dark_url` is empty, so dark mode uses the tile.
The name (owner, 2026-12-30) is the app name the owner set (`app_name`), else the WordPress Site Title, on the first tab and
on sign-in alike: `siteBrandFrom` applies it, and the header's `title` is `brand.name`.

- **First tab**: `ScreenHeader large brand={…}`: the square site icon (32) and the site name, actions at the end. No icon: the
  logo for the scheme, fitted to its shape (max 140 wide, room for three actions on a 360pt phone); a squarish logo
  (narrower than 3:2, a mark that does not spell the name) gets the name beside it. Neither: the name alone. The name shows
  while a logo loads, and a picture that fails leaves the name. A long name ends in "…".
- **Sign-in**: `SiteLogo`, centred, max 200x56, its box fitted to the logo's shape. Light mode: the light logo. Dark mode: the
  dark logo; with none, or when it fails to load, the light logo on a `logoTile` that hugs it.
- **Before a site is known** (the age question, "Connect to your community"): `AppBrandMark`, the app's own brand-kit icon (56)
  and name, from the app's profile (`LoginProduct.brandIcon`, `AgeGate brand`). A white-label profile passes its own; a build
  locked to one site shows that site's logo once it has been seen, and the app's mark until then.
- **Starting up** (owner, 2026-12-30): the native splash is the app's mark, 200 wide, on white, and in dark mode the
  same mark on the dark page colour; Android's notification icon is the monochrome mark tinted with the accent. Both
  come from `brandExpoConfig` (an app with its own app.config calls `withNativeMarks` last). While fonts, the session,
  the config or the age answer load, the app shows `BootScreen brand={APP_BRAND}`: the app's mark and a spinner. Never
  a bare name, a bare spinner or a blank screen.
- **Site switcher**: each saved site's icon, else its initials, never the logo.
- An app never draws a logo itself: no fixed logo box, no white `View` behind a logo.

Loading uses the template's own skeleton (Hero block, ObjectCard, sheet row) at final height. Every empty page has an icon and one next step.

## 5. Where things live

**Tabs.** Four or five, each with a fixed job:

| Slot | Job | Career Board | Listora | Eventonomy |
|---|---|---|---|---|
| 1 | Find | Jobs | Discover | Discover |
| 2 | A second way to find, only if members use it daily | none | Map | Feed (Pro) |
| 3 | What I kept or did | Saved, Applications | Saved | My Events |
| 4 | Alerts | bell on tab 1 | bell on tab 1 | Alerts |
| Last | Me | Profile | Account | Profile |

- Alerts are a tab or a bell on the first tab's header, never both.
- A tab the site has switched off disappears. The order never changes.

**The five core screens**

1. **Find (tab root).** Large header with actions at the end; search field; one row of chips; cards. The filter sheet button shows the number of results.
2. **Detail.** The card's data shows at once, then sections in this order: title and state, key facts, main content, place or people, reviews or discussion, related items. One main action is pinned at the bottom. Save and share sit in the header. Report and block sit in the overflow menu.
3. **Act.** Register, contact, review: a sheet. Apply, with several fields: a Form page. One pinned button either way. Typed text survives an error or a close. The result is shown in the same place with one next step.
4. **Mine.** Segments when there is more than one list. Each row shows its state in the site's words and opens the exact item, including one that is closed or ended.
5. **Me.** Avatar and name, then the member's own things, then one row to Settings in the header.

**One rule in every app (owner, 2026-12-28).** The apps are the front end of WordPress plugins, so each rule below
holds the same way in every plugin and app:
- *Delete account.* When members delete their own account, everything they posted goes with it: posts, replies,
  reviews and ratings, media and listings. Nothing is kept anonymised. The plugin does the deleting, after the
  confirmed request; the delete screen says so in the site's own words. The site owner's setting still decides
  deletions the owner files.
  The deleting runs in the background through Action Scheduler, in small batches with one step queuing the next,
  so a very active member's account never times out or stops halfway; it resumes where it stopped.
  Two steps, no typed DELETE: Delete account shows the warning (what goes, what is kept, the date), then asks for
  the account password. The right password starts the wait at once. "I don't know my password" asks the site to
  email a confirmation link instead, and opening it starts the wait; while that link is unopened, Settings still
  offers the password beside Cancel. A wait guards against mistakes: deleting starts 7 days later (the site owner
  can change the wait with a filter). Until then the account is paused, so it can't post and is hidden from
  others; the member gets one email with the date and a Cancel link, and the app's Settings shows the date and
  Cancel deletion. Cancelling restores everything and sends one email saying so.
- *Delete post.* Deleting a post deletes the whole post: every photo or file in it, and its activity item in the
  feed. Deleting a photo or file deletes its activity item too. No orphan media, no empty activity.
- *Long choice lists.* A filter or form choice with too many options for pills opens a searchable vertical list,
  never a sideways strip. Use the kit's `ChoiceField`: over 12 choices it searches on the phone; pass
  `onSearch` when the site has more than it sends at once, and `options` become the site's answer.

**Settings order.** Sites, Appearance, Language, Notifications, Privacy and safety (blocked members), About and legal, Account (sign out, delete account). A section with nothing in it is left out.

## 6. Behaviour every app shares

- **Offline.** Opens into saved content with the offline bar, using the site's last config and brand. The member stays signed in until the site refuses the login. The bar also appears when the signal drops while the app is open. Actions that need the site say so; nothing that can become wrong later (an application, a registration) is queued.
- **Every alert, push and link opens the exact item.** Closed, ended or removed items get a calm screen that says so, never "not found" for something the member saved or joined.
- **Website hand-off.** Uses `WebsiteRow` or `AvailableOnWebsite`, with the words and link the site sends.
- **Times** come in UTC and show in the site's timezone.
- **Same action, same place.** Save, share, report, block and withdraw look and behave the same in every app.
- **The same thing agrees everywhere.** A save, follow or join made on one screen shows at once on every other screen (`cache/`, matched on type and id).
- **Act at once only when the site is almost sure to agree** (react, follow, save, mark read, delete). A report waits for the answer; an upload shows real progress.
- **Already done is success.** A 404 on delete or a 409 on join or report means the site already agrees: show the final state, do not roll back and do not show an error. Never lose what the member typed.
- **Typed text is never lost.** A form over saved data uses `useDraft`, so a reload cannot replace what was typed. Leaving a page with unsaved changes asks "Discard your changes?" through `useLeaveGuard`; nothing changed, or just saved, never asks. A member who was signed out is never held on the page. A page that keeps its own draft does not ask.
- **Sign-in doors** (owner, 2026-12-30). With the password form, "Continue on the website" is a small text link right under the form (and under its error, which may say to continue on the website), never a second button; the "or" line shows only when social buttons sit under the form. Without the form, the website is the main button. Either way it waits for the terms and is disabled while a sign-in runs. On web the door is hidden when the form works. Kit: `WebsiteDoor`, decided by `websiteDoorKind`.
- **A site that will not open here is never a dead end.** The kit's `GateScreen` everywhere: the reason, Open on the website when the app is off, and a way to another site (or Sign out when the app is locked to one).
- **Text from the site shows as written.** Titles and names pass through `decodeEntities` once, where the answer arrives, never screen by screen. `withPlainNames`, a response interceptor in the API client, does every name.
- **Nothing traps the member.** Back always leads somewhere (`backOrHome`), an error offers Retry, a removed item says so and offers a way on. A menu for an item appears only once that item has loaded. Leaving an account or a community closes every page of it (`restartAt`), so swiping back never shows the old one.
- **On a desktop browser the app is one 440px column.** The root wraps `ToastProvider` and the sheet host in the kit `WebFrame` (inside the `ThemeProvider`), so a toast or a sheet is as wide as the column, never the window.
- **Confirm** through `ConfirmSheet`, never `Alert`, which does nothing on the web build. An app with screens that open as sheets wraps its screens in `SheetHosts`, or an iPhone shows neither the question nor a toast over them.

## 7. Browsing without signing in

Career Board, Listora and Eventonomy open for everyone (owner, 2026-12-22): finding a job, a listing or an event is what these plugins are for.

An app may also open for guests when the plugin's own site setting allows it (owner, 2026-12-29). Learnomy: when the academy is not private (`private_academy` false in `/app/config`), guests browse the catalog and course pages; sign-in is asked only to enroll or learn. A private academy asks for sign-in first.

- After the site is connected, the app opens on the Find tab. Sign-in is offered, never forced.
- Guests can use Find, search, filters, map, Detail, reviews, share and the external links the site sends.
- Sign-in is asked at the moment it is needed: save, apply, register, review, contact when the site requires it, report, and the Mine and Alerts screens. A sheet says why in one line. After sign-in the member returns to the same item and the action continues.
- Mine and Alerts show one calm sentence and a sign-in button to guests, never an error.
- The site decides what a guest sees. A members-only item or a private site shows the site's own words and a sign-in button.
- Signed-in requests are not sent for guests. Guest data and member data never share a saved cache, and signing out returns to browsing.

## 8. Every button

1. Does something visible within 100 ms: pressed state, then the result or a spinner.
2. Label or icon says exactly what happens. Icon-only buttons have an accessibility label.
3. Tap target is at least 44x44 pt, and is not crowded by a neighbour (8 pt gap minimum).
4. Destructive actions confirm or offer Undo. Nothing irreversible on a single tap.
5. Disabled only with a visible reason; otherwise hidden (member-first, no dead controls).
6. Same action looks the same everywhere (one Follow, one Like, one Share pattern).
7. Haptic on meaningful actions (react, save, follow, send, post), never on plain navigation.

## 9. Every section

1. Loading: skeleton in the final layout, not a centered spinner on a blank page.
2. Empty: a reason and one next step. Never a blank area or a raw "No data".
3. Error and offline: says what happened and offers Retry; cached content stays visible.
4. Nothing jumps: images reserve their space; lists keep their place on refresh and back.
5. Spacing, type and alignment follow the kit tokens: no cramped rows, no wrapped buttons,
   no clipped or overflowing text, one-line titles truncate with an ellipsis.
6. Dark mode: no dark text on dark fills, no pure-white glare blocks, every icon visible.
7. Large text (accessibility sizes): nothing clipped or overlapped; rows grow.
8. Right-to-left: layout and swipe directions mirror.
9. Pull to refresh where content changes; infinite lists load ahead, no "Load more" button.
10. Real content shape: long names, 0 and 10k counts, missing avatars, very long posts.
11. Body text is never capped at large text; only labels in fixed places are. No fixed heights, only minimum heights.
12. Motion stops when the phone asks for reduced motion. The result of a tap is announced to screen readers.

## 10. Rules learned from QA

Add one each time a bounce teaches something.

- A presented modal closes with ✕ (`ScreenHeader onClose`), never a back chevron.
- Never nest a Pressable inside a Pressable; place them side by side. The inner one can swallow the outer tap, and on iOS an accessible parent folds its children into one element, so the inner button is neither tappable nor found by VoiceOver. Check child components too: a control overlaid on media (mute, play, remove) is a sibling of the media's button in an absolute layer with `pointerEvents="box-none"`, the picture layer `pointerEvents="none"` (MediaVerse Home video mute, 2026-12-21).
- Dark mode: a filled accent always carries a white label. The kit darkens the fill and keeps the hue; never hand-pick a label colour.
- A fill takes a fill token: `accent` under `accentFg`, `dangerFill` under white. `accentInk` and `danger` are ink (text, icons) and never a `backgroundColor`: dark `accentInk` is a light violet, white on it is 3.88:1 (BuddyNext sim pass, 2026-12-21). Kit and app source gates hold it.
- A label in a fixed-width tile (story ring, space tile, badge) caps its growth with the kit's `RAIL_LABEL_MAX_SCALE`; a wider rail card widens at large text and grows taller. iOS cannot hyphenate, so an uncapped label splits mid-word ("Desig/n").
- A tap target is 44pt of real layout, not `hitSlop`: the web build ignores `hitSlop` (kit Chip).
- Every tab root uses the kit `ScreenHeader large`: one row, title at the start, actions at the end.
- An item the member just acted on (followed, saved, joined) stays in view showing the new state with undo, until the next fetch. It never vanishes on the tap.
- A gallery post is one post: a swipe carousel, 1/N, and the feed never splits it into one post per photo.
- No dead controls: an action with no server route is hidden, not shown disabled.
- Signed-in queries are `enabled` only while signed in. A tab-shell query that fires during the signed-out redirect gets the site's HTML back and throws (Jetonomy, web build).
- A dev seed must register the site the way a real sign-in does (the site store), or "site down" and relaunch tests land on the connect screen instead of the offline state.
- Never draw a blank row: a notification (or any list item) whose text comes back empty falls back to its type label, and the empty text is filed against the plugin that wrote it.
- Filters and sort sit in one row that scrolls sideways, edge to edge, with the chosen chip kept in view. Never a second row (owner, 2026-12-22). Tags that do not fit become "+2".
- A list card carries one badge at most, on the photo. Open or closed is coloured text, not a pill. No hole beside or below the photo, and no cut-off description (Listora, 2026-12-22).
- A chip or suggestion that can only lead to an empty screen is not offered: leave out types, categories and places without content (Listora, "Event" with 0 listings).
- Pull to refresh uses the kit's `useRefreshControl`. `refreshing={isRefetching}` also flashes the spinner on background refreshes. If the app binds React Query's focus manager, pass `refetchOnResume: false`.
- No style function on `Pressable`: RN 0.88 drops the layout it returns (size, row, centring) on phones, and the web build does not show it. Use a children function with a styled `View`. Find them with `grep -rnE "style=\{\(\{ ?pressed"`.
- A card about something else (my review of a place) names that thing first and opens it.
- Search suggestions lie over the page and close on a tap beside them. They never push the filters or the list down (Listora, 2026-12-22).
- A loading placeholder starts at the same height as the first real row, count line included. Measure both; a difference is a jump (Listora, 2026-12-22).
- An empty page offers the step that undoes its cause: "Clear search" after a search, "Clear filters" only when a filter is on. Every empty page has an icon.
- A photo that is loading or missing uses the skeleton tone, never the page background: in dark that is a black hole.
- A form's defaults follow a sign-in that happens while it is open, and Submit stays active and says what is missing.

## 11. Products inside the BuddyNext app

BuddyNext builds its own screens for each product (Amendment A2) and imports no product app. The bones stay the same:

- The product opens from its Discover tile. Its Find screen is a pushed list with a back button, not a tab.
- "Mine" lists open from that screen's header.
- Detail, Act and the calm screens follow sections 2 and 4 with the same kit pieces and the same order.
- Alerts, search, Settings, blocked members and sign-in are BuddyNext's own. A product never adds a second one.
- The product also appears where it belongs: feed card, Space tab, profile panel, search result, notification row.
- A product that is switched off is invisible everywhere.

## 12. Checking a screen

`tooling/uxLock.ts` holds the rules a finished screen's source is tested against. An app's `lib/uxLock.test.ts` lists its
finished files and calls `brokenRules(source)` for each. A file never leaves the list.

Look at every screen in light, dark, right to left and large text, at 390 wide, and with a 2,000 row list. Walk the five core
screens in the product app and in BuddyNext side by side: a difference in order, place or wording is a bug, unless the
app's own plan names the reason.

**Verdict on a card.** PASS or FAIL, per item: what was tapped or viewed, what happened, the rule above,
and how the reference app does it. Screenshot in light and dark for every FAIL.
