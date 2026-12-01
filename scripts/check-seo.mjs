#!/usr/bin/env node
/**
 * The front door's search-engine surface, checked without deploying it.
 *
 *   npm run check:seo
 *
 * WHAT THIS IS GUARDING AGAINST
 *
 * Not "is the SEO good", which no script can answer. One specific thing: the
 * site describing a shape it does not have. The stacked links under a search
 * result are built by Google out of a small set of named destinations that
 * each return a page of their own and are linked from the site's own
 * navigation. Four separate files have to agree about what those destinations
 * are — `src/lib/features.ts`, `public/sitemap.xml`, the routes in
 * `src/App.tsx`, and the footer in `chrome.tsx` — and the failure mode when
 * they drift is silent. A URL in the sitemap with no route behind it is a soft
 * 404 the crawler holds against the whole site; a page with no internal link
 * pointing at it may as well not exist.
 *
 * It also refuses the two pieces of structured data that earn manual actions:
 * an invented rating, and a search action pointing at a search page this site
 * does not have.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { FEATURE_PAGES, featurePath, featureBySlug } from '../src/lib/features.ts';
import { featurePage } from '../src/lib/featureContent.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFile(join(root, p), 'utf8');

let failures = 0;
const check = (name, ok, detail) => {
  if (ok) console.log(`  \x1b[32mok\x1b[0m    ${name}`);
  else {
    failures += 1;
    console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `\n          ${detail}` : ''}`);
  }
};

const [sitemap, robots, app, chrome, seo, home] = await Promise.all([
  read('public/sitemap.xml'),
  read('public/robots.txt'),
  read('src/App.tsx'),
  read('src/components/marketing/chrome.tsx'),
  read('src/lib/seo.ts'),
  read('src/pages/public/HomePage.tsx'),
]);

/* ---------------------------------------------------------- the five */

check('there are nine feature pages', FEATURE_PAGES.length === 9, `got ${FEATURE_PAGES.length}`);

check(
  'every slug is unique',
  new Set(FEATURE_PAGES.map((p) => p.slug)).size === FEATURE_PAGES.length,
);
check(
  'every name is unique',
  new Set(FEATURE_PAGES.map((p) => p.name)).size === FEATURE_PAGES.length,
  'two destinations with one name is two destinations Google cannot tell apart',
);
check('lookup by slug works', featureBySlug('report-cards')?.name === 'Report cards');
check('an unknown slug is undefined, not a throw', featureBySlug('nope') === undefined);

for (const link of FEATURE_PAGES) {
  const page = featurePage(link.slug);
  check(`${link.slug}: has its page content`, Boolean(page));
  if (!page) continue;
  /*
   * A description over 160 characters is truncated in the result with an
   * ellipsis, usually mid-clause. Under about 70 and the engine tends to write
   * its own from the page instead.
   */
  const n = page.description.length;
  check(
    `${page.slug}: the description fits a result (${n} chars)`,
    n >= 70 && n <= 165,
    'aim for 120 to 160 characters',
  );

  check(
    `${page.slug}: the sitelink name is short enough to be one`,
    page.name.length <= 22 && page.name.split(' ').length <= 3,
    `"${page.name}" — two or three words, no verb, no brand name`,
  );

  check(`${page.slug}: it says something`, page.sections.length >= 2 && page.faq.length >= 2);

  /* Every claim on these pages is a sentence somebody will be held to. */
  check(
    `${page.slug}: no rating or count is claimed`,
    !/\b(\d+[,\d]*\+? schools|rated|stars?|reviews?)\b/i.test(
      JSON.stringify(page),
    ),
    'an unverifiable number on a marketing page is the one thing a school checks',
  );

  check(
    `${page.slug}: no em dash or en dash`,
    !/[—–]/.test(JSON.stringify(page)),
    'house style, and the same rule the model is given',
  );
}

/* ------------------------------------------------- the four files agree */

const loc = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

check('the sitemap has the index page', loc.some((u) => u.endsWith('/features')));

const missingFromSitemap = FEATURE_PAGES.filter(
  (page) => !loc.some((url) => url.endsWith(featurePath(page))),
);
check(
  'every feature page is in the sitemap',
  missingFromSitemap.length === 0,
  missingFromSitemap.map((p) => featurePath(p)).join(', '),
);

/* And nothing in the sitemap that no longer exists — a soft 404 at scale. */
const stray = loc
  .filter((url) => /\/features\/[^/]+$/.test(url))
  .filter((url) => !FEATURE_PAGES.some((page) => url.endsWith(featurePath(page))));
check('the sitemap lists no feature page that has been removed', stray.length === 0, stray.join(', '));

check(
  'the routes exist',
  app.includes('path="/features"') && app.includes('path="/features/:slug"'),
  'a URL in the sitemap with no route behind it is a soft 404',
);

check(
  'the footer builds its links from the same list',
  chrome.includes('featureBySlug') && chrome.includes('featurePath'),
  'hand-typed footer links are how the anchor text drifts from the page names',
);

check(
  'the front page links to every one of them',
  (home.includes('FEATURE_PAGES.map') || home.includes('premiumLast(FEATURE_PAGES')) && home.includes('featurePath'),
  'a page nothing links to is a page that may as well not exist',
);

check(
  'the JSON-LD graph is built from the same list',
  seo.includes('FEATURE_PAGES') && seo.includes("'@type': 'ItemList'"),
);

/* --------------------------------------------------- no dead anchors */

/*
 * A bare `#features` in the shared header or footer is a link that works on
 * the front page and silently does nothing on the six other pages that draw
 * the same chrome. `/#features` navigates home first.
 */
const deadAnchors = [
  ...chrome.matchAll(/(?:href|to)=(?:"|\{')(#[a-z-]+)/g),
].map((m) => m[1]);
check(
  'the shared header and footer carry no bare anchors',
  deadAnchors.length === 0,
  `${deadAnchors.join(', ')} — inert on every page but the front one. Use /#id`,
);

/* ------------------------------------------------ what is not claimed */

/*
 * Comments stripped first. This file explains at length WHY it claims neither
 * of these, and a grep over the raw source therefore found both of them in the
 * prose and failed — a check that fails on its own rationale is a check
 * somebody deletes.
 */
const seoCode = seo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

check(
  'no aggregateRating is claimed',
  !/aggregateRating/.test(seoCode),
  'rating markup with no visible reviews behind it is the commonest manual action there is',
);
check(
  'no SearchAction is claimed',
  !/SearchAction/.test(seoCode),
  'it promises a search URL this site does not have',
);

/* ------------------------------------------------------------ robots */

check('robots.txt points at the sitemap', /Sitemap:\s*https:\/\/getschool\.app\/sitemap\.xml/.test(robots));
check(
  'robots.txt does not block the feature pages',
  !/Disallow:\s*\/features/.test(robots),
  'they are the pages the whole exercise exists to get indexed',
);
check(
  'the portal is still kept out',
  /Disallow:\s*\/portal\//.test(robots),
);

/* ------------------------------------------------------------------ done */

console.log(failures ? `\n  ${failures} failed\n` : '\n  \x1b[32mall checks passed\x1b[0m\n');
process.exit(failures ? 1 : 0);
