/**
 * The translator itself. No React in here, so it can be unit-tested and so
 * the formatters can be used from a PDF builder or a script.
 *
 * WHY THE KEYS ARE ENGLISH SENTENCES
 *
 * The usual scheme is a key like `pricing.cta.primary` mapped to a sentence
 * in every language. It is the right design for a product that starts
 * multilingual. This one did not: there are tens of thousands of English
 * sentences already written and in place, and the migration cost of naming
 * every one of them is the reason most retrofits stall half-finished.
 *
 * So the key IS the English sentence, and a missing translation falls back to
 * the key. That single property is what makes the rollout safe: a screen
 * nobody has translated yet renders correct English rather than
 * `pricing.cta.primary`, and French can arrive screen by screen without a
 * flag, a branch, or a broken page in between.
 *
 * The cost is real and worth naming: two different English sentences that
 * happen to be identical cannot be translated differently. Where that bites —
 * "Open" the verb against "Open" the status — the call site passes a context,
 * `t('Open', { _: 'status' })`, which the dictionary keys as `Open||status`.
 */

import type { Lang } from './locale';
import { DEFAULT_LANG, INTL_LOCALE } from './locale';

/** One language's sentences. Key: the English. Value: the translation. */
export type Dictionary = Record<string, string>;

/** Values substituted into `{braces}` in a sentence. */
export type Vars = Record<string, string | number>;

/** `_` disambiguates two identical English strings; it is not substituted. */
const CONTEXT = '_';

export const CONTEXT_SEPARATOR = '||';

/** The lookup key for a sentence, with its context if it has one. */
export function dictKey(text: string, context?: string | number): string {
  return context === undefined ? text : `${text}${CONTEXT_SEPARATOR}${context}`;
}

/**
 * Substitute `{name}` for the value given.
 *
 * A placeholder with no matching value is left exactly as written rather than
 * blanked. A sentence reading "Welcome back, {name}" is a visible bug that
 * gets reported; "Welcome back, " is one that ships.
 */
export function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = vars[name];
    return value === undefined ? whole : String(value);
  });
}

export interface Translator {
  /** The sentence in the reader's language, with `{vars}` filled in. */
  (text: string, vars?: Vars): string;
  /** The language being read. */
  lang: Lang;
  /** Singular or plural, each translatable, `{n}` already bound. */
  plural: (count: number, one: string, many: string, vars?: Vars) => string;
  /** A number in the reader's conventions: 1,250 against 1 250. */
  num: (value: number, options?: Intl.NumberFormatOptions) => string;
  /** Money, defaulting to naira because that is what the plans are priced in. */
  money: (value: number, currency?: string) => string;
  /** A date in the reader's conventions, from an ISO string or a Date. */
  date: (value: string | Date, options?: Intl.DateTimeFormatOptions) => string;
  /** A list read out properly: "a, b and c" against "a, b et c". */
  list: (items: string[], type?: 'conjunction' | 'disjunction') => string;
}

/**
 * Build a translator for one language.
 *
 * Kept outside React so the same function serves a component, a PDF and a
 * script. `makeTranslator` is cheap; the provider memoises it anyway so the
 * identity is stable across renders.
 */
export function makeTranslator(lang: Lang, dictionary: Dictionary): Translator {
  const locale = INTL_LOCALE[lang] ?? INTL_LOCALE[DEFAULT_LANG];

  const lookup = (text: string, vars?: Vars): string => {
    const context = vars?.[CONTEXT];
    const key = dictKey(text, context as string | number | undefined);
    /*
     * Falling back twice, on purpose. A string with a context that nobody
     * has translated yet still finds the plain translation if there is one,
     * and failing that falls back to the English it was written in.
     */
    const found = dictionary[key] ?? (context === undefined ? undefined : dictionary[text]) ?? text;
    return interpolate(found, vars);
  };

  const t = ((text: string, vars?: Vars) => lookup(text, vars)) as Translator;

  t.lang = lang;

  /*
   * Two forms, which is enough for English and French and is honest about
   * being enough only for those two.
   *
   * French and English agree on where the line falls with one exception:
   * French treats zero as singular ("0 élève"), English as plural ("0
   * pupils"). `Intl.PluralRules` knows this, so it is asked rather than
   * guessed. A language with a dual or a paucal form would need more
   * branches here, and adding one is the moment to write them.
   */
  const rules = new Intl.PluralRules(locale);
  t.plural = (count, one, many, vars) => {
    const form = rules.select(count) === 'one' ? one : many;
    return lookup(form, { n: count, ...vars });
  };

  t.num = (value, options) => new Intl.NumberFormat(locale, options).format(value);

  t.money = (value, currency = 'NGN') =>
    new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(value);

  t.date = (value, options) => {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : '';
    return new Intl.DateTimeFormat(locale, options ?? { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  };

  t.list = (items, type = 'conjunction') => {
    if (items.length === 0) return '';
    if (items.length === 1) return items[0];
    return new Intl.ListFormat(locale, { style: 'long', type }).format(items);
  };

  return t;
}
