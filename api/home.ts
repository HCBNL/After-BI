/**
 * GET /api/home — the front page's own content, without the database client.
 *
 * WHY THIS EXISTS
 *
 * The banner is the first thing anybody sees and the app cannot draw it until
 * it knows what the owner has published in `site/home`. Reading that in the
 * browser means downloading and starting the Firestore client first, which is
 * a couple of hundred kilobytes before a single pixel of the banner can be
 * decided. On a school's mobile connection that is seconds of an empty stage.
 *
 * This is the same document, fetched once on the server and handed over as
 * plain JSON. One short request, no client library, and Vercel's edge answers
 * almost all of them from its cache without waking this function at all.
 *
 * WHAT IT DOES NOT DO
 *
 * It does not replace `getSiteHome`. The owner's console still reads and
 * writes through Firestore, because it needs what is there this second rather
 * than what the edge cached a minute ago. This is a read-only, public,
 * cacheable copy for the one page where arriving quickly matters.
 *
 * NEEDS, IN VERCEL: FIREBASE_SERVICE_ACCOUNT, as the other functions do.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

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

/*
 * A minute at the edge, and a day of serving the old copy while the new one is
 * fetched behind it.
 *
 * The owner changes a banner a few times a year, and a visitor seeing last
 * minute's picture costs nothing. `stale-while-revalidate` is the part that
 * matters: nobody ever waits for this function, because the edge answers from
 * what it has and refreshes afterwards.
 */
const CACHE = 'public, s-maxage=60, stale-while-revalidate=86400';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    res.end();
    return;
  }

  try {
    const snap = await getFirestore(firebaseApp()).doc('site/home').get();
    const body = JSON.stringify(snap.exists ? snap.data() : {});

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', CACHE);
    res.end(body);
  } catch {
    /*
     * A failure, reported as one, so the browser falls back to reading the
     * document through Firestore (see `getSiteHomeFast`). Answering `{}` here
     * used to look like "nothing published" and the page stopped there, so a
     * deployment missing FIREBASE_SERVICE_ACCOUNT never showed the owner's
     * banner. Not cached for long: whatever broke should be retried soon.
     */
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=10');
    res.end('{}');
  }
}
