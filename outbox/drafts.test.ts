import { createMemoryStorage } from '../storage/keyValueStorage';
import { createDrafts, draftKey } from './drafts';

const SITE = 'https://site.example';

describe('drafts', () => {
  it('survive a restart (a new drafts object over the same storage)', async () => {
    const storage = createMemoryStorage();
    await createDrafts<{ text: string }>(storage, SITE, 'alice').set('compose', { text: 'half a thought' });
    expect(await createDrafts(storage, SITE, 'alice').get('compose')).toEqual({ text: 'half a thought' });
  });

  it('keep members and targets apart', async () => {
    const storage = createMemoryStorage();
    await createDrafts(storage, SITE, 'alice').set('dm:1', 'to bob');
    expect(await createDrafts(storage, SITE, 'bob').get('dm:1')).toBeNull();
    expect(await createDrafts(storage, SITE, 'alice').get('dm:2')).toBeNull();
    expect(draftKey(SITE, 'alice', 'dm:1')).not.toBe(draftKey(SITE, 'bob', 'dm:1'));
  });

  it('an empty value removes the draft; a corrupt one reads as none', async () => {
    const storage = createMemoryStorage();
    const drafts = createDrafts<string>(storage, SITE, 'alice');
    await drafts.set('c', 'x');
    await drafts.set('c', '');
    expect(storage.snapshot()).toEqual({});
    await storage.setItem(draftKey(SITE, 'alice', 'c'), '{bad');
    expect(await drafts.get('c')).toBeNull();
  });
});
