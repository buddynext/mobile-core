import { signOutCleanups } from './cleanup';
import { leaveSites } from './leaveSites';

it('removes every saved community, and names only those with a sign-in', async () => {
  const removed: string[] = [];
  const left = await leaveSites({
    siteUrls: ['https://a.example', 'https://b.example', 'https://c.example'],
    signedIn: async (url) => url !== 'https://b.example',
    removeSite: async (url) => {
      removed.push(url);
      if (url === 'https://a.example') throw new Error('offline');
    },
  });
  expect(removed).toEqual(['https://a.example', 'https://b.example', 'https://c.example']);
  expect(left).toEqual(['https://a.example', 'https://c.example']);
  // The device row goes too, in an app that never got as far as starting push.
  expect(signOutCleanups().map(([name]) => name)).toContain('push-token');
});

it('waits for the start-up load, which would save the member again', async () => {
  let status = 'unknown';
  const listeners = new Set<() => void>();
  const removed: string[] = [];
  const leaving = leaveSites({
    siteUrls: ['https://a.example'],
    session: {
      getState: () => ({ status }),
      subscribe: (changed) => {
        listeners.add(changed);
        return () => listeners.delete(changed);
      },
    },
    signedIn: async () => true,
    removeSite: async (url) => void removed.push(url),
  });
  await new Promise((done) => setTimeout(done, 0));
  expect(removed).toEqual([]);
  status = 'authed';
  listeners.forEach((changed) => changed());
  expect(await leaving).toEqual(['https://a.example']);
  expect(removed).toEqual(['https://a.example']);
  expect(listeners.size).toBe(0);
});
