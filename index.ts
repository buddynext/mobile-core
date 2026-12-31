/**
 * `@buddynext/mobile-core` — the shell.
 *
 * THIS FILE IS THE ARCHITECTURE'S ONE HARD RULE, made real.
 *
 * ARCHITECTURE.md: "modules import only `@buddynext/mobile-core`. Module -> module imports
 * are forbidden." That rule is only enforceable if there is exactly one door, and this
 * is it. A module reaching for `@buddynext/mobile-core/theme/primitives` is reaching past
 * the contract, and the lint rule (TG0.19) treats a deep import as the violation it is.
 *
 * So: everything a module may use is re-exported here, and nothing else is. If a symbol
 * is not in this file, modules cannot have it — that is a design decision each time,
 * not an oversight.
 *
 * API UNSTABLE until BuddyNext ships (ARCHITECTURE.md TG8). `private: true`, version
 * `0.0.0`, no publishing. Breaking changes are free until then; TG8 is *stabilise and
 * publish*, not *extract and restructure*.
 */

// ── Theme ────────────────────────────────────────────────────────────────────────
//
// `buildTheme` is exported; the colour maths behind it is not. A module has no reason
// to compute a contrast ratio — it asks for `colors.accentInk` and gets a token that is
// already proven readable. Exporting `adjustLightness` would invite a module to derive
// its own accent, which is exactly the F2/F3/F4 bug class the theme exists to prevent.
export { buildTheme, contrastPairs, AA_TEXT, AA_UI, DEFAULT_ACCENT } from './theme';
export { hasChosenScheme, resolveScheme } from './theme';
export type {
  AccentTokens,
  Colors,
  ColorSchemePref,
  ContrastPair,
  Correction,
  Diagnostics,
  Neutrals,
  ResolvedScheme,
  RGB,
  Scheme,
  ServerSchemeDefault,
  StatusFamily,
  Theme,
} from './theme';
// The React ThemeProvider/useTheme are NOT exported here — they import react-native and
// would pull it into the node jest barrel. The app imports them from
// `@buddynext/mobile-core/theme/ThemeProvider` directly (it is the shell, not a module, so
// the no-deep-import rule that binds modules does not apply to it).

// ── Registry ─────────────────────────────────────────────────────────────────────
//
// The resolver is exported because the host calls it at five call sites. Modules do not
// call it — they contribute claims and the host resolves them.
export { resolveContributions } from './registry/resolve';
export type {
  PinnedSlots,
  Resolution,
  Resolved,
  ResolveInput,
  ServerNavItem,
} from './registry/resolve';

// ── Cache ────────────────────────────────────────────────────────────────────────
//
// Modules DO use these: a module owns its own mutations, and `registerEntityScope` is
// how it tells core where its entities live without core having to know its key layout.
//
// `removeFromCollectionsEverywhere` drops a deleted/blocked/hidden entity from every cached list.
// `patchInData` / `removeInData` are exported for tests and for a module with a cache shape core has not
// met; `resetEntityScopes` is a test seam. None of those three is a normal call site.
export {
  patchEntityEverywhere,
  patchInData,
  removeFromCollectionsEverywhere,
  removeInData,
} from './cache/optimisticCache';
export type { Rollback } from './cache/optimisticCache';
export {
  isRef,
  registerEntityScope,
  resetEntityScopes,
  scopeFor,
  tag,
} from './cache/entities';
export type { EntityRef, EntityType, KeyScope, Tagged } from './cache/entities';
// Persistence policy — key by site, bust on version, exclude viewer-state, cap infinite
// lists to page 1. The app composes these into PersistQueryClientProvider.
export {
  capToFirstPage,
  persistBuster,
  persistKey,
  shouldPersistQuery,
} from './cache/persist';

// ── UI decisions (pure) ──────────────────────────────────────────────────────────
//
// The logic behind the UI kit. The COMPONENTS live in ./ui and are imported as
// `@buddynext/mobile-core/ui` (react-native, kept off the node barrel); these are the tested
// decisions they render — the F2 button treatment and the six-state async selection.
export { resolveButtonTreatment } from './ui/buttonStyle';
export type { ButtonTreatment, ButtonVariant } from './ui/buttonStyle';
export { errorView, resolveStaleBar, selectAsyncState, setStaleBarDefault } from './ui/asyncState';
export { afterRestart, backOrHome, restartAt } from './ui/navigation';
export { describeApiError, errorStatus, isNotFound, serverMessage } from './ui/describeApiError';
export type { ErrorCopy } from './ui/describeApiError';
export type { BackRouter } from './ui/navigation';
export type { AsyncInputs, AsyncState } from './ui/asyncState';
export { brandHeaderParts, fitLogo, pickLogo, siteBrandFrom } from './ui/siteLogoModel';
export type { SiteBrand } from './ui/siteLogoModel';

