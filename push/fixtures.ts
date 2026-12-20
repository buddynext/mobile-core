/** A host registry for the push tests: one entry per product type, with the plugins' legacy names. */

import { createObjectRouter, numericScreen } from './objectRouter';

const s = numericScreen;

export const ROUTES = {
  post: s('post'),
  activity: s('post'),
  space: s('space'),
  user: s('member'),
  conversation: s('dm'),
  topic: s('forum'),
  course: s('course'),
  courses: s('course'),
  lrn_course: s('course'),
  learnomy_course: s('course'),
  event: s('event'),
  events: s('event'),
  evnm_event: s('event'),
  eventonomy_event: s('event'),
  job: s('job'),
  wcb_job: s('job'),
  listing: s('listing'),
  listora_listing: s('listing'),
  album: s('album'),
  mvs_album: s('album'),
};

export const router = createObjectRouter({
  routes: ROUTES,
  // Jetonomy names its topic `post` under a `jetonomy.*` type.
  typeOf: (ref) => (ref.object_type === 'post' && String(ref.type ?? '').startsWith('jetonomy.') ? 'topic' : undefined),
});
