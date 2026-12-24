/**
 * useDraft + useLeaveGuard — every form that edits something saved (UX.md §6).
 *
 * `useDraft(saved)` holds only what the member changed, over what the site last sent, so a refetch
 * never replaces typed text. `useLeaveGuard` asks before unsaved changes are left: Back, swipe and
 * the Android button. Router-agnostic, like backOrHome: pass expo-router's own `usePreventRemove`.
 *
 *   const { form, set, dirty, settled } = useDraft({ bio: me?.bio ?? '' });
 *   const leave = useLeaveGuard(usePreventRemove, dirty);
 */

import { useState } from 'react';

import { sessionStore } from '../session/sessionStore';
import { useConfirm } from './ConfirmSheet';
import { isDirty, withoutSaved } from './draft';
import { useUiStrings } from './uiStrings';

export function useDraft<T extends object>(saved: T) {
  const [edits, setEdits] = useState<Partial<T>>({});
  return {
    form: { ...saved, ...edits } as T,
    set: (patch: Partial<T>) => setEdits((prev) => ({ ...prev, ...patch })),
    dirty: isDirty(saved, edits),
    /** After a save, once `saved` holds the site's answer: pass the values that were sent. */
    settled: (sent: Partial<T>) => setEdits((prev) => withoutSaved(prev, sent)),
  };
}

export type UsePreventRemove = (preventRemove: boolean, callback?: (options: { repeat: () => void }) => void) => () => void;

const whoIsIn = () => {
  const { credentialSiteUrl, credential } = sessionStore.getState();
  return credential ? `${credentialSiteUrl ?? ''} ${credential.userLogin}` : '';
};

/**
 * True once the member who opened this screen is signed out or on another site. The app is then
 * leaving by itself, so nothing may hold the screen: its text can no longer be saved here.
 */
export function useSessionEnded(): () => boolean {
  const [opened] = useState(whoIsIn);
  return () => opened !== '' && whoIsIn() !== opened;
}

/**
 * Returns `leave`: call it before leaving on purpose (after a save or a delete), then navigate.
 * `words` replaces the question where leaving loses something other than typed text (a running quiz).
 */
export function useLeaveGuard(
  usePreventRemove: UsePreventRemove,
  dirty: boolean,
  words?: { title: string; message: string; confirmLabel: string },
): () => void {
  const confirm = useConfirm();
  const strings = useUiStrings();
  const sessionEnded = useSessionEnded();
  const [leaving, setLeaving] = useState(false);
  const leave = () => {
    setLeaving(true);
    allowLeave();
  };
  const allowLeave = usePreventRemove(dirty && !leaving, ({ repeat }) => {
    if (sessionEnded()) {
      leave();
      repeat();
      return;
    }
    void confirm({
      title: strings.discardTitle,
      message: strings.discardMessage,
      confirmLabel: strings.discard,
      cancelLabel: words ? strings.cancel : strings.keepEditing,
      destructive: true,
      ...words,
    }).then((ok) => {
      if (!ok) return;
      leave();
      repeat();
    });
  });
  return leave;
}
