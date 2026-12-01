/** One import for everything to do with language. */

export type { Lang } from './locale';
export {
  LANGS,
  DEFAULT_LANG,
  LANG_NAMES,
  LANG_SHORT,
  LANG_TAGS,
  INTL_LOCALE,
  isLang,
  localePath,
  splitLangPath,
  preferredLang,
} from './locale';

export type { Dictionary, Translator, Vars } from './translate';
export { makeTranslator, interpolate, dictKey } from './translate';

export { LangProvider, useLang, useT } from './LangContext';
export { bootLang, loadDictionary, switchLang, urlLang, redirectTarget } from './boot';
export type { Boot } from './boot';
