/**
 * GET /api/share?slug=… — what a link card is built from.
 *
 * WHY THIS EXISTS
 *
 * The site is a single-page app: its title and link-preview tags are written
 * by JavaScript once the page runs. WhatsApp, Facebook, LinkedIn, X and the
 * rest do not run JavaScript. They read the HTML they are sent and nothing
 * else, so every shared article showed the site's own card instead of its own.
 *
 * WHAT IT DOES
 *
 * `vercel.json` sends only those link-preview crawlers here, recognised by
 * their user agent, for `/blog/:slug`. They get a small page whose tags carry
 * the article's own title, summary and cover, cropped to the 1200 × 630 a card
 * wants. People are never sent here: they get the app exactly as before.
 * Search engines are not sent here either; they run the page and read the
 * tags it writes, so what they index is what a reader sees.
 *
 * NEEDS, IN VERCEL: FIREBASE_SERVICE_ACCOUNT, as the other functions do.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const SITE = 'https://getschool.app';
const FALLBACK_IMAGE = `${SITE}/og.png`;
const FALLBACK_DESCRIPTION =
  'The operating system for modern schools. One platform for academics, administration, communication and growth.';

interface SharePost {
  title: string;
  excerpt: string;
  body: string;
  cover: string;
  publishedAt: string;
}

let app: App | null = null;

function firebaseApp(): App {
  if (app) return app;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set on this deployment.');

  const json = raw.trim().startsWith('{') ? raw.trim() : Buffer.from(raw.trim(), 'base64').toString('utf8');
  const parsed = JSON.parse(json) as { project_id: string; client_email: string; private_key: string };

  app =
    getApps()[0] ??
    initializeApp({
      credential: cert({
        projectId: parsed.project_id,
        clientEmail: parsed.client_email,
        // Vercel's UI turns a pasted newline into a literal \n.
        privateKey: parsed.private_key.replace(/\\n/g, '\n'),
      }),
    });
  return app;
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** A Cloudinary picture cropped to a card's 1200 × 630, as a JPEG every crawler reads. */
function cardImage(url: string): { src: string; sized: boolean } {
  if (!url) return { src: FALLBACK_IMAGE, sized: true };
  if (url.includes('res.cloudinary.com') && url.includes('/image/upload/')) {
    return { src: url.replace('/image/upload/', '/image/upload/c_fill,g_auto,w_1200,h_630,q_auto:good,f_jpg/'), sized: true };
  }
  return { src: url, sized: false };
}

/** The article's summary, or the start of its text with the markdown taken out. */
function summary(post: Pick<SharePost, 'excerpt' | 'body'>): string {
  const text = (post.excerpt || post.body || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return FALLBACK_DESCRIPTION;
  return text.length > 200 ? `${text.slice(0, 197).replace(/\s+\S*$/, '')}…` : text;
}

function renderShareHtml(post: SharePost | null, slug: string): string {
  const url = `${SITE}/blog/${encodeURIComponent(slug)}`;
  const title = post ? post.title : 'The GetSchool blog';
  const description = post ? summary(post) : FALLBACK_DESCRIPTION;
  const image = cardImage(post?.cover ?? '');
  const e = escapeHtml;

  const tags = [
    `<title>${e(title)} · GetSchool</title>`,
    `<meta name="description" content="${e(description)}" />`,
    `<link rel="canonical" href="${e(url)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="GetSchool" />`,
    `<meta property="og:title" content="${e(title)}" />`,
    `<meta property="og:description" content="${e(description)}" />`,
    `<meta property="og:url" content="${e(url)}" />`,
    `<meta property="og:image" content="${e(image.src)}" />`,
    ...(image.sized
      ? ['<meta property="og:image:width" content="1200" />', '<meta property="og:image:height" content="630" />']
      : []),
    `<meta property="og:image:alt" content="${e(title)}" />`,
    ...(post?.publishedAt ? [`<meta property="article:published_time" content="${e(post.publishedAt)}" />`] : []),
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${e(title)}" />`,
    `<meta name="twitter:description" content="${e(description)}" />`,
    `<meta name="twitter:image" content="${e(image.src)}" />`,
  ];

  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    ...tags,
    '</head>',
    '<body>',
    `<h1>${e(title)}</h1>`,
    `<p>${e(description)}</p>`,
    `<p><a href="${e(url)}">Read it on GetSchool</a></p>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const slug = (new URL(req.url ?? '/', SITE).searchParams.get('slug') ?? '').trim().slice(0, 200);

  let post: SharePost | null = null;
  let missing = false;

  if (slug) {
    try {
      const snap = await getFirestore(firebaseApp()).collection('posts').doc(slug).get();
      const data = snap.exists ? snap.data() : undefined;
      if (data && data.status === 'published') {
        post = {
          title: String(data.title ?? '').trim() || 'Untitled',
          excerpt: String(data.excerpt ?? ''),
          body: String(data.body ?? ''),
          cover: String(data.cover ?? ''),
          publishedAt: typeof data.publishedAt === 'string' ? data.publishedAt : '',
        };
      } else {
        missing = true;
      }
    } catch {
      /* The database could not be reached: the blog's own card is still a card. */
    }
  }

  res.statusCode = missing ? 404 : 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', post ? 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400' : 'no-store');
  res.end(renderShareHtml(post, slug));
}
