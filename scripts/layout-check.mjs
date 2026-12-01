/**
 * Does any page scroll sideways?
 *
 * A page wider than the phone is what "the UI is breaking" actually looks
 * like: the layout is centred inside a box wider than the screen, so cards
 * hang off the right edge and the browser lets you pan — which reads as the
 * page having zoomed itself. It is caused by one element with a minimum width
 * bigger than the viewport, and it is invisible on a laptop, which is why it
 * ships.
 *
 * This loads the built site at five portrait widths and three landscape
 * sizes and fails if the document is wider than the window, naming the
 * elements that stick out.
 *
 * Only the pages reachable without signing in — everything behind /portal
 * needs a real Firebase project. The fixes that matter are global CSS, so a
 * regression here is a regression everywhere.
 *
 *   npm run build && npm run check:layout
 */
import { chromium } from 'playwright';
import { readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOT = new URL('../dist', import.meta.url).pathname;
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml',
                '.png':'image/png', '.webmanifest':'application/manifest+json', '.json':'application/json' };

const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file = join(ROOT, url);
  if (!existsSync(file) || !extname(file)) file = join(ROOT, 'index.html');
  res.setHeader('Content-Type', TYPES[extname(file)] ?? 'text/plain');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(4173, r));

/*
 * Find a Chromium, without pinning a path.
 *
 * Playwright resolves the browser by a build number baked into the library
 * version, so a browser installed by a slightly different version is present
 * on disk and still reported as missing. Rather than telling somebody to
 * re-download 150 MB, look in the directory it was told to use and take what
 * is there. Falls back to Playwright's own resolution when nothing is found.
 */
function findChromium() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (!root) return undefined;
  try {
    for (const entry of readdirSync(root)) {
      if (!entry.startsWith('chromium')) continue;
      /* The folder inside is `chrome-linux` on some builds and `chrome-linux64`
         on others, so take whichever one is actually there rather than guessing
         and failing with a path that reads like a missing download. */
      for (const dir of ['chrome-linux', 'chrome-linux64']) {
        const candidate = join(root, entry, dir, 'chrome');
        if (existsSync(candidate)) return candidate;
      }
    }
  } catch {
    /* fall through to Playwright's own lookup */
  }
  return undefined;
}

const executablePath = findChromium();
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  args: ['--no-sandbox'],
});
/*
 * Five portrait widths and three landscape sizes.
 *
 * The widths alone were the whole check, and they test one axis: a page that
 * is too wide for the screen. The sizes below test the other one, which the
 * app had never been laid out for at all — a phone turned on its side, where
 * the viewport is short rather than narrow and a different set of rules
 * applies (see `.px-safe-x` in index.css). They are the three real shapes:
 * the smallest phone anybody turns sideways, a current one, and the widest
 * before the laptop rail takes over.
 *
 * Height matters here, so each entry carries its own; the portrait widths
 * keep the 800px they always had.
 */
const sizes = [
  ...[320, 360, 390, 768, 1280].map((width) => ({ width, height: 800, label: `${width}px` })),
  { width: 667, height: 375, label: '667x375 landscape' },
  { width: 844, height: 390, label: '844x390 landscape' },
  { width: 926, height: 428, label: '926x428 landscape' },
];
const routes = [
  '/',
  '/login',
  '/check',
  '/forgot-password',
  '/blog',
  /* The five feature pages and their index. They draw the same header and
     footer as the front door but a different body, and the widest thing on
     them is a two column card grid, which is exactly the shape that overflows
     on a phone when a min-width slips in. */
  '/features',
  '/features/report-cards',
  '/features/lesson-notes',
  '/features/attendance',
  '/features/question-papers',
  '/features/parent-portal',
];
let bad = 0;

for (const { width, height, label } of sizes) {
  const page = await browser.newPage({ viewport: { width, height } });
  for (const route of routes) {
    await page.goto(`http://localhost:4173${route}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(250);

    const report = await page.evaluate(() => {
      const doc = document.documentElement;
      const over = doc.scrollWidth - doc.clientWidth;
      const guilty = [];
      if (over > 1) {
        for (const el of document.querySelectorAll('body *')) {
          const r = el.getBoundingClientRect();
          if (r.width === 0) continue;
          if (r.right > doc.clientWidth + 1 || r.left < -1) {
            guilty.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} → ${Math.round(r.left)}..${Math.round(r.right)}`);
          }
        }
      }
      return { over, guilty: guilty.slice(0, 4) };
    });

    if (report.over > 1) {
      bad += 1;
      console.log(`  FAIL  ${label} ${route} — ${report.over}px too wide`);
      report.guilty.forEach((g) => console.log(`          ${g}`));
    } else {
      console.log(`  ok    ${label} ${route}`);
    }
  }
  await page.close();
}

await browser.close();
server.close();
console.log(bad ? `\n  ${bad} page/size combinations overflow` : '\n  no page overflows at any size, portrait or landscape');
process.exit(bad ? 1 : 0);
