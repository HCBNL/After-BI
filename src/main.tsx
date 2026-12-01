import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { BrandProvider } from './context/BrandContext';
import { ToastProvider } from './components/ui';
import { initTheme } from './lib/theme';
import { initAccent } from './lib/accent';
import { initPwa } from './lib/pwa';
import { lockZoom } from './lib/lockZoom';
import { startBootSafety } from './lib/boot';
import { LangProvider, bootLang } from './lib/i18n';
import './index.css';

/* The old first-time tour kept a "seen" flag per role on each device. It is gone, so are its flags. */
try {
  Object.keys(localStorage)
    .filter((key) => key.startsWith('getschool.tour.'))
    .forEach((key) => localStorage.removeItem(key));
} catch {
  /* storage blocked: nothing to clear */
}

// Stamp the theme before React paints, so there is no flash of the wrong mode.
initTheme();
// And the interface colour, on portal pages, for the same reason.
initAccent();

// Listen for `beforeinstallprompt` before React mounts — Chrome fires it once,
// early, and a component that waited for it would simply miss it.
initPwa();

// Hold the page at 100%. The viewport meta covers Android and desktop; this
// closes the iOS and ctrl+wheel gaps. See `src/lib/lockZoom.ts`.
lockZoom();

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root is missing from index.html');

/*
 * The language is settled before anything mounts.
 *
 * `bootLang` reads it from the address, fetches that dictionary, and returns
 * the router's `basename` — `/fr`, or nothing at all for English at the root.
 * Giving the router a base is what lets every `<Link to="/pricing">` and
 * every `<Route path="/pricing">` already written in the app work unchanged
 * on the French edition.
 *
 * It returns null when it has sent the browser somewhere else, in which case
 * there is no point mounting an app that is about to be discarded.
 *
 * The splash in index.html is covering the page throughout, so the wait for
 * one small JSON-shaped chunk is not visible. English resolves immediately:
 * its dictionary is empty, because the keys are the English.
 */
void bootLang().then((boot) => {
  if (!boot) return;

  /*
   * A data router (one catch-all route around the whole app). Game mode needs
   * it: the farm asks "Leave the game?" before you move away (useBlocker),
   * which only works with a data router. The school portals are unchanged:
   * App still declares every route with <Routes>, exactly as before.
   */
  const router = createBrowserRouter(
    [
      {
        path: '*',
        element: (
          <LangProvider lang={boot.lang} dictionary={boot.dictionary}>
            {/*
              Branding wraps everything, including the public site: a visitor who
              has not signed in still has to see the right school's crest and
              colours.
            */}
            <BrandProvider>
              <ToastProvider>
                <AuthProvider>
                  <App />
                </AuthProvider>
              </ToastProvider>
            </BrandProvider>
          </LangProvider>
        ),
      },
    ],
    { basename: boot.basename || undefined },
  );

  createRoot(container).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );

  // The splash in index.html stays until a real page calls bootDone();
  // this is the backstop. See src/lib/boot.ts.
  startBootSafety(9000);
});
