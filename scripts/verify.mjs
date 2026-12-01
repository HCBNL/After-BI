#!/usr/bin/env node
/**
 * Headless walk of the public site.
 *
 * Serves `dist/` and opens every page a search engine will, checking three
 * things: that it renders something, that nothing threw, and that it carries
 * the metadata it is supposed to. The portal is not walked — there is no sample
 * data any more, so signing in needs a real Firebase project and a real
 * account, and a smoke test that needs credentials is a smoke test nobody runs.
 *
 *   npm run build && npm run verify
 */

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const shots = resolve(root, '.verify');

if (!existsSync(join(dist, 'index.html'))) {
  console.error('  dist/ is missing — run `npm run build` first.');
  process.exit(1);
}

mkdirSync(shots, { recursive: true });

/* ------------------------------------------------------- a static server */

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.xml': 'application/xml',
  '.txt': 'text/plain', '.png': 'image/png', '.woff2': 'font/woff2',
};

const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let file = join(dist, url.pathname);

  // SPA: anything that is not a real file falls through to index.html.
  if (!existsSync(file) || !extname(file)) file = join(dist, 'index.html');

  try {
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  } catch {
    res.writeHead(404).end('not found');
  }
});

await new Promise((done) => server.listen(0, done));
const base = `http://localhost:${server.address().port}`;

/* ------------------------------------------------------------- the walk */

/**
 * The public pages, and how much writing each is expected to carry.
 *
 * This list used to name eleven of them — /about, /academics, /admissions,
 * /student-life, /virtual-tour, /news, /contact and the rest — and every one
 * of those routes was removed when the app was cut back to what a school
 * actually opens it for. So the script reported ten failures on ten pages that
 * were correctly absent, and a report that is nine parts noise is a report
 * nobody reads. These are the pages that exist.
 *
 * The third number is the least text a page can carry and still be worth
 * indexing. It is not one figure for everything: the product page is an
 * argument and should be long, while /blog on a deployment with nothing
 * published yet is a heading and an apology, and failing it for that would be
 * failing it for being honest.
 */
const PAGES = [
  ['/', 'product', 1200],
  ['/blog', 'blog', 150],
];

const executablePath = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const browser = await chromium.launch(existsSync(executablePath) ? { executablePath } : {});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

const problems = [];
let checks = 0;
let passed = 0;

page.on('console', (message) => {
  if (message.type() !== 'error') return;
  const text = message.text();
  // Network, not the app: sandboxes and CI runners often cannot reach Google
  // Fonts or Firestore, and the public site is designed to render without
  // either. A real failure here would show up as an uncaught exception.
  if (text.includes('fonts.googleapis')) return;
  if (text.includes('ERR_TUNNEL_CONNECTION_FAILED') || text.includes('ERR_NAME_NOT_RESOLVED')) return;
  if (text.includes('Could not reach Cloud Firestore backend')) return;
  problems.push(`console: ${text}`);
});
page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`));

console.log('');

for (const [path, name, minText] of PAGES) {
  const before = problems.length;
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(250);

  const text = await page.evaluate(() => document.body.innerText.trim().length);
  const title = await page.title();
  const description = await page
    .locator('meta[name="description"]')
    .first()
    .getAttribute('content')
    .catch(() => null);
  const canonical = await page
    .locator('link[rel="canonical"]')
    .first()
    .getAttribute('href')
    .catch(() => null);

  const ok =
    text > minText &&
    title.length > 8 &&
    Boolean(description) &&
    Boolean(canonical) &&
    problems.length === before;

  checks += 1;
  if (ok) passed += 1;

  console.log(
    `  ${ok ? '·' : '✗'} ${path.padEnd(15)} ${String(text).padStart(6)} chars   ${title.slice(0, 52)}`,
  );
  if (!ok) {
    if (!description) console.log('       no meta description');
    if (!canonical) console.log('       no canonical link');
    if (text <= minText) console.log(`       only ${text} characters, expected at least ${minText}`);
  }

  await page.screenshot({ path: join(shots, `${name}.png`), fullPage: false });
}

/* ---------------------------------------------------- the static SEO files */

for (const file of ['sitemap.xml', 'robots.txt']) {
  checks += 1;
  if (existsSync(join(dist, file))) {
    passed += 1;
    console.log(`  · ${file}`);
  } else {
    console.log(`  ✗ ${file} missing`);
  }
}

await browser.close();
server.close();

console.log(`\n  ${passed}/${checks} checks passed`);
if (problems.length) {
  console.log(`\n  ${problems.length} runtime problems:`);
  for (const problem of [...new Set(problems)].slice(0, 12)) console.log(`    · ${problem}`);
}
console.log(`\n  Screenshots in .verify/\n`);

process.exit(passed === checks ? 0 : 1);
