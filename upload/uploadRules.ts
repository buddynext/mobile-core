/**
 * Upload rules — refuse a file before uploading it, by the site's own rules
 * (/app/config: max_size in bytes, allowed_mimes). Without rules (an older plugin)
 * nothing is refused here and the server decides.
 */
import { getUiStrings } from '../ui/uiStrings';

export interface UploadRules {
  /** Bytes; 0 = no limit. */
  max_size: number;
  /** Lower-case MIME types; empty = any. */
  allowed_mimes: string[];
}

export interface UploadCandidate {
  fileName: string;
  mimeType?: string | null;
  fileSize?: number | null;
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);
}

/** The reason this site would refuse the file (localizable via setUiStrings), or null. */
export function uploadRefusal(rules: UploadRules | null | undefined, file: UploadCandidate): string | null {
  if (!rules) return null;
  const s = getUiStrings();
  if (rules.max_size > 0 && file.fileSize && file.fileSize > rules.max_size) {
    return fill(s.uploadTooLarge, { name: file.fileName, size: `${Math.round(rules.max_size / 1048576)} MB` });
  }
  const mime = (file.mimeType ?? '').toLowerCase();
  if (mime && rules.allowed_mimes.length && !rules.allowed_mimes.includes(mime)) {
    return fill(s.uploadWrongType, { name: file.fileName });
  }
  return null;
}

/** Upload timeout that grows with the file: 2 minutes, or 100 KB/s, whichever is longer. */
export function uploadTimeoutMs(bytes?: number | null): number {
  return Math.max(120_000, Math.ceil((bytes ?? 0) / 100_000) * 1000);
}
