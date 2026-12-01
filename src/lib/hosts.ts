/**
 * Three front doors, one code base (the same split as AfterBI).
 *
 *   getschool.app       the website: home, features, pricing, partners, blog,
 *                       about, create your school, book a walkthrough.
 *   app.getschool.app   School mode: it opens on sign in, then every portal.
 *   game.getschool.app  Game mode: it opens on the game sign in, then the game.
 *                       The game owns the whole address there (/login,
 *                       /create, /app ...). Elsewhere it sits under /game.
 *
 * Both are the same Vercel project and the same build. vercel.json sends a
 * visitor to the right one before the page loads; `crossHost` does the same
 * for links followed inside the page. The split only happens on those two
 * real addresses: on localhost or a Vercel preview everything stays on one
 * address, exactly as before.
 *
 * A few public pages answer on both, because printed cards, report cards and
 * QR codes point at them: verify, the digital business card, the result
 * checker and the CBT exam link.
 */
import { splitLangPath } from '@/lib/i18n/locale';

/** The website, as Seo.tsx has it. */
const SITE_URL = (import.meta.env.VITE_SITE_URL ?? 'https://getschool.app').replace(/\/$/, '');

export const APP_URL = (import.meta.env.VITE_APP_URL || 'https://app.getschool.app').replace(/\/$/, '');

export const GAME_URL = (import.meta.env.VITE_GAME_URL || 'https://game.getschool.app').replace(/\/$/, '');

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
};
const SITE_HOST = hostOf(SITE_URL).replace(/^www\./, '');
const APP_HOST = hostOf(APP_URL);
const GAME_HOST = hostOf(GAME_URL);

function here(): string {
  return typeof window === 'undefined' ? '' : window.location.hostname;
}

export function onAppHost(): boolean {
  return here() === APP_HOST;
}
export function onGameHost(): boolean {
  return here() === GAME_HOST;
}
export function onSiteHost(): boolean {
  const h = here();
  return h === SITE_HOST || h === `www.${SITE_HOST}`;
}
/** True only on the three real addresses, where the split applies. */
export function split(): boolean {
  return onAppHost() || onSiteHost() || onGameHost();
}

/** Website pages (the path without its /fr prefix). */
const SITE = /^\/(?:$|features|pricing|partners|blog|about|demo|create|start|signup)(?:\/|$)/;
/** Game mode's own pages, on game.getschool.app. */
const GAME = /^\/(?:$|login|create|verify|app|farm-studio)(?:\/|$)/;
/** Public pages that answer on both school addresses. */
const BOTH = /^\/(?:card|verify|check|exam)(?:\/|$)/;

/**
 * Where this address belongs, when the visitor is on the other door; null
 * when they are already in the right place. Takes the full path, /fr and all.
 */
export function crossHost(fullPath: string): string | null {
  if (!split()) return null;
  const { lang, rest } = splitLangPath(fullPath);
  const prefix = lang === 'en' ? '' : `/${lang}`;
  const underGame = /^\/game(?:\/|$)/.test(rest);
  const gamePath = underGame ? rest.slice(5) || '/' : rest;

  /* The game's address: its own pages stay, /game/... drops the prefix, the rest goes home. */
  if (onGameHost()) {
    if (underGame) return GAME_URL + prefix + (gamePath === '/' ? '' : gamePath);
    if (GAME.test(rest)) return null;
    return (SITE.test(rest) ? SITE_URL : APP_URL) + fullPath;
  }
  /* A game address opened on the website or the school app. */
  if (underGame) return GAME_URL + prefix + (gamePath === '/' ? '' : gamePath);

  if (BOTH.test(rest)) return null;
  const site = SITE.test(rest);
  if (onAppHost() && site && rest !== '/') return SITE_URL + fullPath;
  if (onSiteHost() && !site) return APP_URL + fullPath;
  return null;
}

/** An address in the app, absolute when the split applies. */
export function appUrl(path = '/login'): string {
  return split() || typeof window === 'undefined' ? APP_URL + path : window.location.origin + path;
}

/** A website address, absolute when the split applies (links from the app back to the website). */
export function siteUrl(path = '/'): string {
  return split() ? SITE_URL + (path === '/' ? '' : path) : path;
}

/** A Game mode address (game terms: '/login', '/app/farm'), absolute when the split applies. */
export function gameUrl(path = '/login'): string {
  if (split()) return GAME_URL + (path === '/' ? '' : path);
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return origin + '/game' + (path === '/' ? '' : path);
}
