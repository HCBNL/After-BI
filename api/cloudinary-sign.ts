/**
 * POST /api/cloudinary-sign — a signature for one video upload.
 *
 * WHY THIS EXISTS
 *
 * The browser uploads through an unsigned preset, and the preset this project
 * ships accepts images only, so a video sent through it is refused. A signed
 * upload is checked against the account's own API secret instead of the
 * preset's rules, which lets the owner upload the walkthrough and the banner's
 * videos without the preset being opened up for everybody who reads the bundle.
 *
 * WHO GETS ONE
 *
 * A signed-in user (the Firebase ID token is verified, as for image deletion),
 * for the product's own video folder and nothing else. The secret never leaves
 * the server: the browser gets a signature that is good for that one folder,
 * and Cloudinary refuses it once the timestamp is an hour old.
 *
 * NEEDS, IN VERCEL
 *
 *   CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
 *   FIREBASE_SERVICE_ACCOUNT
 *
 * The same four that `api/cloudinary-delete.ts` uses.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHash } from 'node:crypto';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

/** Only ever this folder. */
const FOLDER = 'getschool/video';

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

function reply(res: ServerResponse, body: unknown, status: number): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') return reply(res, { error: 'Use POST.' }, 405);

  /* The same account the browser already names in VITE_CLOUDINARY_CLOUD_NAME. */
  const cloud = process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME;
  const key = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;

  if (!cloud || !key || !secret) {
    return reply(
      res,
      {
        error:
          'Signed uploads are not set up. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in Vercel and redeploy.',
      },
      503,
    );
  }

  const header = req.headers.authorization ?? '';
  const idToken = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!idToken) return reply(res, { error: 'Sign in again and retry.' }, 401);

  try {
    await getAuth(firebaseApp()).verifyIdToken(idToken);
  } catch {
    return reply(res, { error: 'That sign-in has expired. Sign in again and retry.' }, 401);
  }

  /*
   * Cloudinary's signature: the parameters being sent, sorted by name, joined
   * as a query string, with the API secret appended, then SHA-1.
   */
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHash('sha1').update(`folder=${FOLDER}&timestamp=${timestamp}${secret}`).digest('hex');

  return reply(res, { cloudName: cloud, apiKey: key, timestamp, signature, folder: FOLDER }, 200);
}
