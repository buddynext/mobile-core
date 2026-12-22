import axios, { type AxiosAdapter } from 'axios';

import { adoptAppPassword, passwordLogin, readMintedCredential } from './passwordLogin';

function stubbed(status: number, data: unknown) {
  const seen: { url?: string; body?: unknown }[] = [];
  const adapter: AxiosAdapter = async (config) => {
    seen.push({ url: config.url, body: JSON.parse(String(config.data)) });
    return { status, data, statusText: '', headers: {}, config };
  };
  return { client: axios.create({ adapter, validateStatus: () => true }), seen };
}

const base = { siteUrl: 'https://site.com/', namespace: 'buddynext/v1', user: 'sam', password: 'secret' };

describe('passwordLogin', () => {
  it('posts to the product login route with issue_app_password and keeps only the app password', async () => {
    const { client, seen } = stubbed(200, { success: true, app_password: { password: 'abcd efgh', username: 'sam_m' } });
    const result = await passwordLogin({ ...base, client, appId: 'id-1', deviceName: 'App on iOS' });
    expect(seen[0].url).toBe('https://site.com/wp-json/buddynext/v1/auth/login');
    expect(seen[0].body).toMatchObject({ user: 'sam', username: 'sam', issue_app_password: true, app_id: 'id-1', device_name: 'App on iOS' });
    expect(result).toEqual({ ok: true, siteUrl: 'https://site.com', credential: { userLogin: 'sam_m', password: 'abcd efgh' } });
  });

  it('reads the flat answer of Listora and Career Board', () => {
    expect(readMintedCredential({ user_login: 'sam_m', password: 'abcd efgh', app_id: 'id-1' }, 'sam@x.co')).toEqual({
      userLogin: 'sam_m',
      password: 'abcd efgh',
    });
    expect(readMintedCredential({ user_login: 'sam_m', password: '' }, 'typed')).toBeNull();
  });

  it('reads a UTF-8 login from the token without Buffer', () => {
    const token = btoa(String.fromCharCode(...new TextEncoder().encode('zoë:pw')));
    expect(readMintedCredential({ token }, 'typed')).toEqual({ userLogin: 'zoë', password: 'pw' });
  });

  it('reads the base64 token shape', () => {
    expect(readMintedCredential({ token: Buffer.from('ann:pw x').toString('base64') }, 'typed')).toEqual({
      userLogin: 'ann',
      password: 'pw x',
    });
  });

  it('reports a two-factor challenge', async () => {
    const { client } = stubbed(200, { success: true, twofa_required: true });
    expect(await passwordLogin({ ...base, client })).toMatchObject({ ok: false, code: 'twofa_required', twofa: true });
  });

  it('reports a sign-in that minted nothing as unavailable', async () => {
    const { client } = stubbed(200, { success: true });
    expect(await passwordLogin({ ...base, client })).toMatchObject({ ok: false, code: 'app_passwords_unavailable' });
  });

  it('passes the server code and message through', async () => {
    const { client } = stubbed(401, { code: 'wpss_token_cannot_mint', message: 'Use your password.' });
    expect(await passwordLogin({ ...base, client })).toEqual({
      ok: false,
      code: 'wpss_token_cannot_mint',
      status: 401,
      message: 'Use your password.',
    });
  });

  it('reads a network failure as network', async () => {
    const client = axios.create({
      adapter: async () => {
        throw new Error('offline');
      },
    });
    expect(await passwordLogin({ ...base, client })).toMatchObject({ ok: false, code: 'network' });
  });
});

