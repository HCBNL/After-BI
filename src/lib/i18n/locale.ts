/**
 * Which language a visitor is reading in, and where that lives in the URL.
 *
 * WHY THE FRENCH EDITION HAS ITS OWN ADDRESSES
 *
 * The obvious way to carry a language on a single-page app is `?lang=fr`.
 * It is also the way that does nothing for search: a query string is not a
 * separate document to a crawler, the two editions compete for one result,
 * and `hreflang` has no second URL to point at. So the French edition lives
 * under `/fr`, which is a real address that returns a real page — the Vercel
 * rewrite already sends every unknown path to `index.html`, so this costs no
 * server configuration at all.
 *
 * English stays at the root rather than moving to `/en`. Every page indexed
 * today is an English page at its current address; moving them would throw
 * away whatever ranking they have to gain nothing but symmetry.
 *
 * This module is deliberately free of React and of every other import in the
 * project. `index.html` reads it conceptually (the inline script that stamps
 * `<html lang>` repeats the prefix test in four lines), the service worker
 * must not pull React in, and the language has to be known before the first
 * component renders.
 */

/** The languages the site is published in. */
export const LANGS = ['en', 'fr'] as const;

export type Lang = (typeof LANGS)[number];

export const DEFAULT_LANG: Lang = 'en';

/** What each language calls itself — never translated, by convention. */
export const LANG_NAMES: Record<Lang, string> = {
  en: 'English',
  fr: 'Français',
};

/** The two-letter badge in the switcher, where there is no room for a word. */
export const LANG_SHORT: Record<Lang, string> = {
  en: 'EN',
  fr: 'FR',
};

/** The BCP 47 tag for `<html lang>`, `og:locale` and `Intl`. */
export const LANG_TAGS: Record<Lang, string> = {
  en: 'en',
  fr: 'fr',
};

/**
 * The locale passed to `Intl` for dates, numbers and money.
 *
 * No country is attached on purpose. `fr-FR` would format money the French
 * way and spell dates the French way, which is right, but it also tells every
 * `Intl` lookup that the reader is in France. A bare `fr` gets the same
 * formatting without the claim.
 */
export const INTL_LOCALE: Record<Lang, string> = {
  en: 'en-GB',
  fr: 'fr',
};

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGS as readonly string[]).includes(value);
}

/**
 * The language a path is written in, and the path with the prefix taken off.
 *
 * `/fr/pricing` → `{ lang: 'fr', rest: '/pricing' }`
 * `/pricing`    → `{ lang: 'en', rest: '/pricing' }`
 * `/fr`         → `{ lang: 'fr', rest: '/' }`
 *
 * `/french-schools` is NOT French: the test is for a complete segment, so a
 * page whose slug happens to start with the two letters is left alone.
 */
export function splitLangPath(pathname: string): { lang: Lang; rest: string } {
  const match = /^\/([a-z]{2})(?=\/|$)/.exec(pathname);
  const found = match?.[1];
  if (found && isLang(found) && found !== DEFAULT_LANG) {
    const rest = pathname.slice(match![0].length);
    return { lang: found, rest: rest === '' ? '/' : rest };
  }
  return { lang: DEFAULT_LANG, rest: pathname === '' ? '/' : pathname };
}

/**
 * The address of `path` in `lang`.
 *
 * Takes a path in any language and returns it in the one asked for, so a
 * language switcher can hand back the page the reader is already on rather
 * than dropping them at the front door. Query strings and hashes survive.
 */
export function localePath(lang: Lang, path: string): string {
  const [beforeHash, hash = ''] = path.split('#');
  const [bare, query = ''] = beforeHash.split('?');
  const { rest } = splitLangPath(bare.startsWith('/') ? bare : `/${bare}`);
  const prefixed = lang === DEFAULT_LANG ? rest : rest === '/' ? `/${lang}` : `/${lang}${rest}`;
  return `${prefixed}${query ? `?${query}` : ''}${hash ? `#${hash}` : ''}`;
}

/** Where the preference is kept between visits. */
export const LANG_KEY = 'gs.lang';

/**
 * The language to open in, for a visitor with no prefix in their URL.
 *
 * Order: what they chose last, then what their browser asks for, then
 * English. A saved choice beats the browser because a reader who switched to
 * French on a French-speaking phone, then switched back, meant it.
 *
 * Never guesses from a country. A phone bought in Dakar and a phone bought in
 * Accra both report their language, and that is the thing worth reading.
 */
export function preferredLang(nav?: { languages?: readonly string[]; language?: string }): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (isLang(saved)) return saved;
  } catch {
    /* private window, blocked storage — fall through to the browser */
  }
  const source = nav ?? (typeof navigator === 'undefined' ? undefined : navigator);
  const wanted = source?.languages ?? (source?.language ? [source.language] : []);
  for (const tag of wanted) {
    const base = tag.slice(0, 2).toLowerCase();
    if (isLang(base)) return base;
  }
  return DEFAULT_LANG;
}

