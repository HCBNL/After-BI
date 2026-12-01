/**
 * Has anybody ever signed in on this device?
 *
 * WHY A HINT IS NEEDED AT ALL
 *
 * Firebase answers "is somebody signed in" asynchronously: it reads its own
 * store, then talks to the network, and until it has, `useAuth().loading` is
 * true. The front page used to render nothing at all during that wait, because
 * the route had to know whether to show the product page or send a signed-in
 * head teacher to their portal. So every visitor paid for a question that only
 * matters to the handful of people who have accounts, and a first time visitor
 * on a slow connection sat on a blank screen waiting for an answer about a
 * session they have never had.
 *
 * This is the cheap answer to the same question. One flag, written when the
 * auth state settles and read synchronously on the next visit:
 *
 *   never signed in here  ->  draw the product page at once, and if Firebase
 *                             later says otherwise, redirect then
 *   signed in before      ->  wait, exactly as before, so a head teacher
 *                             opening the app is not shown marketing for a
 *                             moment on the way to their portal
 *
 * It grants nothing and proves nothing. It cannot be used to see a page, read
 * a record or skip a check: every read is still refused or allowed by
 * `firestore.rules` against a real token. The worst a tampered flag can do is
 * make this device wait a moment longer, or show its own owner the front page
 * for one frame.
 */

const KEY = 'gs.session';

/** True if a session has settled on this device before and was signed in. */
export function hadSession(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    /* Storage blocked, private mode, an old browser: assume a new visitor,
       which is the answer that renders something rather than waiting. */
    return false;
  }
}

/** Record how the auth state settled. Called once it is no longer loading. */
export function rememberSession(signedIn: boolean): void {
  try {
    if (signedIn) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    /* Nothing to do: the next visit simply waits for Firebase as it used to. */
  }
}
