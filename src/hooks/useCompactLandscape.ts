import { useSyncExternalStore } from 'react';

/**
 * A phone held on its side — and nothing else.
 *
 * WHY THIS NEEDS TO BE JAVASCRIPT AT ALL
 *
 * Almost all of the landscape work is CSS, and CSS is where it belongs: see
 * the long note under `.px-safe-x` in index.css. Two things cannot be done
 * there, because they are differences in what is RENDERED rather than in how
 * it is painted:
 *
 *   • the rail drops its labels, its search field and its collapse button in
 *     landscape. Hiding them with CSS would still build them, still put the
 *     search input in the tab order, and still let a screen reader read out a
 *     column of names that is not on the screen;
 *   • the bottom bar and the rail must never both be mounted. They are
 *     siblings in the shell and each is `aria-label="Main"`, so two of them at
 *     once is two main navigations announced to anybody not looking at the
 *     screen, whichever one happens to be painted.
 *
 * So the query is read once, here, and the two components agree on the answer.
 *
 * THE QUERY IS THE SAME ONE THE STYLESHEET USES
 *
 * Written out in full in index.css, with the reasoning for each clause. Keep
 * the two in step: if they ever disagree the app gets a rail and a bar at the
 * same time, or neither, which is the one failure mode this hook exists to
 * make impossible. Short version — at least 600px across, below the laptop
 * breakpoint, on its side and under 520px tall: a phone turned sideways, and
 * not an iPad, a short desktop window, or an upright phone whose viewport the
 * on-screen keyboard has made wider than it is tall. That last one is why
 * there is a minimum width at all; index.css has the full story.
 */
export const COMPACT_LANDSCAPE =
  '(min-width: 37.5rem) and (max-width: 1023.98px) and (orientation: landscape) and (max-height: 32.5rem)';

/*
 * `useSyncExternalStore` rather than `useState` and an effect.
 *
 * Rotating the phone changes the answer, and with the effect version React
 * paints one frame with the stale value before the listener runs — which on
 * this particular state means a frame with the bottom bar still up and the
 * rail already beside it. This subscribes properly and reads the live value
 * during render, so the first paint after a rotation is already correct.
 *
 * The server snapshot is `false`: no window, no media query, and portrait is
 * the layout to fall back to.
 */
function subscribe(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const query = window.matchMedia(COMPACT_LANDSCAPE);
  /* Safari below 14 has no addEventListener on a MediaQueryList. */
  if (query.addEventListener) {
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }
  query.addListener(onChange);
  return () => query.removeListener(onChange);
}

function snapshot(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(COMPACT_LANDSCAPE).matches;
}

export function useCompactLandscape(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