describe('an app password typed as the password', () => {
  const appPw = 'abcd EFGH 1234 ijkl MNOP 5678';
  function routed(login: { status: number; data: unknown }, me: { status: number; data: unknown }) {
    const seen: { method?: string; url?: string; auth?: unknown }[] = [];
    const adapter: AxiosAdapter = async (config) => {
      seen.push({ method: config.method, url: config.url, auth: config.headers?.Authorization });
      const answer = config.method === 'post' ? login : me;
      return { ...answer, statusText: '', headers: {}, config };
    };
    return { client: axios.create({ adapter, validateStatus: () => true }), seen };
  }

  it('is used as the credential when the login route refuses it and core accepts it', async () => {
    const { client, seen } = routed(
      { status: 401, data: { code: 'rest_login_failed' } },
      { status: 200, data: { username: 'sam_m' } }
    );
    const result = await passwordLogin({ ...base, password: appPw, client });
    expect(result).toEqual({ ok: true, siteUrl: 'https://site.com', credential: { userLogin: 'sam_m', password: appPw, adopted: true } });
    expect(seen[1].url).toBe('https://site.com/wp-json/wp/v2/users/me');
    expect(String(seen[1].auth)).toMatch(/^Basic /);
  });

  it('keeps the refusal when core does not accept it either', async () => {
    const { client } = routed(
      { status: 401, data: { code: 'wpss_token_cannot_mint', message: 'm' } },
      { status: 401, data: {} }
    );
    expect(await passwordLogin({ ...base, password: appPw, client })).toMatchObject({ ok: false, code: 'wpss_token_cannot_mint' });
  });

  it('never tries a plain wrong password as an app password', async () => {
    const { client, seen } = routed({ status: 401, data: { code: 'rest_login_failed' } }, { status: 200, data: {} });
    expect((await passwordLogin({ ...base, password: 'hunter2', client })).ok).toBe(false);
    expect(seen).toHaveLength(1);
  });
});

describe('cleartext guard (1.7.0)', () => {
  it('refuses to send a password to a plain-http public site', async () => {
    const client = { post: jest.fn(), get: jest.fn() };
    const result = await passwordLogin({ ...base, siteUrl: 'http://site.com', client: client as never });
    expect(result).toMatchObject({ ok: false, code: 'insecure_site' });
    expect(client.post).not.toHaveBeenCalled();
  });

  it('allows a *.local host only in a development build', async () => {
    const client = { post: jest.fn().mockResolvedValue({ status: 401, data: { code: 'rest_login_failed' } }), get: jest.fn() };
    expect(await passwordLogin({ ...base, siteUrl: 'http://buddynext.local', client: client as never })).toMatchObject({
      code: 'insecure_site',
    });
    expect(client.post).not.toHaveBeenCalled();
    await passwordLogin({ ...base, siteUrl: 'http://buddynext.local', client: client as never, allowInsecure: true });
    expect(client.post).toHaveBeenCalledWith('http://buddynext.local/wp-json/buddynext/v1/auth/login', expect.anything(), expect.anything());
  });
});

describe('adoptAppPassword', () => {
  const appPw = 'abcd EFGH 1234 ijkl MNOP 5678';
  function site(status: number, data: unknown = { username: 'sam_m' }) {
    const seen: { method?: string; url?: string; params?: unknown }[] = [];
    const adapter: AxiosAdapter = async (config) => {
      seen.push({ method: config.method, url: config.url, params: config.params });
      return { status, data, statusText: '', headers: {}, config };
    };
    return { client: axios.create({ adapter, validateStatus: () => true }), seen };
  }
  const base = { siteUrl: 'https://site.com', username: 'sam', appPassword: appPw };

  it('verifies with one core GET, no plugin login route, and marks the credential adopted', async () => {
    const { client, seen } = site(200);
    expect(await adoptAppPassword({ ...base, client })).toEqual({
      ok: true,
      siteUrl: 'https://site.com',
      credential: { userLogin: 'sam_m', password: appPw, adopted: true },
    });
    expect(seen).toEqual([{ method: 'get', url: 'https://site.com/wp-json/wp/v2/users/me', params: { context: 'edit' } }]);
  });

  it('refuses a credential core rejects, and a value that is not an app password, without any call', async () => {
    const rejected = site(401, {});
    expect(await adoptAppPassword({ ...base, client: rejected.client })).toMatchObject({ ok: false, code: 'credential_rejected' });
    const shape = site(200);
    expect(await adoptAppPassword({ ...base, appPassword: 'hunter2', client: shape.client })).toMatchObject({ ok: false, code: 'not_an_app_password' });
    expect(shape.seen).toHaveLength(0);
  });

  it('refuses plain http', async () => {
    expect(await adoptAppPassword({ ...base, siteUrl: 'http://site.com' })).toMatchObject({ ok: false, code: 'insecure_site' });
  });
});
