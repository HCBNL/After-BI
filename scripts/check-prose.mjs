/**
 * Does the blog renderer draw markdown, and can an article attack a reader?
 *
 * `Prose.tsx` claims two things in its own header comment, and both are the
 * kind of claim that is true the day it is written and quietly stops being
 * true six months later:
 *
 *   1. it never produces HTML, so a `<script>` in an article is drawn as text
 *   2. link and picture addresses are checked, so `javascript:` is dropped
 *
 * The moment somebody reaches for `dangerouslySetInnerHTML` to fix a rendering
 * bug, both stop holding and nothing else in the build would notice. So this
 * renders the real component through `react-dom/server` and reads the output.
 *
 *   npm run check:prose
 *
 * The component is TSX, which Node cannot import, so it is put through the
 * esbuild that Vite already ships rather than adding a build step of its own.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const GREEN = '[32m';
const RED = '[31m';
const DIM = '[2m';
const OFF = '[0m';

let failed = 0;
const ok = (what) => console.log(`  ${GREEN}ok${OFF}    ${what}`);
const bad = (what, detail) => {
  failed += 1;
  console.log(`  ${RED}FAIL${OFF}  ${what}`);
  if (detail) console.log(`        ${DIM}${detail}${OFF}`);
};

/* ------------------------------------------------------------- transpile */

/*
 * `transformWithOxc`, not `transformWithEsbuild`. Vite 8 stopped shipping
 * esbuild, and the old call now throws telling you so. Oxc emits ESM when the
 * source has imports, which this does, so the result loads straight back.
 */
const { transformWithOxc } = await import('vite');
const source = await readFile(join(root, 'src/components/Prose.tsx'), 'utf8');
const { code } = await transformWithOxc(source, 'Prose.tsx', { lang: 'tsx' });

/*
 * Comments stripped first. The file's own header explains, in prose, why it
 * does not use `dangerouslySetInnerHTML`, and a guard that fails on its own
 * documentation teaches people to delete the guard. Crude but sufficient: this
 * text is never executed, only grepped.
 */
const stripped = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

if (/dangerouslySetInnerHTML/.test(stripped)) {
  bad(
    'Prose.tsx uses dangerouslySetInnerHTML',
    'Article text is typed by hand and rendered to every visitor. It must never become HTML.',
  );
}

const out = join(root, 'node_modules/.tmp/prose.mjs');
await mkdir(dirname(out), { recursive: true });
await writeFile(out, code);

const { Prose } = await import(pathToFileURL(out).href);
const { renderToStaticMarkup } = await import('react-dom/server');
const { createElement } = await import('react');

const draw = (body) => renderToStaticMarkup(createElement(Prose, { body }));

/* ------------------------------------------------------------- it renders */

const markdown = [
  '## A heading',
  '',
  'A paragraph with **bold**, *italic* and a [link](https://getschool.app).',
  '',
  '- first',
  '- second',
  '',
  '1. one',
  '2. two',
  '',
  '> Somebody said this.',
  '',
  '---',
  '',
  '![a classroom](https://res.cloudinary.com/x/image/upload/a.jpg)',
].join('\n');

const html = draw(markdown);

const expectations = [
  ['a heading becomes <h2>', /<h2[^>]*>A heading<\/h2>/],
  ['bold becomes <strong>', /<strong[^>]*>bold<\/strong>/],
  ['italic becomes <em>', /<em>italic<\/em>/],
  ['a link becomes <a href>', /<a href="https:\/\/getschool\.app"/],
  ['an external link opens in a new tab, safely', /rel="noopener noreferrer"/],
  ['a dashed list becomes <ul>', /<ul[^>]*class="[^"]*list-disc/],
  ['a numbered list becomes <ol>', /<ol[^>]*class="[^"]*list-decimal/],
  ['four list items are drawn', /(<li>.*?<\/li>[\s\S]*?){4}/],
  ['a quotation becomes <blockquote>', /<blockquote/],
  ['three dashes become a rule', /<hr/],
  ['a picture becomes <img>', /<img src="https:\/\/res\.cloudinary\.com\/x\/image\/upload\/a\.jpg"/],
  ['a paragraph is drawn', /<p[^>]*>A paragraph/],
];

for (const [what, pattern] of expectations) {
  if (pattern.test(html)) ok(what);
  else bad(what, 'not found in the rendered output');
}

/* ------------------------------------------------------------ it is safe */

console.log('');

const nasty = [
  '<script>alert(1)</script>',
  '',
  '<img src=x onerror="alert(2)">',
  '',
  'A [trap](javascript:alert(3)) and a [data one](data:text/html,<script>alert(4)</script>).',
  '',
  '![payload](javascript:alert(5))',
].join('\n');

const guarded = draw(nasty);

if (!/<script/i.test(guarded)) ok('a <script> tag is drawn as text, not run');
else bad('a <script> tag survived into the output', guarded.slice(0, 200));

if (/&lt;script&gt;/.test(guarded)) ok('the angle brackets are escaped');
else bad('the script tag was not escaped', guarded.slice(0, 200));

if (!/onerror/i.test(guarded.replace(/&quot;|&#x27;/g, '')) || !/<img[^>]*onerror/i.test(guarded)) {
  ok('an inline event handler cannot reach the page');
} else {
  bad('an event handler survived', guarded.slice(0, 200));
}

if (!/javascript:/i.test(guarded)) ok('a javascript: link is dropped');
else bad('a javascript: link survived', guarded.slice(0, 200));

if (!/href="data:/i.test(guarded)) ok('a data: link is dropped');
else bad('a data: link survived', guarded.slice(0, 200));

if (!/<img[^>]*src="javascript:/i.test(guarded)) ok('a javascript: picture is dropped');
else bad('a javascript: picture survived', guarded.slice(0, 200));

/* ------------------------------------------------------- it cannot crash */

console.log('');
for (const [what, body] of [
  ['empty text', ''],
  ['nothing at all', undefined],
  ['a lone bullet', '-'],
  ['an unclosed link', '[open'],
  ['windows line endings', 'one\r\n\r\ntwo'],
]) {
  try {
    draw(body);
    ok(`${what} renders without throwing`);
  } catch (error) {
    bad(`${what} threw`, error.message);
  }
}

console.log('');
console.log(failed ? `  ${RED}${failed} check${failed === 1 ? '' : 's'} failed${OFF}\n` : `  ${GREEN}all checks passed${OFF}\n`);
process.exit(failed ? 1 : 0);
