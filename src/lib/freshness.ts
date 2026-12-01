/**
 * Keeping an open tab on the current deploy.
 *
 * WHAT VERCEL'S "SKEW PROTECTION" CARD IS ABOUT
 *
 * A teacher opens the portal at 8am and leaves the tab open all day. At noon a
 * new version is deployed. Their tab is still running the 8am code, calling
 * the noon server, and asking for 8am screen files that no longer exist.
 * Vercel's Skew Protection fixes that on paid plans by keeping old deploys
 * alive for a while. This is the free half of it:
 *
 *   · each build writes `/version.json` with its own id (see vite.config.ts);
 *   · when the tab comes back into focus — at most every five minutes — it
 *     asks the server which build is live;
 *   · if it is a newer one, the tab loads it on the person's NEXT move to
 *     another screen. Never in the middle of a screen, where somebody may be
 *     typing marks, and never on a pupil's exam page.
 *
 * `ErrorBoundary` still catches the rarer case where a screen file has already
 * gone missing, and reloads once.
 */

declare const __BUILD_ID__: string | undefined;

const THIS_BUILD = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : '';
const EVERY_MS = 5 * 60_000;

let newer = false;
let lastAsked = 0;

async function ask(): Promise<void> {
  if (!THIS_BUILD || newer || typeof fetch === 'undefined') return;
  if (Date.now() - lastAsked < EVERY_MS) return;
  lastAsked = Date.now();
  try {
    const res = await fetch('/version.json', { cache: 'no-store' });
    if (!res.ok) return;
    const { build } = (await res.json()) as { build?: string };
    if (build && build !== THIS_BUILD) newer = true;
  } catch {
    /* offline: ask again next time */
  }
}

/** Start listening. Safe to call more than once. */
let started = false;
export function watchForNewBuild(): void {
  if (started || typeof window === 'undefined' || !THIS_BUILD) return;
  started = true;
  const check = () => {
    if (document.visibilityState === 'visible') void ask();
  };
  document.addEventListener('visibilitychange', check);
  window.addEventListener('focus', check);
  window.setInterval(check, 30 * 60_000);
}

/**
 * Called on every change of screen. Loads the new build instead, if there is
 * one — a full page load of the address the person was going to anyway.
 */
export function moveToNewBuildIfAny(path: string): boolean {
  if (!newer || path.startsWith('/exam')) return false;
  newer = false;
  window.location.assign(path);
  return true;
}
