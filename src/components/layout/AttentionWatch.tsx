/**
 * The one thing that lights the dots. Renders nothing.
 *
 * Mounted once by the shell, in the same way `EnquiryWatch` owns the owner's
 * enquiry count — and for the same reason. `pending.ts` is a module-level
 * store, so whoever writes to it has to be a single, long-lived owner: two
 * writers means the first one to unmount zeroes counts the second is still
 * responsible for, which on the home screen (where two bells are mounted, one
 * of them merely hidden) blanked every dot in the app on the way out.
 *
 * What it buys, for one line in the shell: the rail, the bottom bar, the menu
 * sheet and the home tiles all show a dot on the button that leads to the
 * work. None of them needed changing — they have read `usePending(action.id)`
 * since the owner's enquiries, and this simply gives them something to read.
 */

import { useEffect } from 'react';
import { useAttention } from '@/hooks/useAttention';
import { setPending } from '@/lib/pending';

export function AttentionWatch() {
  const { items } = useAttention();

  useEffect(() => {
    /*
     * Added up per action, not written one after another.
     *
     * Several items can share a button — a teacher's returned notes and their
     * drafts are both Lesson notes — and writing them in turn would leave the
     * dot showing whichever happened to be last rather than the total.
     */
    const byAction = new Map<string, number>();
    for (const item of items) byAction.set(item.actionId, (byAction.get(item.actionId) ?? 0) + item.count);
    for (const [actionId, count] of byAction) setPending(actionId, count);

    /* Cleared on sign-out, or a dot outlives the person it was about. */
    return () => {
      for (const actionId of byAction.keys()) setPending(actionId, 0);
    };
  }, [items]);

  return null;
}
