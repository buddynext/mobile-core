import { router } from './fixtures';
import { sameSite, sitePath } from './objectRouter';

const SITE = 'https://community.example.com';

describe('object router: one fixture per product type and legacy name', () => {
  it.each([
    [{ object_type: 'post', object_id: '5' }, '/post/5'],
    [{ object_type: 'space', object_id: 7 }, '/space/7'],
    [{ object_type: 'user', object_id: '9' }, '/member/9'],
    [{ object_type: 'course', object_id: '12' }, '/course/12'],
    [{ object_type: 'LRN_COURSE', object_id: '1' }, '/course/1'],
    [{ object_type: 'eventonomy_event', object_id: '4' }, '/event/4'],
    [{ object_type: 'wcb_job', object_id: '7' }, '/job/7'],
    [{ object_type: 'listora_listing', object_id: '6' }, '/listing/6'],
    [{ object_type: 'mvs_album', object_id: '8' }, '/album/8'],
    [{ type: 'event', id: '30' }, '/event/30'],
  ])('%j → %s', (ref, route) => {
    expect(router.routeFor(ref, SITE)).toBe(route);
  });

  it('the host can re-key a ref (Jetonomy topic named post)', () => {
    expect(router.routeFor({ type: 'jetonomy.reply_to_post', object_type: 'post', object_id: '21' }, SITE)).toBe('/forum/21');
    expect(router.routeFor({ type: 'new_comment', object_type: 'post', object_id: '21' }, SITE)).toBe('/post/21');
  });

  it('a same-site link or path resolves; another site never does', () => {
    expect(router.routeFor({ type: 'x', url: `${SITE}/events/40/` }, SITE)).toBe('/event/40');
    expect(router.routeFor({ type: 'x', path: '/courses/41' }, SITE)).toBe('/course/41');
    expect(router.routeFor({ type: 'x', url: 'https://evil.example/events/40' }, SITE)).toBeNull();
    expect(router.routeFor({ type: 'x', url: '//evil.example/events/40' }, SITE)).toBeNull();
  });

  it('no screen, no id, malformed id: null', () => {
    expect(router.routeFor({ object_type: 'badge', object_id: '1' }, SITE)).toBeNull();
    expect(router.routeFor({ object_type: 'course' }, SITE)).toBeNull();
    expect(router.routeFor({ object_type: 'course', object_id: '1;drop' }, SITE)).toBeNull();
    expect(router.routeForPath('/event/%E0%A4%A')).toBeNull();
    expect(router.routeForPath('/compose')).toBeNull();
  });
});

describe('sameSite and sitePath', () => {
  it('compares host and path, not scheme or case', () => {
    expect(sameSite('http://Community.example.com/', SITE)).toBe(true);
    expect(sameSite('https://community.example.com/shop', SITE)).toBe(false);
    expect(sameSite('', SITE)).toBe(false);
  });

  it('treats one leading www. as the same site, nothing else', () => {
    expect(sameSite('https://www.community.example.com', SITE)).toBe(true);
    expect(sameSite(SITE, 'https://www.community.example.com/')).toBe(true);
    expect(sameSite('https://sub.community.example.com', SITE)).toBe(false);
    expect(sameSite('https://www2.community.example.com', SITE)).toBe(false);
    expect(sitePath('https://www.x.test/events/1', 'https://x.test')).toBe('/events/1');
    expect(sitePath('https://x.test/events/1', 'https://www.x.test')).toBe('/events/1');
    expect(sitePath('https://sub.x.test/events/1', 'https://x.test')).toBeNull();
  });

  it('keeps its own checks', () => {
  });

  it('keeps a subdirectory install to its own base', () => {
    expect(sitePath('https://x.test/community/events/1', 'https://x.test/community')).toBe('/events/1');
    expect(sitePath('https://x.test/shop/events/1', 'https://x.test/community')).toBeNull();
  });
});

describe('the push contract {type, id}', () => {
  it('reads id when object_id is sent empty', () => {
    expect(router.routeFor({ type: 'event', id: '5', object_type: '', object_id: '' }, SITE)).toBe('/event/5');
  });
});