// ── Formatting (pure) ──────────────────────────────────────────────────────────────
export { parseTimestamp, relativeTime } from './format/relativeTime';

// ── Gate ─────────────────────────────────────────────────────────────────────────
//
// The host calls both gates: the app gate once at boot/resume, the module gate per
// module before mounting. Modules do not gate themselves — being unmounted is decided
// for them. `meetsMinimum` is exported because it is the shared fail-open version rule
// and a module's own compat check should use it rather than reinvent the direction.
export { evaluateAppGate } from './gate/appGate';
export type {
  AppConfig,
  AppConfigFetch,
  AppGateParams,
  AppGateReason,
  AppGateStatus,
} from './gate/appGate';
export { evaluateModuleGate } from './gate/moduleGate';
export type {
  ModuleGateContext,
  ModuleGateInput,
  ModuleGateStatus,
  ModuleTier,
} from './gate/moduleGate';
export { meetsMinimum } from './gate/semver';
// The boot handshake. Plain axios, outside React Query, never persisted — re-run every
// cold start and resume so a licence expiry is felt, not remembered.
export { bootstrapAppGate, fetchAppConfig } from './gate/bootstrap';
export type { FetchAppConfigOptions } from './gate/bootstrap';
// The resume predicate — which AppState edge re-runs the gate. Pure; the app's
// useAppResume hook feeds it the last significant state.
export { isResumeTransition } from './gate/resume';
export type { AppStateValue } from './gate/resume';

// ── API ──────────────────────────────────────────────────────────────────────────
//
// A module gets its clients through the registry the host builds — it never news up its
// own axios, so there is one credential source and one place a site switch tears down.
// `keysFor(moduleId)` is how a module namespaces every query key without restating its
// id. The site-key helpers are exported for the auth + persister layers (0.10, 0.18).
export { createClientRegistry } from './api/clients';
export type {
  AuthHeaderSource,
  ClientRegistry,
  ClientRegistryOptions,
} from './api/clients';
export { keysFor, moduleKey } from './api/queryKeys';
export { shouldRetryQuery } from './api/shouldRetryQuery';
export type { KeySegment } from './api/queryKeys';
export {
  credentialKey,
  normalizeSiteUrl,
  queryCacheKey,
  siteKey,
} from './api/siteKey';

// ── Auth (pure) ──────────────────────────────────────────────────────────────────
//
// The handshake LOGIC is node-safe and lives here. The RUNTIME (appSession.ts — it opens
// WebBrowser and touches SecureStore/Crypto) is imported by the app directly from
// `@buddynext/mobile-core/auth/appSession`, never through this barrel, so the native modules
// never enter the node test environment.
export {
  basicAuthHeader,
  buildAuthorizeUrl,
  parseAuthRedirect,
} from './auth/appPassword';
export type {
  AppCredential,
  AuthorizeParams,
  RedirectFailure,
  RedirectResult,
} from './auth/appPassword';
export { buildConnectUrl, parseBridgeRedirect } from './auth/connect';
export type { BridgeRedirectResult, ConnectParams } from './auth/connect';
export { FALLBACK_AUTH_CONFIG, fetchAuthConfig, sanitizeAuthBlock } from './auth/authConfig';
export type { AuthConfig, AuthProvider, FetchAuthConfigOptions } from './auth/authConfig';

// ── Session ──────────────────────────────────────────────────────────────────────
//
// The auth slice of session state (zustand/vanilla — no React). getAuthHeader is the
// synchronous source the client registry reads at request time; the app subscribes to
// `sessionStore` with zustand's useStore hook for the sign-in/out UI.
export { getAuthHeader, getCredentialSiteUrl, isSignedIn, sessionStore } from './session/sessionStore';
export { createSerialQueue } from './session/serial';
export { uploadRefusal, uploadTimeoutMs } from './upload/uploadRules';
export type { UploadCandidate, UploadRules } from './upload/uploadRules';
export { FILE_GONE, fileGoneError, isFileGone, pickedFileBlob } from './upload/pickedFile';
export type { SessionState } from './session/sessionStore';

// App-config slice: the site's `/app/config`, captured when the gate opens. `siteGmtOffsetMinutes`
// feeds relativeTime so calendar dates render in the community's timezone, not the device's.
// Module registry (§C2): one descriptor per module; `spineNavItems`/`discoverTiles` are the
// gate-filtered readers both nav surfaces use. The host app owns the concrete table.
export { discoverTiles, integrationStatuses, spineNavItems } from './registry/moduleRegistry';
export type {
  DiscoverTile,
  IntegrationStatus,
  ModuleDescriptor,
  SpineNavItem,
  SpineSpec,
  TileSpec,
} from './registry/moduleRegistry';

