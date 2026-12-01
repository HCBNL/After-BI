/**
 * Settling the language before React mounts.
 *
 * WHY THIS HAPPENS BEFORE THE FIRST RENDER AND NOT INSIDE A COMPONENT
 *
 * Two things depend on knowing the language before anything paints.
 *
 * The first is the router's `basename`. Setting it to `/fr` makes every
 * `<Link to="/pricing">` already written anywhere in the app resolve to
 * `/fr/pricing`, and every `<Route path="/pricing">` match it, with no change
 * at either site. That is the whole reason the French edition did not require
 * touching two hundred files, and `basename` is fixed when the router is
 * created.
 *
 * The second is the dictionary. Awaiting it here means a component never
 * renders a sentence in the wrong language and then corrects itself; there is
 * no flash, no loading state inside the tree, and `t()` is synchronous
 * everywhere. The start-up splash in `index.html` is still covering the page
 * while the fetch happens.
 *
 * Switching language is therefore a real navigation rather than a state
 * change — see `switchLang` at the bottom, and the note there on why.
 */

import type { Lang } from './locale';
import { DEFAULT_LANG, LANG_KEY, isLang, localePath, preferredLang, splitLangPath } from './locale';
import type { Dictionary } from './translate';

/** Dictionaries already fetched this session. English needs none. */
const cache = new Map<Lang, Dictionary>([['en', {}]]);

export async function loadDictionary(lang: Lang): Promise<Dictionary> {
  const cached = cache.get(lang);
  if (cached) return cached;
  try {
    /*
     * Listed rather than interpolated. A bare `./dictionaries/${lang}.ts`
     * makes Vite emit a chunk for every file in the folder and resolve it at
     * run time; naming them keeps the graph static and the chunk names
     * stable, which matters for the long-cache headers on /assets.
     */
    const module = lang === 'fr' ? await import('./dictionaries/fr') : null;
    const dictionary = (module?.default ?? {}) as Dictionary;
    cache.set(lang, dictionary);
    return dictionary;
  } catch {
    /*
     * A dictionary that will not load is not a broken site: every key is
     * already an English sentence, so an empty dictionary renders the app in
     * English. Degraded, not down.
     */
    cache.set(lang, {});
    return {};
  }
}

/**
 * The language this page load is in, from the address bar.
 *
 * The URL wins over the saved preference, always. A French reader who is sent
 * an English link should see the English page they were sent, not be silently
 * moved; the switcher is right there if they want otherwise.
 */
export function urlLang(pathname = location.pathname): Lang {
  return splitLangPath(pathname).lang;
}

/**
 * Where an unprefixed visit should actually go, or null to stay put.
 *
 * Only an explicit past choice redirects. A reader who switched to French
 * before and then typed the bare domain gets French, because they asked once
 * already.
 *
 * A browser merely *reporting* French does NOT redirect, which is deliberate
 * and costs something. Auto-redirecting on `Accept-Language` is the thing
 * Google asks sites not to do — a crawler reports no language, gets English,
 * and the French edition it is being told about in `hreflang` looks like a
 * page nobody is ever sent to. The switcher is visible in the header on every
 * page instead, and a first-time French speaker clicks it once.
 */
export function redirectTarget(pathname = location.pathname, searchAndHash = location.search + location.hash): string | null {
  if (splitLangPath(pathname).lang !== DEFAULT_LANG) return null;
  /* An explicit `?lang=fr` is honoured once and then lives in the path. */
  const asked = new URLSearchParams(location.search).get('lang');
  if (isLang(asked) && asked !== DEFAULT_LANG) {
    const clean = new URLSearchParams(location.search);
    clean.delete('lang');
    const query = clean.toString();
    return localePath(asked, `${pathname}${query ? `?${query}` : ''}${location.hash}`);
  }
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(LANG_KEY);
  } catch {
    /* no storage, no saved choice, nothing to honour */
  }
  if (!isLang(saved) || saved === DEFAULT_LANG) return null;
  return localePath(saved, `${pathname}${searchAndHash}`);
}

export interface Boot {
  lang: Lang;
  dictionary: Dictionary;
  /** `/fr`, or undefined for English at the root. */
  basename?: string;
}

/**
 * Everything the router and the provider need, resolved.
 *
 * Returns null when the page is being redirected, so the caller knows not to
 * mount an app that is about to be thrown away.
 */
export async function bootLang(): Promise<Boot | null> {
  const target = redirectTarget();
  if (target && target !== location.pathname + location.search + location.hash) {
    location.replace(target);
    return null;
  }
  const lang = urlLang();
  const dictionary = await loadDictionary(lang);
  return { lang, dictionary, basename: lang === DEFAULT_LANG ? undefined : `/${lang}` };
}

/**
 * Change language, by going to the same page's other address.
 *
 * A full navigation rather than a state update, and that is a choice worth
 * defending. The router's `basename` is fixed at creation, so switching in
 * place would mean tearing the router down and standing a new one up with a
 * different base — remounting the entire tree, losing every piece of state
 * anyway, and leaving a window in which half-rendered links point at the old
 * prefix. A navigation gets the basename, the dictionary, `<html lang>`, the
 * canonical tag and the metadata right by construction.
 *
 * It costs one page load, on an action a reader takes roughly once.
 */
export function switchLang(lang: Lang, here = location.pathname + location.search + location.hash): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* the URL still carries the choice for this visit */
  }
  location.assign(localePath(lang, here));
}

export { preferredLang };
