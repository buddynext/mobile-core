# UX skeleton: the same bones in every Wbcom app

Taken from the finished MediaVerse, Jetonomy and Learnomy apps, so Career Board, Listora, Eventonomy and the next app match them. `APP-SKELETON.md` covers folders and brand profiles. The look, the states and the premium bar are in the `wbcom-mobile-app` skill, `references/ux-kit-and-consistency.md`. This file covers where things live.

**The plugin is the source; the app is the frontend for its essential features.** Every rule, word, price, state and link comes from the site. If a flow is wrong in the plugin, fix the plugin first, then build the screen.

## 1. Tabs

Four or five, each with a fixed job:

| Slot | Job | Career Board | Listora | Eventonomy |
|---|---|---|---|---|
| 1 | Find | Jobs | Discover | Discover |
| 2 | A second way to find, only if members use it daily | none | Map | Feed (Pro) |
| 3 | What I kept or did | Saved, Applications | Saved | My Events |
| 4 | Alerts | bell on tab 1 | bell on tab 1 | Alerts |
| Last | Me | Profile | Account | Profile |

- Alerts are a tab or a bell on the first tab's header, never both.
- A tab the site has switched off disappears. The order never changes.

## 2. The five core screens

1. **Find (tab root).** Large header with actions at the end; search field; one row of chips; cards. The filter sheet button shows the number of results.
2. **Detail.** The card's data shows at once, then sections in this order: title and state, key facts, main content, place or people, reviews or discussion, related items. One main action is pinned at the bottom. Save and share sit in the header. Report and block sit in the overflow menu.
3. **Act (sheet).** Apply, register, contact, review. One sheet, one pinned button. Typed text survives an error or a close. The result is shown in the same sheet with one next step.
4. **Mine.** Segments when there is more than one list. Each row shows its state in the site's words and opens the exact item, including one that is closed or ended.
5. **Me.** Avatar and name, then the member's own things, then one row to Settings in the header.

## 3. Settings, in this order

Sites, Appearance, Language, Notifications, Privacy and safety (blocked members), About and legal, Account (sign out, delete account). A section with nothing in it is left out.

## 4. Behaviour every app shares

- **Offline.** Opens into saved content with the offline bar, using the site's last config and brand. The member stays signed in until the site refuses the login. The bar also appears when the signal drops while the app is open. Actions that need the site say so; nothing that can become wrong later (an application, a registration) is queued.
- **Every alert, push and link opens the exact item.** Closed, ended or removed items get a calm screen that says so, never "not found" for something the member saved or joined.
- **Website hand-off.** Uses `WebsiteRow` or `AvailableOnWebsite`, with the words and link the site sends.
- **Times** come in UTC and show in the site's timezone.
- **Same action, same place.** Save, share, report, block and withdraw look and behave the same in every app.

## 5. In the BuddyNext app

BuddyNext builds its own screens for each product (Amendment A2) and imports no product app. The bones stay the same:

- The product opens from its Discover tile. Its Find screen is a pushed list with a back button, not a tab.
- "Mine" lists open from that screen's header.
- Detail, Act and the calm screens follow sections 2 and 4 with the same kit pieces and the same order.
- Alerts, search, Settings, blocked members and sign-in are BuddyNext's own. A product never adds a second one.
- The product also appears where it belongs: feed card, Space tab, profile panel, search result, notification row.
- A product that is switched off is invisible everywhere.

## 6. Checking an app against this

Walk the five core screens in both the product app and BuddyNext, side by side at 390 px, light and dark. A difference in order, placement or wording is a bug, unless the app's `UX-PLAN.md` names the reason.
