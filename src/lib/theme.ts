export type ThemeChoice = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'sss.theme';

function safeRead(): ThemeChoice {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
  } catch {
    /* private mode / blocked storage — fall through to system */
  }
  return 'system';
}

function safeWrite(choice: ThemeChoice) {
  try {
    localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    /* nothing we can do, the in-memory choice still applies for this visit */
  }
}

export function systemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function resolveTheme(choice: ThemeChoice): ResolvedTheme {
  return choice === 'system' ? systemTheme() : choice;
}

/**
 * The colour the OS paints its own chrome with — Android's status bar, a
 * browser's toolbar tint.
 *
 * These are the page's two background colours, not brand colours, and that is
 * the point: on Android the status bar becomes the page, the system picks dark
 * or light glyphs to suit it, and the join disappears in both themes. It used
 * to be brand red, which made a red bar sit above every screen of the app.
 *
 * iOS ignores this once the app is installed — see `.status-bar-scrim` in
 * index.css for what happens there instead — but honours it in a browser tab,
 * so it is still worth keeping in step.
 */
const CHROME: Record<ResolvedTheme, string> = { light: '#ffffff', dark: '#0b0d10' };

/**
 * index.html ships a pair of `theme-color` metas behind `prefers-color-scheme`
 * so the very first paint is right without waiting for this module. From the
 * moment we run, the app's own choice governs — which the media-qualified pair
 * cannot express, because a visitor can pick dark while the phone is light —
 * so we retire it and keep one tag of our own.
 */
function paintSystemChrome(resolved: ResolvedTheme) {
  const head = document.head;
  if (!head) return;

  for (const stale of head.querySelectorAll('meta[name="theme-color"][media]')) stale.remove();

  let tag = head.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  if (!tag) {
    tag = document.createElement('meta');
    tag.name = 'theme-color';
    head.appendChild(tag);
  }
  tag.content = CHROME[resolved];
}

/** Stamps the resolved theme on <html> so the CSS `dark` variant has one selector to match. */
export function applyTheme(choice: ThemeChoice): ResolvedTheme {
  const resolved = resolveTheme(choice);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  paintSystemChrome(resolved);
  return resolved;
}

export function getStoredTheme(): ThemeChoice {
  return safeRead();
}

export function setStoredTheme(choice: ThemeChoice): ResolvedTheme {
  safeWrite(choice);
  return applyTheme(choice);
}

/**
 * Call once at boot, before React renders, to avoid a flash of the wrong theme.
 *
 * If the visitor has not chosen a theme in the app but the host page has
 * already stamped one on <html> — which an embedding viewer does — we honour
 * that rather than overriding it with the OS preference.
 */
export function initTheme(): ResolvedTheme {
  const choice = safeRead();
  const stamped = document.documentElement.dataset.theme;
  const hostChose = choice === 'system' && (stamped === 'light' || stamped === 'dark');

  const resolved: ResolvedTheme = hostChose ? (stamped as ResolvedTheme) : applyTheme(choice);
  if (hostChose) {
    document.documentElement.style.colorScheme = resolved;
    paintSystemChrome(resolved);
  }

  if (typeof window !== 'undefined' && window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      // Only follow the OS once the visitor is genuinely on "system" and no
      // host stamp is in play.
      if (safeRead() === 'system' && !hostChose) applyTheme('system');
    });
  }

  return resolved;
}
