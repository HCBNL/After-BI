/**
 * The reader's language, handed to every component.
 *
 * Deliberately dull. The language and its dictionary are settled in
 * `boot.ts` before React mounts and passed in as props, so there is no
 * fetching, no loading state and no effect in here — `t()` is synchronous
 * everywhere and never returns the wrong language first.
 *
 * The URL is the truth: `/fr/pricing` is French because of what it says. The
 * router's `basename` keeps the prefix off every path the app itself handles,
 * so nothing below this line has to know the prefix exists.
 */

import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { Lang } from './locale';
import { DEFAULT_LANG, localePath } from './locale';
import type { Dictionary, Translator } from './translate';
import { makeTranslator } from './translate';

interface LangValue {
  lang: Lang;
  t: Translator;
  /** The reader is on a translated edition rather than the English original. */
  translated: boolean;
  /** This same page's address in another language, prefix and all. */
  pathIn: (lang: Lang) => string;
}

const LangCtx = createContext<LangValue | null>(null);

export function LangProvider({
  lang,
  dictionary,
  children,
}: {
  lang: Lang;
  dictionary: Dictionary;
  children: ReactNode;
}) {
  const value = useMemo<LangValue>(
    () => ({
      lang,
      t: makeTranslator(lang, dictionary),
      translated: lang !== DEFAULT_LANG,
      /*
       * Built from `location` rather than from the router, because the
       * router's view of the path has the language prefix stripped out by
       * `basename` and this is the one place that needs it back.
       */
      pathIn: (next: Lang) =>
        localePath(next, typeof location === 'undefined' ? '/' : location.pathname + location.search + location.hash),
    }),
    [lang, dictionary],
  );

  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

/**
 * The language context. Safe outside a provider: a component rendered in a
 * test, in a PDF builder, or in an error boundary that sits above the tree
 * gets plain English instead of a crash, which is the right trade for a hook
 * this widely called.
 */
export function useLang(): LangValue {
  return (
    useContext(LangCtx) ?? {
      lang: DEFAULT_LANG,
      t: makeTranslator(DEFAULT_LANG, {}),
      translated: false,
      pathIn: (next: Lang) => localePath(next, typeof location === 'undefined' ? '/' : location.pathname),
    }
  );
}

/** The translator alone — what nearly every component actually wants. */
export function useT(): Translator {
  return useLang().t;
}
