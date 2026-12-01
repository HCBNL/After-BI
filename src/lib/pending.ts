/**
 * What is waiting for this person, keyed by the action it belongs to.
 *
 * THE RULE THIS SUPPORTS
 *
 * Nothing that needs attention is drawn as a bar across the top of a screen.
 * A bar pushes the layout down, sits over the page's own design, and is
 * ignored within a day. Instead, anything waiting does two things:
 *
 *   1. puts a red, pulsing dot on the button that leads to it, wherever that
 *      button appears (home tiles, menu, bottom bar, side rail), and
 *   2. pops up once, when the portal is opened, so it is not missed.
 *
 * A watcher (for the owner, `EnquiryWatch`) sets the count here; every
 * button reads it through `usePending` and draws `ActionDot`. The ids are the
 * action ids from `src/lib/tiles.ts`, so a button needs no knowledge of what
 * is being counted.
 */

import { useSyncExternalStore } from 'react';

type Counts = Readonly<Record<string, number>>;

let counts: Counts = {};
const listeners = new Set<() => void>();

export function setPending(actionId: string, count: number): void {
  const next = Math.max(0, Math.floor(count));
  if ((counts[actionId] ?? 0) === next) return;
  counts = { ...counts, [actionId]: next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** How many things are waiting behind this action. 0 when nothing is. */
export function usePending(actionId: string): number {
  return useSyncExternalStore(
    subscribe,
    () => counts[actionId] ?? 0,
    () => 0,
  );
}

/** True when anything at all is waiting, for a button that hides several actions (the Menu). */
export function useAnyPending(actionIds: readonly string[]): boolean {
  return useSyncExternalStore(
    subscribe,
    () => actionIds.some((id) => (counts[id] ?? 0) > 0),
    () => false,
  );
}
