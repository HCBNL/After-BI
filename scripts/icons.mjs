#!/usr/bin/env node
/**
 * Draws every icon GetSchool ships, from one description of the mark.
 *
 * A web app needs the same logo in about eight shapes, and they diverge the
 * moment a human maintains them by hand — the favicon updates, the launcher
 * icon does not, and six months later the phone shows last year's brand. So the
 * geometry is written down once, here, and everything else is generated:
 *
 *   icon.svg                 the mark on its rounded tile — favicon, and the
 *                            source every PNG below is rasterised from
 *   icon-maskable.svg        Android crops a launcher icon to whatever shape
 *                            the device prefers and only guarantees the middle
 *                            80%, so this one bleeds red to the edge and pulls
 *                            the squares into that safe circle
 *   icon-192/512.png         what a manifest must list to be installable
 *   icon-maskable-*.png      the same, declared `purpose: maskable`
 *   apple-touch-icon.png     iOS applies its own rounding and refuses
 *                            transparency, so this one is full-bleed too
 *   og.png                   the 1200×630 card WhatsApp and X unfurl
 *
 * Run it when the mark changes, not on every build: the outputs are committed,
 * because Vercel's build image has no browser and a deploy must never depend on
 * one being there.
 *
 *   npm run icons
 *
 * The React copy of this mark lives in `src/components/brand/Mark.tsx`. It is
 * the one duplicate, and it is deliberate — a component that fetched its own
 * logo over the network would flash blank on every cold load.
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'public');
mkdirSync(out, { recursive: true });

/* ------------------------------------------------------------------- brand */

/* The three colours the mark is made of. Nothing else in this file picks one. */
const NAVY = '#0a0f1e';
const RED = '#e8192b';

/**
 * The mark: the G with the red square in its mouth.
 *
 * THIS FILE WAS STILL DRAWING THE OLD LOGO.
 *
 * The product moved to the G — `src/components/brand/Mark.tsx` — and every
 * screen followed it, but this generator kept emitting the four white squares
 * on a red gradient that the brand left behind. Which made it the one place
 * the old logo could still come from, and the reason it kept reappearing in
 * the places nobody edits by hand: the icon Chrome offers when it installs the
 * app, the tile on a phone's home screen, and the picture Google shows beside
 * the site. Those are not cached copies of an old design. They were being
 * regenerated from it.
 *
 * The path below is the same one `Mark.tsx` draws, so there is now exactly one
 * definition of the logo in the repository and this script is a rasteriser
 * rather than a second opinion.
 *
 * `inset` is how much room to leave around the mark, in a 64-unit box. Larger
 * inset means a smaller G, which is what the maskable and Apple variants want:
 * their corners are about to be cut off by the operating system and anything
 * near an edge is not coming back.
 */