// `moduleContext` folds `integrations` into the flat `{features, partnerVersions}` shape the
// nav gate reads — a module descriptor's `flag`/`id` IS the integration key.
export { configStore, integrationLive, moduleContext, siteGmtOffsetMinutes } from './config/configStore';
export type {
  AppBranding,
  AppLegal,
  AppLocale,
  AppTime,
  CapturedConfig,
  ConfigState,
  IntegrationInfo,
  IntegrationsMap,
  RealtimeConfig,
} from './config/configStore';

// ── 1.6.0: product-agnostic config and gate ──────────────────────────────────────
//
// Any Wbcom product's `/app/config`, read into one shape (`app_enabled`, `features`,
// `auth`, `time`, `links`, `config_version`) with the brand profile's `unwrap` hook for
// products that have not shipped it yet, revalidated by ETag, and gated with a network
// failure kept apart from "the app is off". The BuddyNext-only gate above stays as it was.
export { conditionalGet, createConditionalCache } from './api/conditional';
export type { ConditionalCache, ConditionalResult } from './api/conditional';
export { productConfigPath, readProductConfig } from './config/productConfig';
export type { DisabledReason, ProductConfig, ProductProfile } from './config/productConfig';
export {
  bootstrapProductGate,
  clearProductConfigCache,
  evaluateProductGate,
  fetchProductConfig,
} from './gate/productGate';
export type {
  FetchProductConfigOptions,
  ProductConfigFetch,
  ProductGateParams,
  ProductGateReason,
  ProductGateStatus,
} from './gate/productGate';
export { gateCopyFor } from './gate/gateCopy';
export type { GateCopy, GateStrings } from './gate/gateCopy';

// Brand profiles (plain CommonJS so app.config.ts can require `@buddynext/mobile-core/brand`).
export { brandExpoConfig, defineBrand, resolveBrand } from './brand';
export type { BrandProfile } from './brand';

// Leaving the app safely: same-site website links and plain external links. The RN openers
// (`openOnWebsite`, `openExternal`) and the rows are on `@buddynext/mobile-core/ui`.
export { externalUrl, resolveWebsiteUrl } from './web/resolveWebsiteUrl';

// The pure half of RichText (`/ui`): the site's HTML subset as a block tree, HTML as plain text.
export { toEditable, toStored } from './ui/storedHtml';
export { DEFAULT_CONTENT_SCHEMES, decodeEntities, firstUrl, htmlToText, linkifyText, parseRichHtml, withPlainNames } from './ui/richTextModel';
export type { ContentScheme, RichBlock, RichInline, TextSegment } from './ui/richTextModel';

// Site time: the site's zone, the server's clock, the locale's week start.
export { minutesOfDay, openNow } from './format/openingHours';
export type { OpeningHoursDay, OpenNow } from './format/openingHours';
export { countdown, formatInSiteZone, serverNow, weekStart } from './format/siteTime';
export type { Countdown } from './format/siteTime';

// ── 1.7.0: sign-in, sites and sign-out ───────────────────────────────────────────
//
// The decisions behind the kit login screen (the screen and the site switcher are on
// `@buddynext/mobile-core/login`; `createAppSession` is on `.../auth/appSession`).
export { adoptAppPassword, looksLikeAppPassword, passwordLogin, readMintedCredential, resendConfirmationLink } from './auth/passwordLogin';
export type { PasswordLoginParams, PasswordLoginResult, ResendLinkResult } from './auth/passwordLogin';
export {
  passwordErrorKind,
  passwordErrorMessage,
  providerLabel,
  isSecureForPassword,
  accountLinks,
  selectDoors,
  siteUrlFromInput,
  legalLinks,
  termsGate,
} from './login/loginModel';
export type { LegalLinks, LoginDoors, PasswordErrorKind, TermsGate } from './login/loginModel';
// Saved sites and the storage seam they write through.
export { createSiteStore } from './sites/siteStore';
export type { SavedSite, SiteState, SiteStore, SiteStoreOptions } from './sites/siteStore';
export { verifySite } from './sites/verifySite';
export type { SiteVerdict, VerifySiteOptions } from './sites/verifySite';
export { createGatedStorage, createMemoryStorage } from './storage/keyValueStorage';
export type { KeyValueStorage } from './storage/keyValueStorage';
export { isSiteCacheKey } from './api/siteKey';
// The 401 reset and site-scoped sign-out.
export {
  attachUnauthorizedHandler,
  createUnauthorizedLatch,
  shouldResetOn401,
} from './session/unauthorized';
export type { UnauthorizedHandlerOptions } from './session/unauthorized';
export { registerSignOutCleanup } from './session/cleanup';
export type { CleanupContext, SignOutCleanup } from './session/cleanup';
export { leaveSites } from './session/leaveSites';
export { signOutSite, switchSite } from './session/signOutSite';
export type {
  ClearableQueryClient,
  SignOutOptions,
  SignOutReport,
  SwitchSiteOptions,
} from './session/signOutSite';

