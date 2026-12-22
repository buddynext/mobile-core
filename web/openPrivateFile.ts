/**
 * Open a file only this member may see (a CV, a certificate, a shared document) in the phone's own
 * viewer. The kit fetches it with the member's login: a browser has none, so the site would answer
 * that the file does not exist.
 *
 * `url` is the site's own REST address of the file. The login goes to the signed-in site's
 * `/wp-json/` and nowhere else; any other address is refused with 'refused'. `webUrl` is what the web
 * build opens. `expo-file-system` is an optional peer: without it this answers 'unavailable'.
 * Rejects when the download fails, so the caller can say so.
 */
import { Platform, Share } from 'react-native';

import { normalizeSiteUrl } from '../api/siteKey';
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

/** The login for this address, or null when it is not the signed-in site's own REST address. */
function loginFor(url: string): string | null {
  const site = getCredentialSiteUrl();
  if (!site) return null;
  try {
    // Parsed on both sides, so `..` or a look-alike host cannot pass as the site.
    const rest = new URL(`${normalizeSiteUrl(site)}/wp-json/`);
    const target = new URL(url);
    return target.origin === rest.origin && target.pathname.startsWith(rest.pathname) ? getAuthHeader() : null;
  } catch {
    return null;
  }
}

export async function openPrivateFile(url: string, webUrl: string): Promise<'opened' | 'refused' | 'unavailable'> {
  if (Platform.OS === 'web') {
    return (await openExternal(webUrl)) ? 'opened' : 'refused';
  }
  const Authorization = loginFor(url);
  if (!Authorization) return 'refused';
  const fs = fileSystem();
  if (!fs) return 'unavailable';
  // shortcut: the viewer does not say when it closes, so the last file stays in the cache until the next one opens.
  const folder = new fs.Directory(fs.Paths.cache, 'documents');
  if (folder.exists) folder.delete();
  folder.create();
  // A folder, not a file: the site's answer names the file, with the ending the viewer needs.
  const file = await fs.File.downloadFileAsync(url, folder, { headers: { Authorization } });
  if (await fs.File.canPreview(file)) await fs.File.preview(file);
  else await Share.share({ url: file.uri });
  return 'opened';
}
