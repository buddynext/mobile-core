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

/** Returns `leave`: call it before leaving on purpose (after a save or a delete), then navigate. */
export function useLeaveGuard(usePreventRemove: UsePreventRemove, dirty: boolean): () => void {
  const confirm = useConfirm();
  const strings = useUiStrings();
  const [leaving, setLeaving] = useState(false);
  const allowLeave = usePreventRemove(dirty && !leaving, ({ repeat }) => {
    void confirm({
      title: strings.discardTitle,
      message: strings.discardMessage,
      confirmLabel: strings.discard,
      cancelLabel: strings.keepEditing,
      destructive: true,
    }).then((ok) => {
      if (!ok) return;
      setLeaving(true);
      repeat();
    });
  });
  return () => {
    setLeaving(true);
    allowLeave();
  };
}
