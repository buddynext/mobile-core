/**
 * Open a file only this member may see (a CV, a certificate, a shared document) in the phone's own
 * viewer. The kit fetches it with the member's login: a browser has none, so the site would answer
 * that the file does not exist.
 *
 * `url` is the site's own REST address of the file. The login goes to the signed-in site's
 * `/wp-json/` and nowhere else; any other address is refused with 'refused'. `webUrl` is what the web
 * build opens. `expo-file-system` is an optional peer: without it, or on Android with no app for this
 * kind of file, this answers 'unavailable'.
 * Rejects when the download fails, so the caller can say so.
 */
import { Platform, Share } from 'react-native';

import { normalizeSiteUrl } from '../api/siteKey';
import { registerSignOutCleanup } from '../session/cleanup';
import { getAuthHeader, getCredentialSiteUrl } from '../session/sessionStore';
import { openExternal } from './openOnWebsite';

interface LocalFile {
  uri: string;
}
interface FileSystemModule {
  Paths: { cache: unknown };
  Directory: new (parent: unknown, name: string) => { exists: boolean; create(): void; delete(): void };
  File: {
    downloadFileAsync(url: string, to: unknown, options: { headers: Record<string, string> }): Promise<LocalFile>;
    canPreview(file: LocalFile): Promise<boolean>;
    preview(file: LocalFile): Promise<void>;
  };
}

function fileSystem(): FileSystemModule | null {
  try {
    return require('expo-file-system') as FileSystemModule;
  } catch {
    return null;
  }
}

/** The address to ask and the login to send, or null when it is not the signed-in site's own REST address. */
function signedRequest(url: string): { href: string; Authorization: string } | null {
  const site = getCredentialSiteUrl();
  const Authorization = getAuthHeader();
  // The phone's downloader may read an odd address differently from `URL`, so odd ones are refused, not repaired.
  if (!site || !Authorization || !/^https?:\/\/[^\\@\s\x00-\x1f]+$/i.test(url) || /(^|\/)(\.|%2e){1,2}(\/|$)|%2f|%5c/i.test(url.split(/[?#]/)[0]!)) return null;
  try {
    const rest = new URL(`${normalizeSiteUrl(site)}/wp-json/`);
    const target = new URL(url);
    const own = target.protocol === rest.protocol && target.host === rest.host && target.pathname.startsWith(rest.pathname);
    return own ? { href: target.href, Authorization } : null;
  } catch {
    return null;
  }
}

/** Remove the last file opened. Runs before the next one and at sign-out: it is one member's private file. */
function clearFiles(fs: FileSystemModule) {
  const folder = new fs.Directory(fs.Paths.cache, 'documents');
  if (folder.exists) folder.delete();
  return folder;
}

registerSignOutCleanup('private-files', () => {
  const fs = Platform.OS === 'web' ? null : fileSystem();
  if (fs) clearFiles(fs);
});

export async function openPrivateFile(url: string, webUrl: string): Promise<'opened' | 'refused' | 'unavailable'> {
  if (Platform.OS === 'web') {
    return (await openExternal(webUrl)) ? 'opened' : 'refused';
  }
  const request = signedRequest(url);
  if (!request) return 'refused';
  const fs = fileSystem();
  if (!fs) return 'unavailable';
  // shortcut: the viewer does not say when it closes, so the last file stays until the next one opens or the member signs out.
  const folder = clearFiles(fs);
  folder.create();
  // A folder, not a file: the site's answer names the file, with the ending the viewer needs.
  const file = await fs.File.downloadFileAsync(request.href, folder, { headers: { Authorization: request.Authorization } });
  if (await fs.File.canPreview(file)) await fs.File.preview(file);
  // Android's share sheet drops a file address and would open empty.
  else if (Platform.OS === 'android') return 'unavailable';
  else await Share.share({ url: file.uri });
  return 'opened';
}
