/**
 * Saved sites (K7-2): every site the member has connected, which one is active, kept in a
 * `KeyValueStorage`. zustand/vanilla, so it is node-testable; the app reads it with
 * zustand's `useStore`. Sites are deduped by `siteKey`, so `http://x.com/` and `http://x.com`
 * are one site. Credentials are not here: they stay in the secure store, keyed per site.
 */

import { createStore, type StoreApi } from 'zustand/vanilla';

import { normalizeSiteUrl, siteKey } from '../api/siteKey';
import type { KeyValueStorage } from '../storage/keyValueStorage';
import { savedSiteBrand } from './verifySite';

export interface SavedSite {
  siteUrl: string;
  name: string;
  logo?: string;
  /** The theme's dark-mode logo. */
  logoDark?: string;
  /** The square site icon: the switcher's picture. */
  icon?: string;
  accent?: string;
  /** Epoch ms. */
  lastUsed: number;
}

export interface SiteState {
  sites: SavedSite[];
  activeSiteUrl: string | null;
  hydrated: boolean;
  /** Load saved sites from storage. Safe to call more than once. */
  hydrate(): Promise<void>;
  /** Add or update a site (by site key) and make it active. */
  addSite(site: Omit<SavedSite, 'lastUsed'>): Promise<void>;
  /**
   * Bring a saved site's name, logos and icon up to date from its app-config (`config.raw`), so
   * the switcher shows what the header shows after the owner changes them. Call it whenever the
   * app reads a site's config. A site that is not saved, or an answer that is not an object (an
   * error page), is left alone; order and active site stay.
   */
  refreshSite(siteUrl: string, raw: unknown): Promise<void>;
  /** Make a saved site active. */
  setActive(siteUrl: string | null): Promise<void>;
  /** Forget a site. When it was active, no site is active. */
  removeSite(siteUrl: string): Promise<void>;
}

export type SiteStore = StoreApi<SiteState>;

export interface SiteStoreOptions {
  storage: KeyValueStorage;
  /** Storage key. Defaults to "kit.sites". */
  key?: string;
  now?: () => number;
}

interface Stored {
  sites: SavedSite[];
  activeSiteUrl: string | null;
}

function parse(raw: string | null): Stored {
  try {
    const value = raw ? (JSON.parse(raw) as Partial<Stored>) : {};
    const sites = Array.isArray(value.sites)
      ? value.sites.filter((s): s is SavedSite => !!s && typeof s.siteUrl === 'string' && typeof s.name === 'string')
      : [];
    const active = typeof value.activeSiteUrl === 'string' ? value.activeSiteUrl : null;
    return { sites, activeSiteUrl: active };
  } catch {
    return { sites: [], activeSiteUrl: null };
  }
}

export function createSiteStore({ storage, key = 'kit.sites', now = Date.now }: SiteStoreOptions): SiteStore {
  const store = createStore<SiteState>((set, get) => {
    const save = async (sites: SavedSite[], activeSiteUrl: string | null) => {
      set({ sites, activeSiteUrl });
      await storage.setItem(key, JSON.stringify({ sites, activeSiteUrl }));
    };
    const same = (a: string, b: string) => siteKey(a) === siteKey(b);
    // One read from storage, shared by every caller. Every write awaits it first, so a write made before the app's
    // start-up read (or racing it) never saves from the empty list and drops the other saved sites.
    let loading: Promise<void> | null = null;
    return {
      sites: [],
      activeSiteUrl: null,
      hydrated: false,
      hydrate: () => {
        if (get().hydrated) {
          return Promise.resolve();
        }
        // Shared only while in flight: once settled, a store set back to not hydrated (an app restart in tests, a
        // failed read) reads storage again.
        loading ??= storage
          .getItem(key)
          .then((raw) => set({ ...parse(raw), hydrated: true }))
          .finally(() => {
            loading = null;
          });
        return loading;
      },
      addSite: async (site) => {
        await get().hydrate();
        const siteUrl = normalizeSiteUrl(site.siteUrl);
        const entry: SavedSite = { ...site, siteUrl, lastUsed: now() };
        const rest = get().sites.filter((s) => !same(s.siteUrl, siteUrl));
        await save([entry, ...rest], siteUrl);
      },
      refreshSite: async (siteUrl, raw) => {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
          return;
        }
        await get().hydrate();
        const match = get().sites.find((s) => same(s.siteUrl, siteUrl));
        if (!match) {
          return;
        }
        const { name, logo, logoDark, icon } = savedSiteBrand(raw as Record<string, unknown>);
        const next: SavedSite = { ...match, name: name ?? match.name, logo, logoDark, icon };
        if ((['name', 'logo', 'logoDark', 'icon'] as const).every((k) => next[k] === match[k])) {
          return;
        }
        await save(
          get().sites.map((s) => (s === match ? next : s)),
          get().activeSiteUrl
        );
      },
      setActive: async (siteUrl) => {
        await get().hydrate();
        if (siteUrl === null) {
          await save(get().sites, null);
          return;
        }
        const match = get().sites.find((s) => same(s.siteUrl, siteUrl));
        const sites = match
          ? [{ ...match, lastUsed: now() }, ...get().sites.filter((s) => s !== match)]
          : get().sites;
        await save(sites, match ? match.siteUrl : normalizeSiteUrl(siteUrl));
      },
      removeSite: async (siteUrl) => {
        await get().hydrate();
        const sites = get().sites.filter((s) => !same(s.siteUrl, siteUrl));
        const active = get().activeSiteUrl;
        await save(sites, active && same(active, siteUrl) ? null : active);
      },
    };
  });
  return store;
}
