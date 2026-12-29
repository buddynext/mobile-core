import axios, { type AxiosAdapter } from 'axios';

import { createConditionalCache } from '../api/conditional';
import { createMemoryStorage } from '../storage/keyValueStorage';
import { createSiteStore } from './siteStore';
import { verifySite } from './verifySite';

describe('createSiteStore', () => {
  it('dedupes spellings of one site and makes the added site active', async () => {
    const store = createSiteStore({ storage: createMemoryStorage() });
    await store.getState().addSite({ siteUrl: 'http://x.com/', name: 'X' });
    await store.getState().addSite({ siteUrl: 'http://X.com', name: 'X again' });
    expect(store.getState().sites.map((s) => s.name)).toEqual(['X again']);
    expect(store.getState().activeSiteUrl).toBe('http://x.com');
  });

  it('switches, removes, and survives a reload', async () => {
    const storage = createMemoryStorage();
    const store = createSiteStore({ storage });
    await store.getState().addSite({ siteUrl: 'https://a.com', name: 'A' });
    await store.getState().addSite({ siteUrl: 'https://b.com', name: 'B' });
    await store.getState().setActive('https://a.com/');
    expect(store.getState().activeSiteUrl).toBe('https://a.com');

    await store.getState().removeSite('https://a.com');
    expect(store.getState().activeSiteUrl).toBeNull();
    expect(store.getState().sites.map((s) => s.name)).toEqual(['B']);

    const reloaded = createSiteStore({ storage });
    await reloaded.getState().hydrate();
    expect(reloaded.getState().sites.map((s) => s.siteUrl)).toEqual(['https://b.com']);
    expect(reloaded.getState().hydrated).toBe(true);
  });

  it('reads corrupt storage as no sites', async () => {
    const store = createSiteStore({ storage: createMemoryStorage({ 'kit.sites': '{oops' }) });
    await store.getState().hydrate();
    expect(store.getState().sites).toEqual([]);
  });
});

describe('verifySite', () => {
  const profile = { name: 'BuddyNext', namespace: 'buddynext/v1' };
  const answer = (status: number, data: unknown, fail = false) => {
    const adapter: AxiosAdapter = async (config) => {
      if (fail) throw new Error('offline');
      return { status, data, statusText: '', headers: {}, config };
    };
    return { client: axios.create({ adapter, validateStatus: () => true }), cache: createConditionalCache() };
  };

  it('ok: name, logo and doors from the config', async () => {
    const verdict = await verifySite('https://site.com/', profile, answer(200, {
      app_enabled: true,
      branding: { app_name: 'Tom &amp; Jerry&#039;s Club', logo_url: 'https://site.com/l.png' },
      auth: { social_providers: [{ id: 'apple', label: 'Apple' }], connect_url: 'https://site.com/c/' },
    }));
    expect(verdict).toMatchObject({ kind: 'ok', siteUrl: 'https://site.com', name: "Tom & Jerry's Club", logo: 'https://site.com/l.png' });
    expect(verdict.kind === 'ok' && verdict.auth.password).toBe(true);
  });

  it('ok: the Site Identity light and dark logos win over the older logo_url', async () => {
    const verdict = await verifySite('https://site.com/', profile, answer(200, {
      app_enabled: true,
      branding: { app_name: 'Club', site_icon_url: 'https://site.com/icon.png', logo_url: 'https://site.com/old.png', logo_light_url: 'https://site.com/light.png', logo_dark_url: 'https://site.com/dark.png' },
    }));
    expect(verdict).toMatchObject({ kind: 'ok', logo: 'https://site.com/light.png', logoDark: 'https://site.com/dark.png', icon: 'https://site.com/icon.png' });
  });

  it('wrong-site for a site without the plugin', async () => {
    expect(await verifySite('https://site.com', profile, answer(404, { code: 'rest_no_route' }))).toEqual({ kind: 'wrong-site' });
    expect(await verifySite('https://site.com', profile, answer(200, '<html>'))).toEqual({ kind: 'wrong-site' });
  });

  it('app-off with the plugin reason', async () => {
    expect(
      await verifySite('https://site.com', profile, answer(200, { app_enabled: false, disabled: { code: 'x', message: 'Licence lapsed.' } }))
    ).toEqual({ kind: 'app-off', message: 'Licence lapsed.' });
  });

  it('app-too-old before the doors when this build is under the site minimum; a typo or no version fails open', async () => {
    const site = (min: string) => answer(200, { app_enabled: true, min_app_version: min });
    expect(await verifySite('https://site.com', profile, { ...site('99.0.0'), appVersion: '1.4.0' })).toEqual({
      kind: 'app-too-old',
      minAppVersion: '99.0.0',
    });
    expect((await verifySite('https://site.com', profile, { ...site('1.2.0'), appVersion: '1.4.0' })).kind).toBe('ok');
    expect((await verifySite('https://site.com', profile, { ...site('latest'), appVersion: '1.4.0' })).kind).toBe('ok');
    expect((await verifySite('https://site.com', profile, site('99.0.0'))).kind).toBe('ok');
  });

  it('unreachable when offline or a 5xx', async () => {
    expect(await verifySite('https://site.com', profile, answer(0, null, true))).toEqual({ kind: 'unreachable' });
    expect(await verifySite('https://site.com', profile, answer(503, {}))).toEqual({ kind: 'unreachable', serverError: true });
  });

  it('an http address is kept on https when the product answers there, else as typed', async () => {
    const asked: string[] = [];
    const site = (httpsWorks: boolean) => {
      const adapter: AxiosAdapter = async (config) => {
        asked.push(config.url ?? '');
        if (config.url?.startsWith('https:') && !httpsWorks) throw new Error('refused');
        return { status: 200, data: { app_enabled: true }, statusText: '', headers: {}, config };
      };
      return { client: axios.create({ adapter, validateStatus: () => true }), cache: createConditionalCache() };
    };
    expect(await verifySite('http://site.com', profile, site(true))).toMatchObject({ kind: 'ok', siteUrl: 'https://site.com' });
    expect(await verifySite('http://site.com', profile, site(false))).toMatchObject({ kind: 'ok', siteUrl: 'http://site.com' });
    asked.length = 0;
    expect(await verifySite('http://localhost:8080', profile, site(true))).toMatchObject({ kind: 'ok', siteUrl: 'http://localhost:8080' });
    expect(asked).toHaveLength(1);
  });

  it('bypasses HTTP caches: every config read carries a cache-busting param', async () => {
    const seen: unknown[] = [];
    const adapter: AxiosAdapter = async (config) => {
      seen.push(config.params);
      return { status: 200, data: { app_enabled: true }, statusText: '', headers: {}, config };
    };
    const client = axios.create({ adapter, validateStatus: () => true });
    await verifySite('https://site.com', profile, { client, cache: createConditionalCache() });
    await verifySite('https://site.com', profile, { client, cache: createConditionalCache() });
    expect(seen).toHaveLength(2);
    seen.forEach((p) => expect(p).toEqual({ _: expect.any(Number) }));
  });
});
