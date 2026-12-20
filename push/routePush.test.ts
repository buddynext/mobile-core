import { router } from './fixtures';
import { actOnPush, routePush, type PushActions, type PushDecision } from './routePush';

const SITE = 'https://community.example.com';
const OTHER = 'https://other.example.org';
const saved = [
  { siteUrl: SITE, name: 'Community' },
  { siteUrl: OTHER, name: 'Other' },
];
const options = { router, activeSiteUrl: SITE, savedSites: saved, fallback: '/notifications' };

describe('routePush', () => {
  it('the active site opens the object', () => {
    expect(routePush({ type: 'event', id: '5', site: `${SITE}/` }, options)).toEqual({ kind: 'open', route: '/event/5' });
  });

  it('no site (an older plugin) is the active site', () => {
    expect(routePush({ type: 'x', object_type: 'course', object_id: '6' }, options)).toEqual({ kind: 'open', route: '/course/6' });
  });

  it('a type with no screen falls back to a same-site url, through the link guard', () => {
    expect(routePush({ type: 'badge', id: '1', url: `${SITE}/events/9/`, site: SITE }, options)).toEqual({ kind: 'open', route: '/event/9' });
    expect(routePush({ type: 'badge', id: '1', url: `${SITE}/badges/1/`, site: SITE }, options)).toEqual({
      kind: 'website',
      url: `${SITE}/badges/1/`,
    });
  });

  it('a hostile url never opens: Activity instead', () => {
    for (const url of ['https://evil.example/events/9', '//evil.example/x', 'javascript:alert(1)', `https://user:pw@community.example.com/x`]) {
      expect(routePush({ type: 'badge', id: '1', url, site: SITE }, options)).toEqual({ kind: 'open', route: '/notifications' });
    }
  });

  it('unknown type, missing id, empty payload: Activity', () => {
    expect(routePush({ type: 'mystery', id: '1' }, options)).toEqual({ kind: 'open', route: '/notifications' });
    expect(routePush({ type: 'event' }, options)).toEqual({ kind: 'open', route: '/notifications' });
    expect(routePush(undefined, options)).toEqual({ kind: 'open', route: '/notifications' });
  });

  it('a saved other site asks to switch, with the route on that site', () => {
    expect(routePush({ type: 'job', id: '9', site: 'http://other.example.org/' }, options)).toEqual({
      kind: 'switch',
      siteUrl: OTHER,
      name: 'Other',
      route: '/job/9',
    });
  });

  it('a site not saved asks the member to sign in, and opens nothing', () => {
    expect(routePush({ type: 'post', id: '9', site: 'https://stranger.example/' }, options)).toEqual({ kind: 'sign-in', site: 'stranger.example' });
  });

  it('negative: a payload for another site never yields a navigation, whatever its url says', () => {
    const payloads = [
      { type: 'post', id: '1', site: OTHER },
      { type: 'post', id: '1', site: OTHER, url: `${SITE}/post/1` },
      { type: 'badge', id: '1', site: 'https://stranger.example', url: `${SITE}/events/2` },
    ];
    for (const data of payloads) {
      expect(['switch', 'sign-in']).toContain(routePush(data, options).kind);
    }
  });
});

function spyActions(confirm: boolean) {
  const calls: string[] = [];
  const actions: PushActions = {
    navigate: (route) => void calls.push(`navigate ${route}`),
    openWebsite: (url) => void calls.push(`website ${url}`),
    confirmSwitch: async (name) => {
      calls.push(`confirm ${name}`);
      return confirm;
    },
    switchTo: (siteUrl, route) => void calls.push(`switch ${siteUrl} ${route}`),
    signInNotice: (site) => void calls.push(`sign-in ${site}`),
  };
  return { calls, actions };
}

describe('actOnPush', () => {
  const toOther: PushDecision = { kind: 'switch', siteUrl: OTHER, name: 'Other', route: '/job/9' };

  it('negative: declining the switch neither switches nor navigates', async () => {
    const { calls, actions } = spyActions(false);
    await actOnPush(toOther, actions);
    expect(calls).toEqual(['confirm Other']);
  });

  it('agreeing switches, then opens there', async () => {
    const { calls, actions } = spyActions(true);
    await actOnPush(toOther, actions);
    expect(calls).toEqual(['confirm Other', `switch ${OTHER} /job/9`]);
  });

  it('open, website and sign-in each do exactly one thing', async () => {
    const { calls, actions } = spyActions(true);
    await actOnPush({ kind: 'open', route: '/post/1' }, actions);
    await actOnPush({ kind: 'website', url: `${SITE}/x` }, actions);
    await actOnPush({ kind: 'sign-in', site: 'stranger.example' }, actions);
    expect(calls).toEqual(['navigate /post/1', `website ${SITE}/x`, 'sign-in stranger.example']);
  });
});
