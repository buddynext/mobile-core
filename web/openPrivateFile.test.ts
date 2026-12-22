/** openPrivateFile: the member's login goes to their own site's REST address and nowhere else. */
const download = jest.fn(async (_url: string, _to: unknown, _options: unknown) => ({ uri: 'file:///cv.pdf' }));
const preview = jest.fn(async () => {});
const share = jest.fn(async (_content: unknown) => {});
const removed = jest.fn();
let canPreview = true;

jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, Share: { share: (c: unknown) => share(c) } }));
jest.mock('./openOnWebsite', () => ({ openExternal: jest.fn(async () => true) }));
jest.mock('../session/sessionStore', () => ({ getAuthHeader: () => 'Basic abc', getCredentialSiteUrl: () => 'https://site.com/community' }));
jest.mock(
  'expo-file-system',
  () => ({
    Paths: { cache: '/cache' },
    Directory: class {
      exists = true;
      create() {}
      delete() {
        removed();
      }
    },
    File: {
      downloadFileAsync: (url: string, to: unknown, options: unknown) => download(url, to, options),
      canPreview: async () => canPreview,
      preview: () => preview(),
    },
  }),
  { virtual: true }
);

import { Platform } from 'react-native';

import { signOutCleanups } from '../session/cleanup';
import { openPrivateFile } from './openPrivateFile';

beforeEach(() => {
  jest.clearAllMocks();
  canPreview = true;
});

it('downloads with the login and opens the viewer', async () => {
  const url = 'https://site.com/community/wp-json/wcb/v1/files/7';
  expect(await openPrivateFile(url, 'https://site.com/x')).toBe('opened');
  expect(download).toHaveBeenCalledWith(url, expect.anything(), { headers: { Authorization: 'Basic abc' } });
  expect(preview).toHaveBeenCalled();
});

it('offers the share sheet for a file the phone cannot show', async () => {
  canPreview = false;
  await openPrivateFile('https://site.com/community/wp-json/wcb/v1/files/7', '');
  expect(share).toHaveBeenCalledWith({ url: 'file:///cv.pdf' });
});

it('says so on Android, whose share sheet drops a file address', async () => {
  canPreview = false;
  Platform.OS = 'android';
  const answer = await openPrivateFile('https://site.com/community/wp-json/wcb/v1/files/7', '');
  Platform.OS = 'ios';
  expect(answer).toBe('unavailable');
  expect(share).not.toHaveBeenCalled();
});

it.each([
  'https://evil.com/community/wp-json/wcb/v1/files/7',
  'https://site.com.evil.com/community/wp-json/wcb/v1/files/7',
  'http://site.com/community/wp-json/wcb/v1/files/7',
  'https://site.com/other/wp-json/wcb/v1/files/7',
  'https://site.com/community/wp-json/../../other/file',
  'https://site.com/community/?wcb_file=7',
  'https://site.com/community/wp-json/%2e%2e/other/file',
  'https://site.com/community/wp-json/..%2fother/file',
  'https://site.com\\@evil.com/community/wp-json/x',
  'https://user@site.com/community/wp-json/x',
  'not a url',
])('never sends the login to %s', async (url) => {
  expect(await openPrivateFile(url, '')).toBe('refused');
  expect(download).not.toHaveBeenCalled();
});

it('removes the file when the member signs out', async () => {
  const cleanup = signOutCleanups().find(([name]) => name === 'private-files')![1];
  await cleanup({ siteUrl: 'https://site.com/community', authHeader: null });
  expect(removed).toHaveBeenCalled();
});
