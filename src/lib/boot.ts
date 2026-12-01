/**
 * The start-up splash lives in index.html, outside #root, so React mounting
 * never removes it. It stays up over every loader underneath (auth, route
 * code, data, school) and is faded out exactly once, by whichever component
 * first draws a real page. A refresh therefore shows two states: the splash,
 * then the page.
 */
import { useEffect } from 'react';

declare global {
  interface Window {
    __gsBootDone?: boolean;
  }
}

/** How long, from the start of the load, the opening animation needs. */
const SHOW_FOR = 1550;

export function bootDone() {
  if (typeof window === 'undefined' || window.__gsBootDone) return;
  window.__gsBootDone = true;
  document.documentElement.removeAttribute('data-boot-stuck');
  const boot = document.getElementById('boot');
  if (!boot) return;
  /* Let the G land and the name complete (about 1.5s from the first paint)
     before the page shows; on a slower load it has long finished. */
  const wait = Math.max(0, SHOW_FOR - performance.now());
  window.setTimeout(() => {
    // One frame so the page underneath has painted before the fade starts.
    requestAnimationFrame(() => {
      boot.classList.add('bt-out');
      window.setTimeout(() => boot.remove(), 450);
    });
  }, wait);
}

/** Call from a component that renders a real page; pass false until its data is ready. */
export function useBootDone(ready = true) {
  useEffect(() => {
    if (ready) bootDone();
  }, [ready]);
}

/** Never leave the splash up for good, whatever happens underneath. */
export function startBootSafety(ms = 9000) {
  window.setTimeout(bootDone, ms);
}
