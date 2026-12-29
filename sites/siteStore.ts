/**
 * Saved sites (K7-2): every site the member has connected, which one is active, kept in a
 * `KeyValueStorage`. zustand/vanilla, so it is node-testable; the app reads it with
 * zustand's `useStore`. Sites are deduped by `siteKey`, so `http://x.com/` and `http://x.com`
 * are one site. Credentials are not here: they stay in the secure store, keyed per site.
 */

import { createStore, type StoreApi } from 'zustand/vanilla';

import { normalizeSiteUrl, siteKey } from '../api/siteKey';
import type { KeyValueStorage } from '../storage/keyValueStorage';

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
    return {
      sites: [],
      activeSiteUrl: null,
      hydrated: false,
      hydrate: async () => {
        if (get().hydrated) {
          return;
        }
        const stored = parse(await storage.getItem(key));
        set({ ...stored, hydrated: true });
      },
      addSite: async (site) => {
        const siteUrl = normalizeSiteUrl(site.siteUrl);
        const entry: SavedSite = { ...site, siteUrl, lastUsed: now() };
        const rest = get().sites.filter((s) => !same(s.siteUrl, siteUrl));
        await save([entry, ...rest], siteUrl);
      },
      setActive: async (siteUrl) => {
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
        const sites = get().sites.filter((s) => !same(s.siteUrl, siteUrl));
        const active = get().activeSiteUrl;
        await save(sites, active && same(active, siteUrl) ? null : active);
      },
    };
  });
  return store;
}
