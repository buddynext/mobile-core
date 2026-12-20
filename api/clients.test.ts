/**
 * The client registry, exercised through REAL axios instances.
 *
 * No network: a custom axios adapter captures the fully-assembled request config and
 * resolves a fake 200. That is the honest way to test this — the behaviour under test
 * (an interceptor reading auth at request time, base-URL assembly, memoisation) lives
 * inside axios's own request pipeline, which a hand-rolled fake would not run.
 */

import axios, { type AxiosRequestConfig } from 'axios';

import { createClientRegistry } from './clients';

/**
 * Drive one client and hand back the config axios actually assembled for the request:
 * interceptors applied, headers resolved, baseURL + url joined.
 */
async function capture(
  instance: ReturnType<ReturnType<typeof createClientRegistry>['getClient']>,
  requestConfig: AxiosRequestConfig = {}
): Promise<AxiosRequestConfig> {
  let seen: AxiosRequestConfig | undefined;
  instance.defaults.adapter = async (config) => {
    seen = config;
    return {
      data: {},
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    };
  };
  await instance.request({ url: '/probe', ...requestConfig });
  return seen!;
}

describe('base URL — one slash at each seam', () => {
  it('joins site + wp-json + namespace', () => {
    const reg = createClientRegistry({
      siteUrl: 'https://site.com',
      getAuthHeader: () => null,
    });
    expect(reg.getClient('buddynext/v1').defaults.baseURL).toBe(
      'https://site.com/wp-json/buddynext/v1'
    );
  });

  it('does not double a slash when the site URL has a trailing one', () => {
    const reg = createClientRegistry({
      siteUrl: 'https://site.com/',
      getAuthHeader: () => null,
    });
    expect(reg.getClient('mvs/v1').defaults.baseURL).toBe('https://site.com/wp-json/mvs/v1');
  });

  it('keeps a subdirectory multisite path in the base URL', () => {
    const reg = createClientRegistry({
      siteUrl: 'https://site.com/community',
      getAuthHeader: () => null,
    });
    expect(reg.getClient('jetonomy/v1').defaults.baseURL).toBe(
      'https://site.com/community/wp-json/jetonomy/v1'
    );
  });

  it('serves every namespace the app speaks', () => {
    const reg = createClientRegistry({ siteUrl: 'https://site.com', getAuthHeader: () => null });
    for (const ns of ['buddynext/v1', 'buddynext-pro/v1', 'mvs/v1', 'mvs-pro/v1', 'jetonomy/v1']) {
      expect(reg.getClient(ns).defaults.baseURL).toBe(`https://site.com/wp-json/${ns}`);
    }
  });
});

describe('memoisation', () => {
  it('returns the same instance for the same namespace', () => {
    const reg = createClientRegistry({ siteUrl: 'https://site.com', getAuthHeader: () => null });
    expect(reg.getClient('buddynext/v1')).toBe(reg.getClient('buddynext/v1'));
  });

  it('returns different instances for different namespaces', () => {
    const reg = createClientRegistry({ siteUrl: 'https://site.com', getAuthHeader: () => null });
    expect(reg.getClient('buddynext/v1')).not.toBe(reg.getClient('mvs/v1'));
  });

  it('gives two registries (two sites) independent instances', () => {
    const a = createClientRegistry({ siteUrl: 'https://a.com', getAuthHeader: () => null });
    const b = createClientRegistry({ siteUrl: 'https://b.com', getAuthHeader: () => null });
    expect(a.getClient('buddynext/v1')).not.toBe(b.getClient('buddynext/v1'));
  });
});

