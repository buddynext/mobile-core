/**
 * A picked file on the web is a blob: link that lives only as long as the page. A queued upload sent
 * after a page load cannot read it again: that is a final refusal (410, `file_gone`), so the outbox
 * sets the item aside with a message to pick the file again instead of retrying it for ever.
 */
import { getUiStrings } from '../ui/uiStrings';

export const FILE_GONE = 'file_gone';

/** Carries the code, status and message itself (an app's ApiError) and the axios `response` the outbox reads. */
export function fileGoneError(): Error & { code: string; status: number; response: { status: number; data: { code: string; message: string } } } {
  const message = getUiStrings().fileGone;
  return Object.assign(new Error(message), { code: FILE_GONE, status: 410, response: { status: 410, data: { code: FILE_GONE, message } } });
}

export function isFileGone(error: unknown): boolean {
  const e = error as { code?: unknown; response?: { data?: { code?: unknown } } } | null;
  return e?.code === FILE_GONE || e?.response?.data?.code === FILE_GONE;
}

/**
 * The picked file's bytes (web), or `fileGoneError()` when its blob: link died with an earlier page. Any
 * other failure (a file:// or http link, a network error) is thrown as it is, so it is retried, not set aside.
 */
export async function pickedFileBlob(uri: string): Promise<Blob> {
  try {
    return await (await fetch(uri)).blob();
  } catch (error) {
    if (uri.startsWith('blob:')) throw fileGoneError();
    throw error;
  }
}
