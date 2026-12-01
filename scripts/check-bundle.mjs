/**
 * What the browser downloads before it can show anything.
 *
 * Two rules, both of which have already been broken once:
 *
 *   1. The PDF engine is never on the critical path. jsPDF and html2canvas are
 *      about 190 KB gzipped between them and are needed only when somebody
 *      saves a report card. Naming their chunk in `manualChunks` once pulled
 *      them into the static graph, and every visitor to the marketing page
 *      paid for a PDF engine they never used.
 *
 *   2. The entry stays under budget. A regression here is invisible in review
 *      and very visible on a phone in Ikeja.
 *
 * Run after `npm run build`.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const RED = '[31m';
const GREEN = '[32m';
const DIM = '[2m';
const OFF = '[0m';

/** Uncompressed kilobytes fetched before the first screen can render. */
const BUDGET_KB = 1300;

/** Modules that must never be reachable without a dynamic import. */
const LAZY_ONLY = ['jspdf', 'html2canvas', 'purify'];

let failed = 0;
const fail = (msg, detail = '') => {
  failed += 1;
  console.log(`  ${RED}FAIL${OFF}  ${msg}`);
  if (detail) console.log(`        ${DIM}${detail}${OFF}`);
};
const ok = (msg) => console.log(`  ${GREEN}ok${OFF}    ${msg}`);

let html;
try {
  html = readFileSync('dist/index.html', 'utf8');
} catch {
  console.log(`  ${RED}FAIL${OFF}  dist/index.html is missing. Run "npm run build" first.`);
  process.exit(1);
}

/* Everything the entry document tells the browser to fetch straight away. */
const eager = [
  ...html.matchAll(/(?:modulepreload|stylesheet)[^>]*href="\/assets\/([^"]+)"/g),
  ...html.matchAll(/<script[^>]*src="\/assets\/([^"]+)"/g),
].map((m) => m[1]);

console.log('\n  what loads before the first screen\n');

if (eager.length === 0) {
  fail('no entry assets found in dist/index.html', 'the build output has changed shape');
}

/* ------------------------------------------------------- rule 1: lazy only */

for (const name of LAZY_ONLY) {
  const guilty = eager.filter((file) => file.toLowerCase().includes(name));
  if (guilty.length) {
    fail(`${name} is fetched before the first screen`, guilty.join(', '));
  } else {
    ok(`${name} stays off the critical path`);
  }
}

/* ---------------------------------------------------------- rule 2: budget */

let total = 0;
const rows = [];
for (const file of eager) {
  try {
    const size = statSync(join('dist/assets', file)).size;
    total += size;
    rows.push([file, size]);
  } catch {
    fail(`dist/index.html asks for assets/${file}, which was not built`);
  }
}

rows.sort((a, b) => b[1] - a[1]);
for (const [file, size] of rows.slice(0, 8)) {
  console.log(`        ${String(Math.round(size / 1024)).padStart(5)} KB  ${DIM}${file}${OFF}`);
}

const kb = Math.round(total / 1024);
if (kb > BUDGET_KB) {
  fail(`the entry is ${kb} KB, over the ${BUDGET_KB} KB budget`, 'something new is being loaded eagerly');
} else {
  ok(`the entry is ${kb} KB, inside the ${BUDGET_KB} KB budget`);
}

/* --------------------------------- rule 3: no boundary keyed on the route */

const walk = (dir, out = []) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(entry.name)) out.push(p);
  }
  return out;
};

/* Comments blanked out first, so this file's own explanation of the rule is
   not mistaken for a breach of it. */
const stripComments = (src) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');

const keyed = walk('src').filter((f) =>
  /key=\{location\.pathname\}/.test(stripComments(readFileSync(f, 'utf8'))),
);
if (keyed.length) {
  fail(
    'a component is keyed on the pathname, which remounts everything under it on every navigation',
    `${keyed.join(', ')} — use the ErrorBoundary's resetOn prop instead`,
  );
} else {
  ok('nothing is keyed on the pathname');
}

/* ------------------------------- rule 4: the first frame is not a blank page */

/*
 * The shell in index.html is the whole reason nobody sees a white screen while
 * a megabyte of JavaScript is on its way. It has no test that can fail loudly
 * — it is markup — so it is easy to delete during a tidy-up and never notice
 * until somebody on a slow connection says the app "takes a while to appear".
 *
 * This does not check that it looks right. It checks that it is there, that it
 * still carries the mark, and that the built page ships it — which is the
 * failure mode worth catching.
 */
const built = join('dist', 'index.html');
if (!existsSync(built)) {
  fail('dist/index.html is missing', 'run `npm run build` first');
} else {
  /* `page`, not `html` — the outer one is already the same document, and a
     shadowed name here is exactly how a later edit reads the wrong file. */
  const page = readFileSync(built, 'utf8');
  const wants = [
    ['id="boot"', 'the static shell'],
    /*
     * The shell is hidden by a class the app adds, not by a sibling
     * selector any more. This line still demanded `#root:not(:empty) ~
     * #boot`, which has not been in the page since `bootDone()` took the
     * job over — so the suite failed on every build while the mechanism it
     * was guarding worked perfectly.
     *
     * Checked in two halves, because either one alone can rot: the rule has
     * to be in the page, and something has to still add the class. A rule
     * with no caller leaves the splash over the app for ever, which is the
     * failure this check exists to catch.
     */
    ['#boot.bt-out', 'the rule that fades it out when the app paints'],
    ['bt-lockup', 'the G and name that animate in while it waits'],
    /* The element, not just its CSS: the rules once outlived the markup and
       the twelve-second message silently never appeared. */
    ['id="boot-stuck"', 'the message shown if the app never arrives'],
    ["dataset.theme", 'the inline theme stamp that stops a dark user seeing white'],
  ];
  const missing = wants.filter(([needle]) => !page.includes(needle));

  /* The other half: the code that adds that class is still there. */
  const bootSrc = existsSync(join('src', 'lib', 'boot.ts'))
    ? readFileSync(join('src', 'lib', 'boot.ts'), 'utf8')
    : '';
  if (!bootSrc.includes("classList.add('bt-out')")) {
    missing.push(['bt-out', 'the call in src/lib/boot.ts that hides the shell']);
  }
  if (missing.length) {
    fail(
      'the boot shell is not in the built page',
      missing.map(([, what]) => what).join('; ') + ' — see the comment in index.html',
    );
  } else {
    ok('the first frame is an app shell, not a blank page');
  }

  /*
   * And the render-blocking font. A plain stylesheet link to Google Fonts
   * holds the first paint hostage to a third-party request; `media="print"`
   * with an onload swap does not.
   */
  const fontLink = /fonts\.googleapis\.com[^>]*rel="stylesheet"(?![^>]*media="print")/.test(
    page.replace(/<noscript>[\s\S]*?<\/noscript>/g, ''),
  );
  if (fontLink) {
    fail('the font stylesheet is render-blocking', 'add media="print" onload="this.media=\'all\'"');
  } else {
    ok('nothing third-party blocks the first paint');
  }
}

if (failed) {
  console.log(`\n  ${RED}${failed} check${failed === 1 ? '' : 's'} failed${OFF}\n`);
  process.exit(1);
}
console.log(`\n  ${GREEN}all checks passed${OFF}\n`);
