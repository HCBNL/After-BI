/**
 * GET /api/health: is the server able to run?
 *
 * Open www.founderbell.com/api/health in a browser. It loads each server
 * function the way Vercel does and reports, in plain words, which one fails
 * and why, and whether each setting is present. It never shows a setting's
 * value, only whether it is there.
 *
 * It imports nothing at the top, so it still answers when every other
 * function fails to start.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';

const SETTINGS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_PROJECT_ID',
  'FIREBASE_SERVICE_ACCOUNT',
  'OWNER_EMAIL',
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
  'CRON_SECRET',
];

/* Written out in full so Vercel packs each file with this one. */
const FUNCTIONS: Record<string, () => Promise<unknown>> = {
  session: () => import('./session.js'),
  users: () => import('./users.js'),
  password: () => import('./password.js'),
  files: () => import('./files.js'),
  oa: () => import('./oa.js'),
  cron: () => import('./cron.js'),
};

function reason(e: unknown): string {
  const err = e as { code?: string; message?: string };
  return `${err?.code ? err.code + ': ' : ''}${err?.message ?? String(e)}`.slice(0, 400);
}

export default async function health(_req: IncomingMessage, res: ServerResponse) {
  const settings: Record<string, boolean> = {};
  for (const key of SETTINGS) settings[key] = Boolean(process.env[key]?.trim());

  let serviceAccount = 'missing';
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) {
    try {
      const key = JSON.parse(raw) as { project_id?: string; private_key?: string; client_email?: string };
      if (!key.private_key || !key.client_email) serviceAccount = 'incomplete: private_key or client_email is missing';
      else serviceAccount = `ok (project ${key.project_id ?? 'unknown'})`;
    } catch {
      serviceAccount = 'not valid JSON: paste the whole key file, from { to }';
    }
  }

  let firebaseAdmin = 'ok';
  try {
    await import('firebase-admin/app');
    await import('firebase-admin/auth');
    await import('firebase-admin/firestore');
  } catch (e) {
    firebaseAdmin = `failed to load: ${reason(e)}`;
  }

  const functions: Record<string, string> = {};
  for (const [name, load] of Object.entries(FUNCTIONS)) {
    try {
      await load();
      functions[name] = 'ok';
    } catch (e) {
      functions[name] = `failed to load: ${reason(e)}`;
    }
  }

  const healthy =
    firebaseAdmin === 'ok' && serviceAccount.startsWith('ok') && Object.values(functions).every((v) => v === 'ok');

  res.statusCode = healthy ? 200 : 500;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify({ healthy, node: process.version, serviceAccount, firebaseAdmin, functions, settings }, null, 2));
}