describe('auth is read at REQUEST time — the whole point', () => {
  it('attaches the current header', async () => {
    const reg = createClientRegistry({
      siteUrl: 'https://site.com',
      getAuthHeader: () => 'Basic dXNlcjpwYXNz',
    });

    const config = await capture(reg.getClient('buddynext/v1'));

    expect(config.headers?.Authorization).toBe('Basic dXNlcjpwYXNz');
  });

  it('picks up a sign-in on the NEXT call without rebuilding the client', async () => {
    // The behaviour that justifies the design. One instance, built once, signed out. A
    // sign-in happens. The very next request on that SAME instance carries the new
    // credential — nothing was torn down or recreated.
    let header: string | null = null;
    const reg = createClientRegistry({
      siteUrl: 'https://site.com',
      getAuthHeader: () => header,
    });
    const client = reg.getClient('buddynext/v1');

    const before = await capture(client);
    expect(before.headers?.Authorization).toBeUndefined();

    header = 'Basic dXNlcjpwYXNz'; // sign-in mid-session

    const after = await capture(client);
    expect(after.headers?.Authorization).toBe('Basic dXNlcjpwYXNz');
  });

  it('drops the header again on sign-out, on the same instance', async () => {
    // The reverse must hold too, or a signed-out member keeps sending a stale credential.
    let header: string | null = 'Basic dXNlcjpwYXNz';
    const reg = createClientRegistry({
      siteUrl: 'https://site.com',
      getAuthHeader: () => header,
    });
    const client = reg.getClient('buddynext/v1');

    expect((await capture(client)).headers?.Authorization).toBe('Basic dXNlcjpwYXNz');

    header = null; // sign-out

    expect((await capture(client)).headers?.Authorization).toBeUndefined();
  });

  it('sends no Authorization header when signed out (public reads)', async () => {
    const reg = createClientRegistry({ siteUrl: 'https://site.com', getAuthHeader: () => null });

    const config = await capture(reg.getClient('buddynext/v1'));

    expect(config.headers?.Authorization).toBeUndefined();
  });

  it('strips a caller-supplied Authorization when signed out — the registry owns auth', async () => {
    // The registry is the single source of the credential. A caller that hand-sets an
    // Authorization header while signed out must not have it sent: that is how a stale or
    // wrong credential leaks past the one place that is supposed to decide auth. This is
    // the scenario the interceptor's `else delete` branch exists for.
    const reg = createClientRegistry({ siteUrl: 'https://site.com', getAuthHeader: () => null });

    const config = await capture(reg.getClient('buddynext/v1'), {
      headers: { Authorization: 'Basic c3RhbGU6Y3JlZA==' },
    });

    expect(config.headers?.Authorization).toBeUndefined();
  });

  it('lets the registry credential win over a caller-supplied one', async () => {
    // Signed in: the registry's header replaces whatever the caller passed, so no call
    // site can override the connected identity by accident.
    const reg = createClientRegistry({
      siteUrl: 'https://site.com',
      getAuthHeader: () => 'Basic dXNlcjpyaWdodA==',
    });

    const config = await capture(reg.getClient('buddynext/v1'), {
      headers: { Authorization: 'Basic d3Jvbmc6b25l' },
    });

    expect(config.headers?.Authorization).toBe('Basic dXNlcjpyaWdodA==');
  });
});

describe('request hardening', () => {
  it('applies a default timeout so a stalled network cannot hang a screen forever', () => {
    const reg = createClientRegistry({ siteUrl: 'https://site.com', getAuthHeader: () => null });
    expect(reg.getClient('buddynext/v1').defaults.timeout).toBe(20_000);
  });

  it('honours an explicit timeout', () => {
    const reg = createClientRegistry({
      siteUrl: 'https://site.com',
      getAuthHeader: () => null,
      timeoutMs: 5_000,
    });
    expect(reg.getClient('buddynext/v1').defaults.timeout).toBe(5_000);
  });
});

