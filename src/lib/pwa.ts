/**
 * Getting GetSchool onto a home screen.
 *
 * Why this matters more here than it would elsewhere: a Nigerian parent is not
 * going to type "getschool.app" into a browser every time results are due, and
 * a school cannot ask two thousand families to install anything from a store.
 * An icon that appears after one tap, from a page they are already on, is the
 * whole distribution strategy.
 *
 * Two browsers, two entirely different mechanics:
 *
 *   Chrome/Edge/Samsung  fire `beforeinstallprompt` when the app qualifies. We
 *                        cancel the browser's own banner, keep the event, and
 *                        fire it from our own button — which converts far
 *                        better than a bar the user has learnt to dismiss.
 *
 *   iOS Safari           has no such event and never will. The only route is
 *                        Share → Add to Home Screen, so all we can do is
 *                        detect it and say so.
 *
 * The state lives in module scope rather than a context because
 * `beforeinstallprompt` fires once, early, and often before React has mounted.
 * A component that waited for it would simply miss it.
 */

/** The event Chrome fires. Not in lib.dom yet. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Already running from the home screen — there is nothing left to install. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    // Safari's own, non-standard, and the only signal iOS gives.
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  // iPadOS 13+ reports itself as a Mac, and the touch points are the give-away.
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export type InstallState = 'ready' | 'ios' | 'installed' | 'unavailable';

export function installState(): InstallState {
  if (installed || isStandalone()) return 'installed';
  if (deferred) return 'ready';
  if (isIos()) return 'ios';
  return 'unavailable';
}

export function subscribeInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Show the browser's install dialog. Resolves true if the user accepted. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const event = deferred;
  // Chrome allows one prompt per event. Drop it whatever the answer, so the
  // button disappears rather than becoming one that silently does nothing.
  deferred = null;
  emit();

  try {
    await event.prompt();
    const { outcome } = await event.userChoice;
    return outcome === 'accepted';
  } catch {
    return false;
  }
}

/**
 * Wire up the listeners and register the service worker.
 *
 * Called once from `main.tsx`, before React renders.
 */
export function initPwa(): void {
  if (typeof window === 'undefined') return;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    installed = true;
    deferred = null;
    emit();
  });

  if (!('serviceWorker' in navigator)) return;

  /*
   * Development gets no service worker at all, and any worker left over from a
   * production visit to the same origin is torn down. A cached shell in front
   * of a dev server is hours of debugging a bug that is not there.
   */
  if (!import.meta.env.PROD) {
    navigator.serviceWorker.getRegistrations?.().then((registrations) => {
      for (const registration of registrations) void registration.unregister();
    });
    return;
  }

  // After load: registering during boot competes with the app's own scripts for
  // a connection that may be a 3G one.
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // An unavailable worker is not an error worth showing anybody. The site
      // works exactly as it did before; it just is not installable.
    });
  });
}
