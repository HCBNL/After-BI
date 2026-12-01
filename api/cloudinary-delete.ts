/**
 * Delete an image from Cloudinary.
 *
 * WHY THIS CANNOT BE DONE IN THE BROWSER
 *
 * Uploads are unsigned, which is safe: an upload preset is a public name, not a
 * key, and the preset itself caps what may be sent. Deleting is different.
 * Cloudinary's destroy endpoint requires a signature made with the account's
 * API secret, and a secret in a `VITE_` variable is a secret in the bundle —
 * the one rule this codebase does not bend. Anybody who read it could empty the
 * account.
 *
 * So the signature is made here, on the server, and the browser only ever asks
 * for a named image to go.
 *
 * WHY IT MATTERS
 *
 * Without it, every replaced photograph stayed on Cloudinary forever. A school
 * of forty teachers who change their picture twice a year quietly accumulates
 * files nobody can see and nobody can find, against a free tier that has a
 * storage cap. The picture is gone from the app; it should be gone from the
 * account.
 *
 * WHO MAY CALL IT
 *
 * A signed-in user, and only for an image in this product's own folders. The
 * check is deliberately not "is this your photograph": an administrator
 * replaces a school crest and a teacher's photograph alike, and the blast
 * radius is already limited to `getschool/...`, which is the only place this
 * app ever uploads to.
 *
 * Environment variables (none prefixed `VITE_`):
 *
 *   CLOUDINARY_CLOUD_NAME     required
 *   CLOUDINARY_API_KEY        required
 *   CLOUDINARY_API_SECRET     required
 *   FIREBASE_SERVICE_ACCOUNT  required, to verify the caller
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHash } from 'node:crypto';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export const maxDuration = 15;

/** Only ever our own folders. A public id outside them is refused. */
const ALLOWED_PREFIX = 'getschool/';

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

function json(res: ServerResponse, body: unknown, status: number): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/** Vercel pre-parses JSON onto `req.body`, leaving the stream empty. */
async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const pre = (req as IncomingMessage & { body?: unknown }).body;
  if (pre && typeof pre === 'object') return pre;
  if (typeof pre === 'string' && pre) return JSON.parse(pre);

  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

/**
 * The public id, recovered from a delivery URL.
 *
 * Storing the id alongside the URL would be cleaner and would mean a migration
 * of every settings document and every user profile already written. The URL
 * carries it: everything after `/upload/`, minus any transformation segment,
 * minus the version, minus the extension.
 *
 *   https://res.cloudinary.com/x/image/upload/v1712/getschool/photo/ab12.jpg
 *                                             ^^^^^ ^^^^^^^^^^^^^^^^^^^^^
 *                                             drop  keep, without .jpg
 */
function publicIdFromUrl(url: string): string | null {
  const marker = '/upload/';
  const at = url.indexOf(marker);
  if (at === -1) return null;

  const after = url.slice(at + marker.length);
  const parts = after.split('/').filter(Boolean);

  // A transformation segment holds comma-separated `k_v` pairs; the version is
  // `v` followed by digits. Neither is part of the id.
  while (parts.length && (/^v\d+$/.test(parts[0]) || /^[a-z]+_[^/]*$/i.test(parts[0]))) parts.shift();
  if (!parts.length) return null;

  const path = parts.join('/');
  const dot = path.lastIndexOf('.');
  const id = dot > 0 ? path.slice(0, dot) : path;
  return id || null;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') return json(res, { error: 'Use POST.' }, 405);

  /* The same account the browser already names in VITE_CLOUDINARY_CLOUD_NAME. */
  const cloud = process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME;
  const key = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;

  if (!cloud || !key || !secret) {
    return json(
      res,
      {
        error:
          'Image deletion is not set up. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in Vercel and redeploy.',
      },
      503,
    );
  }

  const header = req.headers.authorization ?? '';
  const idToken = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!idToken) return json(res, { error: 'Sign in again and retry.' }, 401);

  try {
    await getAuth(firebaseApp()).verifyIdToken(idToken);
  } catch {
    return json(res, { error: 'That sign-in has expired. Sign in again and retry.' }, 401);
  }

  let body: { url?: string; publicId?: string };
  try {
    body = (await readJsonBody(req)) as typeof body;
  } catch {
    return json(res, { error: 'Could not read that request.' }, 400);
  }

  const publicId = body.publicId?.trim() || (body.url ? publicIdFromUrl(body.url) : null);
  if (!publicId) return json(res, { error: 'No image was named.' }, 400);

  if (!publicId.startsWith(ALLOWED_PREFIX)) {
    return json(res, { error: 'That image does not belong to this app.' }, 403);
  }

  /*
   * Cloudinary's signature: the parameters that are being sent, sorted by name,
   * joined as a query string, with the API secret appended, then SHA-1.
   */
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHash('sha1')
    .update(`public_id=${publicId}&timestamp=${timestamp}${secret}`)
    .digest('hex');

  const form = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: key,
    signature,
  });

  let upstream: Response;
  try {
    upstream = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/destroy`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
  } catch {
    return json(res, { error: 'Could not reach Cloudinary.' }, 502);
  }

  const result = (await upstream.json().catch(() => ({}))) as { result?: string; error?: { message?: string } };

  /*
   * "not found" counts as done.
   *
   * The file may have been removed already, by a previous attempt or by hand in
   * the Cloudinary console. Reporting that as a failure would leave the app
   * refusing to let go of a URL that points at nothing.
   */
  if (result.result === 'ok' || result.result === 'not found') {
    return json(res, { deleted: publicId, result: result.result }, 200);
  }

  return json(res, { error: result.error?.message ?? 'Cloudinary refused to delete that image.' }, 502);
}
