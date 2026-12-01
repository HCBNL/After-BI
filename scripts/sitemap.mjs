/**
 * Write public/sitemap.xml: every public page, in every language.
 *
 * WHY THIS IS GENERATED AND NO LONGER HAND-WRITTEN
 *
 * Two editions of seventeen pages is thirty-four entries, and each one has
 * to name both editions of itself with `xhtml:link`. Maintained by hand that
 * is sixty-eight lines that must agree with each other, and the first one
 * that drifts silently removes a page from the French index.
 *
 * Run it with `npm run sitemap` after adding a public route, and
 * `npm run check:seo` fails if the file and the routes disagree.
 *
 * THE RULE FOR hreflang IN A SITEMAP
 *
 * Every `<url>` lists EVERY edition of that page, including itself. A set
 * whose members do not all point at each other is not reciprocal, and Google
 * discards the whole cluster rather than guessing — which is the single most
 * common way a translated site ends up with its second language unindexed.
 */

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ORIGIN = 'https://getschool.app';

/** English at the root, French under /fr. Order is the order in the file. */
const LANGS = [
  { code: 'en', prefix: '' },
  { code: 'fr', prefix: '/fr' },
];

/**
 * The public pages, in the order a person would meet them.
 *
 * Articles are deliberately absent: they live in Firestore and are published
 * from the owner console, so a list of them in the repository would be wrong
 * the first time one is written. Every article is linked from /blog, which is
 * here, and that is the path a crawler follows.
 *
 * Nothing behind sign-in is listed.
 */
const PAGES = [
  { path: '/', priority: '1.0', changefreq: 'weekly' },

  { path: '/features', priority: '0.9', changefreq: 'monthly' },
  { path: '/features/getschool-ai', priority: '0.8', changefreq: 'monthly' },
  { path: '/features/cbt-exams', priority: '0.8', changefreq: 'monthly' },
  { path: '/features/id-cards', priority: '0.8', changefreq: 'monthly' },
  { path: '/features/school-fees', priority: '0.8', changefreq: 'monthly' },
  { path: '/features/report-cards', priority: '0.8', changefreq: 'monthly' },
  { path: '/features/lesson-notes', priority: '0.8', changefreq: 'monthly' },
  { path: '/features/attendance', priority: '0.8', changefreq: 'monthly' },
  { path: '/features/question-papers', priority: '0.8', changefreq: 'monthly' },
  { path: '/features/parent-portal', priority: '0.8', changefreq: 'monthly' },

  { path: '/create', priority: '0.9', changefreq: 'monthly' },
  { path: '/demo', priority: '0.9', changefreq: 'monthly' },
  { path: '/about', priority: '0.7', changefreq: 'monthly' },
  { path: '/pricing', priority: '0.9', changefreq: 'monthly' },
  { path: '/partners', priority: '0.7', changefreq: 'monthly' },
  { path: '/blog', priority: '0.7', changefreq: 'weekly' },
];

const url = (prefix, path) => `${ORIGIN}${path === '/' ? `${prefix}/` : `${prefix}${path}`}`;

const entry = (page, lang) => {
  const alternates = LANGS.map(
    (other) =>
      `    <xhtml:link rel="alternate" hreflang="${other.code}" href="${url(other.prefix, page.path)}" />`,
  );
  /* x-default is English: the edition for a reader whose language is neither. */
  alternates.push(
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${url('', page.path)}" />`,
  );
  return [
    '  <url>',
    `    <loc>${url(lang.prefix, page.path)}</loc>`,
    ...alternates,
    `    <changefreq>${page.changefreq}</changefreq>`,
    `    <priority>${page.priority}</priority>`,
    '  </url>',
  ].join('\n');
};

const body = PAGES.flatMap((page) => LANGS.map((lang) => entry(page, lang))).join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!--
  GENERATED FILE — do not edit by hand.

  Run \`npm run sitemap\` after adding or removing a public route, and commit
  the result. The source of truth is scripts/sitemap.mjs.

  ${PAGES.length} pages × ${LANGS.length} languages = ${PAGES.length * LANGS.length} addresses, and every one of them
  returns a different document. A sitemap is a list of pages a crawler should
  fetch, not a list of things the site would like to rank for: padding it with
  anchors on the front page teaches a crawler nothing and asks it to fetch the
  same document four times.

  Each entry names every edition of itself, itself included. That reciprocity
  is what makes Google treat the pair as one page in two languages rather than
  as two pages competing for the same result.
-->
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml"
>
${body}
</urlset>
`;

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'public', 'sitemap.xml');
writeFileSync(out, xml);
console.log(`sitemap.xml — ${PAGES.length * LANGS.length} addresses (${PAGES.length} pages × ${LANGS.length} languages)`);
