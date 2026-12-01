/**
 * The interface colour: Charcoal, Grey or Blue.
 *
 * Charcoal is the default. Its panels are a deep grey in light mode and
 * charcoal in dark mode. Grey is a lighter neutral. With either, GetSchool red
 * is kept for the small things that should be noticed: buttons, the flower
 * button, a highlight. Blue swaps that red for blue as well.
 *
 * WHAT IT PAINTS
 *
 * Every `brand-*` utility reads `--color-brand-50 … 950`, and the panels read
 * `--hero`. Charcoal is index.css as written, so it needs no style tag.
 *
 * WHO DECIDES
 *
 *   person   their own choice, from the menu: follows them to every device
 *   school   the office's default, from Settings → Appearance
 *   product  Charcoal
 *
 * The first one that is set wins. Anything stored from before (red, green,
 * yellow or a custom colour) is no longer an option and falls back to the next.
 */

/*
 * Self-contained on purpose — no imports — so `npm run check:accent` can load
 * this file directly in Node and hold every palette to the contrast rules.
 * The two helpers below are standard sRGB contrast maths.
 */
function luminance(hex: string): number {
  const v = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const s = parseInt(v.slice(i, i + 2), 16) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export type AccentPreset = 'charcoal' | 'grey' | 'blue';
export type AccentChoice = AccentPreset;

export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;

export interface AccentPalette {
  /** Eleven hex values, 50 → 950. */
  scale: string[];
  /** The panel in light mode: white text sits on it. */
  hero: string;
  /** The panel in dark mode. */
  heroDark: string;
  /** The dot shown in the picker. */
  swatch: string;
}

/* GetSchool red: buttons and highlights under Charcoal and Grey. Exactly index.css. */
const RED = ['#fff1f2', '#ffe0e2', '#ffc5c9', '#ff9aa1', '#fa6570', '#ee3644', '#d81e2b', '#b90f1b', '#991219', '#7f151a', '#45060a'];

export const PRESETS: Record<AccentPreset, AccentPalette & { name: string }> = {
  charcoal: {
    name: 'Charcoal',
    swatch: '#2c2c2e',
    scale: RED,
    hero: '#3a3c42',
    heroDark: '#29292c',
  },
  grey: {
    name: 'Grey',
    swatch: '#8e9099',
    scale: RED,
    hero: '#6b6e77',
    heroDark: '#3a3b40',
  },
  blue: {
    name: 'Blue',
    swatch: '#1238e6',
    scale: ['#eff6ff', '#dbeafe', '#bfdbfe', '#93c5fd', '#60a5fa', '#3b82f6', '#2563eb', '#1d4ed8', '#1e40af', '#1e3a8a', '#0e173a'],
    hero: '#1238e6',
    heroDark: '#0f2fbf',
  },
};

export const PRESET_ORDER: AccentPreset[] = ['charcoal', 'grey', 'blue'];

export function isPreset(value: unknown): value is AccentPreset {
  return value === 'charcoal' || value === 'grey' || value === 'blue';
}

/** A choice that can be applied, or null for "not set". */
export function cleanChoice(value: unknown): AccentChoice | null {
  return isPreset(value) ? value : null;
}

export function paletteFor(choice: AccentChoice): AccentPalette {
  return PRESETS[choice];
}

/* ---------------------------------------------------------------- painting */

const STYLE_ID = 'gs-accent';

function rgba(hex: string, alpha: number): string {
  const v = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * The rules that repaint the app.
 *
 * A `<style>` element rather than inline custom properties on `<html>`,
 * because the header panel has a different value in light and dark and an
 * inline property cannot say "only in dark". The selectors carry
 * `[data-accent]` so they outrank index.css's `:root` and `[data-theme]`
 * rules without `!important`.
 */
export function accentCss(palette: AccentPalette): string {
  const tokens = STEPS.map((step, i) => `--color-brand-${step}: ${palette.scale[i]};`).join(' ');
  const glow = rgba(palette.scale[5], 0.16);
  return [
    `:root[data-accent] { ${tokens} --hero: ${palette.hero}; --accent-500: ${palette.scale[5]}; }`,
    `:root[data-accent][data-theme='dark'] { --hero: ${palette.heroDark}; --hero-glow: ${glow}; }`,
    `@media (prefers-color-scheme: dark) { :root[data-accent]:not([data-theme='light']) { --hero: ${palette.heroDark}; --hero-glow: ${glow}; } }`,
  ].join('\n');
}

/** Paint the app in this colour; `null` (or Charcoal) is index.css as written. */
export function applyAccent(choice: AccentChoice | null): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  let tag = document.getElementById(STYLE_ID) as HTMLStyleElement | null;

  const clean = cleanChoice(choice);
  if (!clean || clean === 'charcoal') {
    tag?.remove();
    delete root.dataset.accent;
  } else {
    if (!tag) {
      tag = document.createElement('style');
      tag.id = STYLE_ID;
      document.head.appendChild(tag);
    }
    tag.textContent = accentCss(paletteFor(clean));
    root.dataset.accent = clean;
  }
  // The browser bar colour follows `--hero`; let anything watching know it moved.
  window.dispatchEvent(new CustomEvent('gs:accent'));
}

/* ------------------------------------------------------------ remembering */

/*
 * Per person, not per device: a family's one phone is shared, and the next
 * person to sign in on it should not inherit the last one's colour.
 */
const personalKey = (uid: string) => `gs.accent.personal.${uid}`;
const EFFECTIVE_KEY = 'gs.accent.effective';
const PERSONAL_EVENT = 'gs:accent-personal';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* the in-memory choice still applies for this visit */
  }
}

/** This person's own choice on this device, before the profile has loaded. */
export function storedPersonalAccent(uid: string | undefined): AccentChoice | null {
  return uid ? cleanChoice(read(personalKey(uid))) : null;
}

/** Remember it, and tell the painter. `null` means "use the school's". */
export function storePersonalAccent(uid: string, choice: AccentChoice | null): void {
  write(personalKey(uid), cleanChoice(choice));
  window.dispatchEvent(new CustomEvent(PERSONAL_EVENT));
}

export function onPersonalAccentChange(listener: () => void): () => void {
  window.addEventListener(PERSONAL_EVENT, listener);
  return () => window.removeEventListener(PERSONAL_EVENT, listener);
}

/** The app's colour when nobody has chosen one. */
export const DEFAULT_ACCENT: AccentPreset = 'charcoal';

/** Person, then school, then the app's default. */
export function effectiveAccent(personal: unknown, school: unknown): AccentChoice {
  return cleanChoice(personal) ?? cleanChoice(school) ?? DEFAULT_ACCENT;
}

/** Remember what was painted, so the next visit's first frame is already right. */
export function rememberEffective(choice: AccentChoice): void {
  write(EFFECTIVE_KEY, choice);
}

/**
 * At boot, before React renders, on the pages that wear the school's colour.
 *
 * The public website always uses Charcoal, which is index.css as written.
 */
export function initAccent(): void {
  if (typeof window === 'undefined') return;
  if (!window.location.pathname.startsWith('/portal')) return;
  /* First visit: paint the default straight away rather than flash red. */
  applyAccent(cleanChoice(read(EFFECTIVE_KEY)) ?? DEFAULT_ACCENT);
}