// ── 1.8.0: local-first data ──────────────────────────────────────────────────────
//
// Per-site storage, the disk cap, the connectivity signal, the outbox and drafts, conditional
// GET, and the app-password revoke. The React, native and persister pieces (`useOutbox`,
// `useConnectivity`, `openSiteStorage`, `startSitePersistence`, `startConnectivity`,
// `clearHttpCache`) are on `@buddynext/mobile-core/offline`.
export { planEviction } from './storage/evict';
export type { EvictionEntry } from './storage/evict';
export { createSiteStorage, siteStorageId } from './storage/siteStorage';
export type { AsyncStorageLike, MmkvLike, SiteStorage, SiteStorageBackend } from './storage/siteStorage';
export { capPersistedBytes, DEFAULT_PERSIST_CAP_BYTES } from './cache/persist';
export { idlePrefetch, mayPrefetch, prefetchNextPage } from './cache/prefetch';
export { createNextPageAsker, uniqueRows } from './cache/paging';
export type { IdlePrefetchOptions, InfiniteLike, PrefetchClient, PrefetchPolicy } from './cache/prefetch';
export { isGoodConnection, isMetered, isOnline, UNKNOWN_CONNECTION } from './net/quality';
export type { ConnectionState } from './net/quality';
export { createConnectivity, isNetworkError, isTimeoutError, trackConnectivity } from './net/connectivity';
export type { Connectivity, ConnectivityOptions } from './net/connectivity';
export { isTerminalStatus, nextRetryDelay } from './outbox/backoff';
export {
  createOutbox,
  IDEMPOTENCY_HEADER,
  isLiveSession,
  newIdempotencyKey,
  outboxKey,
  stopAllOutboxes,
} from './outbox/outbox';
export type { Outbox, OutboxHandler, OutboxItem, OutboxOptions, OutboxState, OutboxStatus, SendContext } from './outbox/outbox';
export { createDrafts, draftKey } from './outbox/drafts';
export type { Drafts } from './outbox/drafts';
export { clearConditionalCaches, withConditional } from './api/conditional';
export type { ConditionalHandle } from './api/conditional';
export { mergeSince, sinceParam } from './api/since';
export { scopedKey } from './api/siteKey';
export { createAppPasswordRevoke, revokeAppPassword } from './auth/revoke';
export { isCurrentCredential } from './session/unauthorized';
export { bindAppStateToFocus, createResumeRefetcher } from './ui/appFocus';
export type { AppStateLike, FocusManagerLike } from './ui/appFocus';
export type { UnauthorizedContext } from './session/unauthorized';

// 1.8.1: network state (pure parts; the hook is on /ui and /offline) and design tokens.
export { getNetworkState, isNetworkOffline, netInfoToNetworkState, pickNetworkSource, subscribeNetworkState, toNetworkState, UNKNOWN_NETWORK } from './net/networkState';
export { isSiteReachable, setSiteReachable, useSiteReachable } from './net/siteReachability';
export type { CellularGeneration, ExpoNetworkReading, NetInfoReading, NetworkState, NetworkStatus } from './net/networkState';
export { elevation, radius, space, tokens, type } from './theme/tokens';
export type { Tokens } from './theme/tokens';

// ── 1.9.0: push ──────────────────────────────────────────────────────────────────
//
// One object router the app fills (push taps, notification rows, search, deep links), the
// push tap decision, device registration against the product's route, and the per-push
// invalidation. The token, permission and tap listeners are on `@buddynext/mobile-core/push`.
export { createObjectRouter, numericScreen, sameSite, sitePath } from './push/objectRouter';
export type { ObjectRef, ObjectRouter, ObjectRouterOptions, ScreenFor } from './push/objectRouter';
export { actOnPush, routePush } from './push/routePush';
export type { PushActions, PushDecision, RoutePushOptions } from './push/routePush';
export {
  buildRegistration,
  pushAppId,
  createPushUnregister,
  registerPush,
  resetPushDevices,
  retryPendingUnregisters,
  pendingPushUnregisters,
  setPushDeviceStorage,
  unregisterPush,
} from './push/registerPush';
export type { PushRegistrationInput, PushRouteProfile, RegisterPushOptions } from './push/registerPush';
export { invalidateForPush, pushQueryKeys } from './push/invalidateForPush';
export type { InvalidatingClient, PushKeyMap } from './push/invalidateForPush';
