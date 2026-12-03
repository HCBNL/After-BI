/**
 * Firebase Admin, for the server functions only.
 *
 * The service account is one Vercel environment variable,
 * FIREBASE_SERVICE_ACCOUNT, holding the JSON key Firebase gives you. It is
 * never sent to a browser: Vite only exposes variables starting VITE_.
 */
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

let app: App | undefined;

function boot(): App {
  if (app) return app;
  const existing = getApps()[0];
  if (existing) return (app = existing);
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set on the server.');
  let key: { project_id?: string; client_email?: string; private_key?: string };
  try {
    key = JSON.parse(raw);
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON. Paste the whole key file.');
  }
  app = initializeApp({ credential: cert(key as never), projectId: key.project_id });
  return app;
}

export function adminAuth() {
  return getAuth(boot());
}

let configured = false;
export function adminDb() {
  const db = getFirestore(boot());
  if (!configured) {
    db.settings({ ignoreUndefinedProperties: true });
    configured = true;
  }
  return db;
}

export function projectId(): string {
  const id = boot().options.projectId ?? process.env.VITE_FIREBASE_PROJECT_ID;
  if (!id) throw new Error('The Firebase project id is unknown.');
  return id;
}