describe('1.7.0: late site URL and the 401 reset', () => {
  /** A client whose adapter answers with `status`. */
  function failing(instance: ReturnType<ReturnType<typeof createClientRegistry>['getClient']>, status: number) {
    instance.defaults.adapter = async (config) => {
      const error = Object.assign(new Error(`status ${status}`), {
        isAxiosError: true,
        config,
        response: { status, data: {}, headers: {}, statusText: '', config },
      });
      throw error;
    };
    return instance;
  }

  it('reads the site at request time when getSiteUrl is given', async () => {
    let site = 'https://a.example';
    const reg = createClientRegistry({ getSiteUrl: () => site, getAuthHeader: () => null });
    const client = reg.getClient('buddynext/v1');
    expect((await capture(client)).baseURL).toBe('https://a.example/wp-json/buddynext/v1');
    site = 'https://b.example/';
    expect((await capture(client)).baseURL).toBe('https://b.example/wp-json/buddynext/v1');
    expect(reg.siteUrl).toBe('https://b.example');
  });

  it('parallel 401s across namespaces sign out once', async () => {
    const onUnauthorized = jest.fn();
    const reg = createClientRegistry({ siteUrl: 'https://a.example', getAuthHeader: () => 'Basic abc', onUnauthorized });
    const calls = [failing(reg.getClient('buddynext/v1'), 401), failing(reg.getClient('mvs/v1'), 401)].flatMap((c) => [
      c.get('/x').catch(() => undefined),
      c.get('/y').catch(() => undefined),
    ]);
    await Promise.all(calls);
    await new Promise((r) => setImmediate(r));
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('a new credential arms the reset again', async () => {
    let header = 'Basic old';
    const onUnauthorized = jest.fn();
    const reg = createClientRegistry({ siteUrl: 'https://a.example', getAuthHeader: () => header, onUnauthorized });
    const client = failing(reg.getClient('buddynext/v1'), 401);
    await client.get('/x').catch(() => undefined);
    header = 'Basic new';
    await client.get('/x').catch(() => undefined);
    await new Promise((r) => setImmediate(r));
    expect(onUnauthorized).toHaveBeenCalledTimes(2);
  });

  it('never resets on a 403, a request without a credential, or a skipUnauthorized call', async () => {
    const onUnauthorized = jest.fn();
    let header: string | null = 'Basic abc';
    const reg = createClientRegistry({ siteUrl: 'https://a.example', getAuthHeader: () => header, onUnauthorized });
    await failing(reg.getClient('a/v1'), 403).get('/x').catch(() => undefined);
    await failing(reg.getClient('b/v1'), 401).post('/auth/login', {}, { skipUnauthorized: true }).catch(() => undefined);
    header = null;
    await failing(reg.getClient('c/v1'), 401).get('/x').catch(() => undefined);
    await new Promise((r) => setImmediate(r));
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe('1.7.0: a credential goes only to its own site', () => {
  const auth = (config: AxiosRequestConfig) => (config.headers as { Authorization?: string } | undefined)?.Authorization;

  it('never sends site A credential to site B after a switch', async () => {
    let site = 'https://a.example';
    const reg = createClientRegistry({
      getSiteUrl: () => site,
      getAuthHeader: () => 'Basic for-a',
      getCredentialSiteUrl: () => 'https://a.example/',
    });
    const client = reg.getClient('buddynext/v1');
    expect(auth(await capture(client))).toBe('Basic for-a');
    site = 'https://b.example';
    const seen = await capture(client);
    expect(seen.baseURL).toBe('https://b.example/wp-json/buddynext/v1');
    expect(auth(seen)).toBeUndefined();
  });

  it('defaults to the session store site with getSiteUrl', async () => {
    const { sessionStore, getAuthHeader } = await import('../session/sessionStore');
    let site = 'https://a.example';
    const reg = createClientRegistry({ getSiteUrl: () => site, getAuthHeader });
    const client = reg.getClient('buddynext/v1');
    sessionStore.getState().setSession('https://a.example', { userLogin: 'ann', password: 'pw' });
    expect(auth(await capture(client))).toMatch(/^Basic /);
    site = 'https://b.example';
    expect(auth(await capture(client))).toBeUndefined();
    sessionStore.getState().reset();
  });

  /** Where the request really went, and whether it carried the credential. */
  async function sent(client: ReturnType<ReturnType<typeof createClientRegistry>['getClient']>, url: string) {
    const seen = await capture(client, { url });
    return { to: new URL(axios.getUri(seen)), auth: auth(seen) };
  }

  it('never carries the credential off the site, however the URL is spelled', async () => {
    const reg = createClientRegistry({ siteUrl: 'https://site.com', getAuthHeader: () => 'Basic for-site' });
    const client = reg.getClient('buddynext/v1');
    for (const url of ['//evil.com/x', 'https://site.com.evil.com/x', '\\\\evil.com', 'https://evil.com/x', '/feed']) {
      const { to, auth: header } = await sent(client, url);
      if (header) {
        expect(to.host).toBe('site.com');
      }
      expect(to.host === 'site.com' || header === undefined).toBe(true);
    }
    expect((await sent(client, '/feed')).auth).toBe('Basic for-site');
  });

  it('keeps a subfolder site inside its folder', async () => {
    const reg = createClientRegistry({ siteUrl: 'https://host.com/community', getAuthHeader: () => 'Basic sub' });
    const client = reg.getClient('buddynext/v1');
    const ok = await sent(client, '/feed');
    expect(ok.to.pathname).toBe('/community/wp-json/buddynext/v1/feed');
    expect(ok.auth).toBe('Basic sub');
    // Another install on the same host is another site.
    const other = await capture(client, { baseURL: 'https://host.com/other/wp-json/buddynext/v1', url: '/feed' });
    expect(auth(other)).toBeUndefined();
  });

});

describe('1.8.0: a late 401 is bound to the request that got it', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { sessionStore } = require('../session/sessionStore') as typeof import('../session/sessionStore');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { getAuthHeader } = require('../session/sessionStore') as typeof import('../session/sessionStore');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { isCurrentCredential } = require('../session/unauthorized') as typeof import('../session/unauthorized');
  afterEach(() => sessionStore.getState().reset());

  it('a 401 from site A that lands after a switch to site B does not end B', async () => {
    sessionStore.getState().setSession('https://a.example', { userLogin: 'ann', password: 'pa' });
    const contexts: import('../session/unauthorized').UnauthorizedContext[] = [];
    const reg = createClientRegistry({
      getSiteUrl: () => sessionStore.getState().activeSiteUrl ?? '',
      getAuthHeader,
      onUnauthorized: (context) => void contexts.push(context),
    });
    const client = reg.getClient('buddynext/v1');
    let release: () => void = () => undefined;
    client.defaults.adapter = (config) =>
      new Promise((_, reject) => {
        release = () =>
          reject(
            new axios.AxiosError('401', 'ERR_BAD_REQUEST', config, null, {
              status: 401,
              statusText: '',
              headers: {},
              config,
              data: {},
            })
          );
      });
    const late = client.get('/feed').catch(() => undefined);
    await new Promise((r) => setImmediate(r));

    // The member switches to B before A's answer arrives.
    sessionStore.getState().setSession('https://b.example', { userLogin: 'bob', password: 'pb' });
    release();
    await late;
    await new Promise((r) => setImmediate(r));

    expect(contexts).toHaveLength(1);
    expect(contexts[0]!.siteUrl).toBe('https://a.example');
    expect(isCurrentCredential(contexts[0]!)).toBe(false);
  });

  it('a 401 for the live credential is current', () => {
    sessionStore.getState().setSession('https://a.example', { userLogin: 'ann', password: 'pa' });
    expect(isCurrentCredential({ header: getAuthHeader()!, siteUrl: 'https://a.example/' })).toBe(true);
    expect(isCurrentCredential({ header: getAuthHeader()!, siteUrl: 'https://b.example' })).toBe(false);
  });
});
