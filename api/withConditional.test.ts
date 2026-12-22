import axios, { type AxiosRequestConfig } from 'axios';

import { withConditional } from './conditional';

/** A server that answers 304 when the validator matches. */
function serve(http: ReturnType<typeof axios.create>, state: { etag: string; body: unknown; lastModified?: string }) {
  const seen: AxiosRequestConfig[] = [];
  http.defaults.adapter = async (config) => {
    seen.push(config);
    const inm = config.headers?.['If-None-Match'];
    const status = inm && inm === state.etag ? 304 : 200;
    const headers: Record<string, string> = { etag: state.etag };
    if (state.lastModified) headers['last-modified'] = state.lastModified;
    const response = { data: status === 304 ? '' : state.body, status, statusText: '', headers, config };
    if (status === 304) {
      throw new axios.AxiosError('Not Modified', 'ERR_BAD_REQUEST', config, null, response);
    }
    return response;
  };
  return seen;
}

describe('withConditional', () => {
  it('round-trips the validator and answers a 304 with the kept body', async () => {
    const http = axios.create({ baseURL: 'https://s.example/wp-json/bn/v1' });
    withConditional(http);
    const state = { etag: '"v1"', body: { name: 'Space' } };
    const seen = serve(http, state);

    const first = await http.get('/spaces/1');
    expect(seen[0]!.headers?.['If-None-Match']).toBeUndefined();
    const second = await http.get('/spaces/1');
    expect(seen[1]!.headers?.['If-None-Match']).toBe('"v1"');
    expect(second.status).toBe(200);
    expect(second.data).toEqual(first.data);
  });

  it('a 304 keeps the headers of the answer it stands for, and takes the newer ones', async () => {
    const http = axios.create();
    withConditional(http);
    http.defaults.adapter = async (config) => {
      if (!config.headers?.['If-None-Match']) {
        return { data: [1], status: 200, statusText: '', headers: { etag: '"v1"', 'x-wp-total': '42', date: 'old' }, config };
      }
      throw new axios.AxiosError('', '', config, null, { data: '', status: 304, statusText: '', headers: { etag: '"v1"', date: 'new' }, config });
    };
    await http.get('/x');
    for (let i = 0; i < 2; i++) {
      const again = await http.get('/x');
      expect(again.headers['x-wp-total']).toBe('42');
      expect(again.headers.date).toBe('new');
    }
  });

  it('a 200 replaces the kept body', async () => {
    const http = axios.create();
    withConditional(http);
    const state = { etag: '"v1"', body: 'old' };
    serve(http, state);
    await http.get('/x');
    state.etag = '"v2"';
    state.body = 'new';
    expect((await http.get('/x')).data).toBe('new');
    state.body = 'unused';
    expect((await http.get('/x')).data).toBe('new');
  });

  it('sends If-Modified-Since from Last-Modified', async () => {
    const http = axios.create();
    withConditional(http);
    const seen = serve(http, { etag: '', body: 1, lastModified: 'Sun, 20 Dec 2026 10:00:00 GMT' });
    await http.get('/x');
    await http.get('/x').catch(() => undefined);
    expect(seen[1]!.headers?.['If-Modified-Since']).toBe('Sun, 20 Dec 2026 10:00:00 GMT');
  });

  it('no kept body means no conditional header; params and members are kept apart', async () => {
    const http = axios.create();
    withConditional(http);
    const seen = serve(http, { etag: '"e"', body: 1 });
    await http.get('/x', { params: { page: 1 } });
    await http.get('/x', { params: { page: 2 } });
    await http.get('/x', { params: { page: 1 }, headers: { Authorization: 'Basic other' } });
    expect(seen.map((c) => c.headers?.['If-None-Match'])).toEqual([undefined, undefined, undefined]);
  });

  it('caps the LRU, never touches writes, attaches once, and clears', async () => {
    const http = axios.create();
    const handle = withConditional(http, { maxEntries: 2 });
    expect(withConditional(http)).toBe(handle);
    const seen = serve(http, { etag: '"e"', body: 1 });
    await http.get('/a');
    await http.get('/b');
    await http.get('/c');
    expect(handle.size).toBe(2);
    await http.post('/a', {});
    expect(seen[3]!.headers?.['If-None-Match']).toBeUndefined();
    handle.clear();
    expect(handle.size).toBe(0);
  });
});

describe('1.8.0 security: members never share a kept body', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { sessionStore, getAuthHeader } = require('../session/sessionStore') as typeof import('../session/sessionStore');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { createClientRegistry } = require('./clients') as typeof import('./clients');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { signOutSite } = require('../session/signOutSite') as typeof import('../session/signOutSite');
  afterEach(() => sessionStore.getState().reset());

  it('B on the same site gets a full answer, never A’s 304 body, even through the registry', async () => {
    const reg = createClientRegistry({ getSiteUrl: () => 'https://s.example', getAuthHeader });
    const http = reg.getClient('bn/v1');
    withConditional(http);
    const state = { etag: '"same"', body: 'A-inbox' };
    const seen = serve(http, state);

    sessionStore.getState().setSession('https://s.example', { userLogin: 'ann', password: 'pa' });
    expect((await http.get('/inbox')).data).toBe('A-inbox');

    sessionStore.getState().setSession('https://s.example', { userLogin: 'bob', password: 'pb' });
    state.body = 'B-inbox';
    const asBob = await http.get('/inbox');
    expect(seen[1]!.headers?.['If-None-Match']).toBeUndefined();
    expect(asBob.data).toBe('B-inbox');
  });

  it('sign-out forgets every kept body', async () => {
    const http = axios.create();
    const handle = withConditional(http);
    serve(http, { etag: '"e"', body: 1 });
    await http.get('/x');
    expect(handle.size).toBe(1);
    await signOutSite({ siteUrl: 'https://s.example' });
    expect(handle.size).toBe(0);
  });
});
