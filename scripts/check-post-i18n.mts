/**
 * An article in two languages.
 *
 *   npm run check:post-i18n
 *
 * The rule that is easy to get wrong: the BODY decides whether an article
 * counts as translated. A French headline over an English article is worse
 * than an English headline, because the reader only finds out after
 * committing to the page.
 */
import { localisePost } from '../src/lib/site.ts';
let f = 0;
const ok = (l: string, p: boolean, x = '') => { if (!p) f++; console.log(`${p ? 'PASS' : 'FAIL'}  ${l}${x ? ' — ' + x : ''}`); };

const en: any = { id: 'p', title: 'Why scratch cards fail', excerpt: 'A short line.', body: 'The English body.', category: 'Guides' };
const fr: any = { ...en, titleFr: 'Pourquoi les cartes à gratter échouent', excerptFr: 'Une ligne courte.', bodyFr: 'Le corps français.' };

ok('English reader always gets English', localisePost(fr, 'en').title === en.title);
ok('  …and counts as translated', localisePost(fr, 'en').translated);

const t = localisePost(fr, 'fr');
ok('French reader gets the French title', t.title === fr.titleFr, t.title);
ok('French reader gets the French body', t.body === fr.bodyFr);
ok('  …and is flagged translated', t.translated);

const none = localisePost(en, 'fr');
ok('no translation falls back to English', none.title === en.title && none.body === en.body);
ok('  …and is flagged untranslated', !none.translated);

const partial = localisePost({ ...en, titleFr: 'Titre' } as any, 'fr');
ok('a title alone is used', partial.title === 'Titre');
ok('  …but the article is NOT called translated', !partial.translated,
   'the body is what decides');
ok('  …and the body stays English', partial.body === en.body);

const blank = localisePost({ ...en, bodyFr: '   ' } as any, 'fr');
ok('whitespace is not a translation', !blank.translated && blank.body === en.body);

const bodyOnly = localisePost({ ...en, bodyFr: 'Le corps.' } as any, 'fr');
ok('a body alone counts as translated', bodyOnly.translated);
ok('  …with the English title still shown', bodyOnly.title === en.title);

ok('the original is never mutated', en.title === 'Why scratch cards fail' && en.titleFr === undefined);

console.log(f === 0 ? '\nall checks passed' : `\n${f} failed`);
process.exit(f ? 1 : 0);