function markSvg({ radius, inset }) {
  /* 12 is the inset the tile is drawn at in the product; anything else scales
     the mark in proportion so the safe area is respected. */
  const scale = 1.22 * ((64 - inset * 2) / (64 - 24));

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="GetSchool">
  <rect width="64" height="64"${radius ? ` rx="${radius}"` : ''} fill="${NAVY}"/>
  <g transform="translate(32 32) scale(${scale.toFixed(3)}) translate(-31.4 -31.6)">
    <path d="M45.3 20.7 A17.2 17.2 0 1 0 40.1 45.1 L40.1 48.4 L48.6 48.4 L48.6 37.3 L39.4 37.3 A10.1 10.1 0 1 1 39.1 25.2 Z" fill="#ffffff"/>
    <rect x="40.1" y="27.1" width="8.5" height="8.1" rx="1.1" fill="${RED}"/>
  </g>
</svg>
`;
}

//  The rounded tile, as drawn in a browser tab and on the marketing page.
const ICON = markSvg({ radius: 14, inset: 12 });
//  Full bleed, the G inside the 80% safe circle Android promises to keep.
const MASKABLE = markSvg({ radius: 0, inset: 17 });
//  Full bleed, the G a little larger: iOS only rounds the corners.
const APPLE = markSvg({ radius: 0, inset: 13 });

writeFileSync(resolve(out, 'icon.svg'), ICON);
writeFileSync(resolve(out, 'icon-maskable.svg'), MASKABLE);

/* --------------------------------------------------------------- the card */

/**
 * What a link to getschool.app looks like when it is pasted into WhatsApp.
 *
 * Which is how school software is actually shared in Nigeria — one head
 * teacher forwards it to another — so this image does more selling than the
 * home page does. It says the name, what it is, and nothing else.
 */
const OG_HTML = `<!doctype html>
<html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;800&display=swap" rel="stylesheet">
<style>
  * { margin: 0; box-sizing: border-box; }
  body {
    width: 1200px; height: 630px; display: flex; flex-direction: column;
    justify-content: center; padding: 0 96px; gap: 34px;
    font-family: Sora, system-ui, sans-serif; background: #0a100e; color: #fff;
    background-image: radial-gradient(circle at 82% 16%, rgba(216,30,43,0.34) 0%, transparent 56%),
                      radial-gradient(circle at 1px 1px, rgba(255,255,255,0.07) 1px, transparent 0);
    background-size: auto, 26px 26px;
  }
  .row { display: flex; align-items: center; gap: 20px; }
  .name { font-size: 44px; font-weight: 800; letter-spacing: -0.035em; }
  .name span { color: #e8192b; }
  h1 { font-size: 74px; font-weight: 800; letter-spacing: -0.04em; line-height: 1.04; max-width: 15ch; }
  h1 em { font-style: normal; color: #FA6570; }
  p { font-size: 26px; color: #a9b5b0; max-width: 34ch; line-height: 1.45; }
  .foot { font-size: 22px; font-weight: 600; color: #6f7d77; letter-spacing: 0.02em; }
</style></head>
<body>
  <div class="row">
    ${ICON.replace('width="64" height="64"', 'width="60" height="60" style="border-radius:14px"')}
    <div class="name">GetSchool<span>.</span></div>
  </div>
  <h1>The operating system for <em>modern schools.</em></h1>
  <p>One platform for academics, administration, communication and growth.</p>
  <div class="foot">getschool.app</div>
</body></html>`;

/* ---------------------------------------------------------------- render */

// Same escape hatch as scripts/verify.mjs: use a browser that is already on the
// machine when there is one, rather than downloading 150 MB to draw a square.
const executablePath = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const browser = await chromium.launch(existsSync(executablePath) ? { executablePath } : {});

async function rasterise(svg, size, file) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  // A data URL keeps this off the filesystem and off the network — nothing to
  // clean up and nothing to 404 halfway through a release.
  await page.setContent(
    `<html><body style="margin:0">${svg.replace('width="64" height="64"', `width="${size}" height="${size}"`)}</body></html>`,
  );
  await page.screenshot({ path: resolve(out, file), omitBackground: true });
  await page.close();
  console.log(`  ${file}  ${size}×${size}`);
}

await rasterise(ICON, 192, 'icon-192.png');
await rasterise(ICON, 512, 'icon-512.png');
await rasterise(MASKABLE, 192, 'icon-maskable-192.png');
await rasterise(MASKABLE, 512, 'icon-maskable-512.png');
await rasterise(APPLE, 180, 'apple-touch-icon.png');
// Windows tiles and a handful of older readers still ask for a .ico path; a
// PNG served at that name satisfies every browser that matters in 2026.
await rasterise(ICON, 48, 'favicon.png');

const card = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await card.setContent(OG_HTML);
await card.waitForLoadState('networkidle').catch(() => {});
// Sora arrives over the network. Without this the card renders in the fallback
// grotesque and the one image most people see of the brand is in the wrong
// typeface — which is worse than any of the things this file guards against.
await card.evaluate(() => document.fonts.ready).catch(() => {});
await card.screenshot({ path: resolve(out, 'og.png') });
console.log('  og.png  1200×630');

await browser.close();
console.log('\n  Icons written to public/. Commit them — Vercel has no browser to redraw them with.');
