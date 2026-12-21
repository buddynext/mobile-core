import { isSiteReachable, setSiteReachable } from './siteReachability';

it('is reachable until the active site is reported down, and follows the latest report', () => {
  expect(isSiteReachable()).toBe(true);
  setSiteReachable('https://a.test', false);
  expect(isSiteReachable()).toBe(false);
  setSiteReachable('https://a.test', true);
  expect(isSiteReachable()).toBe(true);
  setSiteReachable('https://a.test', false);
  setSiteReachable('https://b.test', true); // switched to a site that answers
  expect(isSiteReachable()).toBe(true);
});
