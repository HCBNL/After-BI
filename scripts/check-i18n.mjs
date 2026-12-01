#!/usr/bin/env node
/**
 * The French edition, driven in a real browser against the real build.
 *
 *   npm run build && npm run check:i18n
 *
 * WHAT IT IS GUARDING AGAINST
 *
 * Not "is the French good", which no script can answer. Four specific
 * failures, each of which is silent and each of which has happened:
 *
 *   1. A page that renders in English under /fr because somebody added a
 *      screen and forgot `useT`.
 *   2. A canonical or `hreflang` that points at the wrong edition, which
 *      quietly removes the French pages from Google's index.
 *   3. A link that drops the reader back into English mid-journey.
 *   4. French overflowing a layout built for English, which runs about a
 *      fifth shorter.
 *
 * It needs a preview server on 5219 (`npx vite preview --port 5219`) and
 * Chromium. Network calls to Firebase and Cloudinary fail in a sandbox and
 * are expected; the checks never depend on them.
 */
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'http://localhost:5219';
/* Where the screenshots land: a folder beside the build, so they are findable
   on any machine rather than in whatever temporary directory this was first
   written in. */
const SHOT = join(process.cwd(), 'shots');
mkdirSync(SHOT, { recursive: true });

let fails = 0;
const ok = (label, pass, extra = '') => {
  if (!pass) fails += 1;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`);
};

/*
 * Playwright resolves a browser by a build number baked into the library
 * version, so one installed by a slightly different version sits on disk and
 * is still reported as missing. Look where it was told to look, take what is
 * there, and otherwise leave Playwright to find its own — same rule as
 * `layout-check.mjs`.
 */
function findChromium() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (!root || !existsSync(root)) return undefined;
  for (const entry of readdirSync(root)) {
    if (!entry.startsWith('chromium')) continue;
    for (const dir of ['chrome-linux', 'chrome-linux64']) {
      const candidate = join(root, entry, dir, 'chrome');
      if (existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

const executablePath = findChromium();
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  args: ['--no-sandbox'],
});
const errors = [];

async function open(path, { width = 1280, height = 900 } = {}) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => errors.push(`${path}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${path} console: ${m.text()}`); });
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  return page;
}

/* ---------------------------------------------------------- the English side */
{
  const page = await open('/');
  const html = await page.locator('html').getAttribute('lang');
  ok('/ declares lang="en"', html === 'en', html ?? 'none');
  const body = await page.locator('body').innerText();
  ok('/ says the continental line', /operating system for African schools/i.test(body));
  ok('/ does not say Lagos or Nigeria', !/\bLagos\b|\bNigerian?\b/.test(body), (body.match(/\bLagos\b|\bNigerian?\b/g) ?? []).join(', '));
  const canon = await page.locator('link[rel=canonical]').getAttribute('href');
  ok('/ canonical is the root', canon === 'https://getschool.app', canon ?? 'none');
  const alts = await page.locator('link[rel=alternate]').evaluateAll((ls) =>
    ls.map((l) => `${l.getAttribute('hreflang')}=${l.getAttribute('href')}`),
  );
  ok('/ names both editions + x-default', alts.length === 3 && alts.some((a) => a.startsWith('fr=')), alts.join(' '));
  await page.screenshot({ path: `${SHOT}/en-home.png`, fullPage: false });
  await page.close();
}

/* ---------------------------------------------------------- the French side */
{
  const page = await open('/fr');
  const lang = await page.locator('html').getAttribute('lang');
  ok('/fr declares lang="fr"', lang === 'fr', lang ?? 'none');

  const body = await page.locator('body').innerText();
  ok('/fr front page is in French', /système d.exploitation des établissements africains/i.test(body));
  ok('/fr nav is translated', /Fonctionnalités/.test(body) && /Tarifs/.test(body), body.slice(0, 120).replace(/\n/g, ' | '));
  ok('/fr term steps are translated', /Votre trimestre, en quatre étapes/.test(body));
  ok('/fr FAQ heading is translated', /Questions fréquentes/.test(body));
  ok('/fr has no stray English CTA', !/Get started|Book a walkthrough/.test(body));

  const canon = await page.locator('link[rel=canonical]').getAttribute('href');
  ok('/fr canonical points at the French page', canon === 'https://getschool.app/fr', canon ?? 'none');
  const locale = await page.locator('meta[property="og:locale"]').getAttribute('content');
  ok('/fr og:locale is fr', locale === 'fr', locale ?? 'none');
  const title = await page.title();
  ok('/fr has a title', Boolean(title), title);
  await page.screenshot({ path: `${SHOT}/fr-home.png`, fullPage: false });
  await page.close();
}

/* ------------------------------------------- links stay inside the edition */
{
  const page = await open('/fr');
  await page.locator('nav[aria-label] a', { hasText: 'Tarifs' }).first().click();
  await page.waitForTimeout(900);
  const url = page.url();
  ok('a French nav link stays under /fr', url.endsWith('/fr/pricing'), url);
  const body = await page.locator('body').innerText();
  ok('the pricing page is in French', /Un tarif simple, par élève et par trimestre/.test(body));
  ok('pricing questions are in French', /Avant de vous engager/.test(body));
  await page.screenshot({ path: `${SHOT}/fr-pricing.png`, fullPage: false });
  await page.close();
}

/* ------------------------------------------------------- the switcher works */
{
  const page = await open('/pricing');
  const before = page.url();
  await page.locator('a[hreflang="fr"]').first().click();
  await page.waitForTimeout(1200);
  ok('the switcher keeps you on the same page', page.url().endsWith('/fr/pricing'), `${before} -> ${page.url()}`);
  const stored = await page.evaluate(() => localStorage.getItem('gs.lang'));
  ok('the switcher remembers the choice', stored === 'fr', stored ?? 'none');

  /* Having chosen French, a bare address should now land on French. */
  await page.goto(`${BASE}/about`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  ok('a saved choice redirects a bare address', page.url().endsWith('/fr/about'), page.url());
  const body = await page.locator('body').innerText();
  ok('the about page is in French', /Pourquoi GetSchool existe/.test(body));
  ok('about does not name a city or country', !/\bLagos\b|\bNig[ée]ria/.test(body), (body.match(/\bLagos\b|\bNig[ée]ria\w*/g) ?? []).join(', '));

  /* And back again. */
  await page.locator('a[hreflang="en"]').first().click();
  await page.waitForTimeout(1200);
  ok('switching back returns to English', page.url().endsWith('/about') && !page.url().includes('/fr/'), page.url());
  await page.close();
}

/* --------------------------------------------------- every page in French */
const PAGES = ['/fr', '/fr/features', '/fr/features/report-cards', '/fr/pricing', '/fr/about', '/fr/partners', '/fr/blog', '/fr/demo', '/fr/create', '/fr/login', '/fr/check', '/fr/verify'];
for (const path of PAGES) {
  const page = await open(path);
  const lang = await page.locator('html').getAttribute('lang');
  const body = await page.locator('body').innerText();
  const accented = /[éèêàçôûîÉÈÀ]/.test(body);
  ok(`${path} renders in French`, lang === 'fr' && accented && body.length > 100, `${body.length} chars`);
  await page.close();
}

/* ------------------------------------------------- phone width, both editions */
for (const [path, label] of [['/', 'en'], ['/fr', 'fr']]) {
  const page = await open(path, { width: 360, height: 780 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(`${label} front page does not overflow at 360px`, overflow <= 1, `${overflow}px`);
  await page.screenshot({ path: `${SHOT}/${label}-360.png`, fullPage: false });
  await page.close();
}

/* The switcher must be reachable on a phone, where it lives in the menu. */
{
  const page = await open('/', { width: 360, height: 780 });
  await page.getByRole('button', { name: /open the menu/i }).click();
  await page.waitForTimeout(700);
  /* Scoped to the sheet: the header's own switch is hidden below `sm`, and
     an unscoped selector finds that hidden one first. */
  const visible = await page.locator('[role=dialog] a[hreflang="fr"]').first().isVisible().catch(() => false);
  ok('the switcher is reachable on a phone', visible);
  await page.screenshot({ path: `${SHOT}/en-360-menu.png` });
  await page.close();
}

console.log(`\nerrors: ${errors.length === 0 ? 'none' : ''}`);
errors.slice(0, 10).forEach((e) => console.log('  ', e));
console.log(fails === 0 ? '\nall checks passed' : `\n${fails} failed`);
await browser.close();
process.exit(fails === 0 ? 0 : 1);
