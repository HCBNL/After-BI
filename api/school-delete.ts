/**
 * Take a school off the platform. Everything, in one push.
 *
 * WHY THIS IS NOT A BUTTON IN THE BROWSER
 *
 * Three reasons, and each on its own would be enough.
 *
 *   1. `firestore.rules` says `allow delete: if false` on the tenant record and
 *      on most of what hangs off it, and that line should stay. A client that
 *      could delete a school is a client that could delete a school by
 *      accident, or by a stolen tab left open in a staffroom.
 *   2. There is no recursive delete in the web SDK. Removing a school means
 *      enumerating every collection under it, which the browser can only do by
 *      knowing their names — so the day somebody adds a collection and forgets
 *      to add it to that list, deleting a school silently leaves a thousand
 *      children's marks behind.
 *   3. Sign-in accounts are not Firestore at all. Deleting `users/{uid}`
 *      leaves the Firebase Authentication account standing, still able to sign
 *      in, still holding the email address so the family cannot be re-admitted
 *      under it later. Only the Admin SDK can remove those.
 *
 * WHAT IT REMOVES
 *
 *   schools/{id}/**            every collection under the school, found by
 *                              asking Firestore what they are rather than from
 *                              a list in this file
 *   users where schoolId=id    the profile documents
 *   Firebase Auth accounts     for exactly those uids
 *   schools/{id}               the tenant record, last, so a run that stops
 *                              half way can be picked up again
 *
 * The order is deliberate. The tenant record is the only thing that says this
 * school exists, so it goes at the very end: interrupt this at any point and
 * the school is still in the owner's list, still openable, still deletable.
 *
 * IT IS EXPECTED TO TAKE MORE THAN ONE CALL
 *
 * A serverless function has a hard ceiling and a secondary school with nine
 * years of marks has more documents than fit inside it. So the work is done
 * against a budget: when the budget runs out it stops on a document boundary
 * and answers `done: false`, and the browser calls again. Nothing is left in a
 * half-state by that, because a delete that has happened has happened.
 *
 * WHO MAY CALL IT
 *
 * The platform owner, and nobody else. The role is read from Firestore rather
 * than from a custom claim, because that is where every other check in this
 * codebase reads it from and two sources of truth for "who is the owner" is
 * one too many. The school id must also be typed back by the caller, which is
 * not security — it is the pause before an irreversible thing.
 *
 * Environment variables (none prefixed `VITE_`):
 *
 *   FIREBASE_SERVICE_ACCOUNT  required
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  getFirestore,
  type CollectionReference,
  type DocumentReference,
  type Firestore,
} from 'firebase-admin/firestore';

export const maxDuration = 60;

/** Stop this far in and hand back, leaving room to answer before the ceiling. */
const BUDGET_MS = 42_000;

/** Firestore commits at most 500 writes per batch. */
const PAGE = 300;

/** `deleteUsers` takes at most 1000 uids per call; 200 keeps each call quick. */
const AUTH_CHUNK = 200;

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

/* ------------------------------------------------------------ the sweeping */

interface Run {
  db: Firestore;
  deleted: number;
  until: number;
}

const spent = (run: Run) => Date.now() >= run.until;

/**
 * Empty a collection, then anything hiding underneath it.
 *
 * The paged query is the fast path and does all the real work. The
 * `listDocuments()` sweep afterwards is for one specific case that a query can
 * never see: a document that was never written but has a subcollection under
 * it. Firestore calls those missing documents, they do not come back from a
 * `get()`, and without this pass their children would survive the school they
 * belonged to.
 */
async function purgeCollection(run: Run, ref: CollectionReference): Promise<void> {
  while (!spent(run)) {
    const snap = await ref.limit(PAGE).get();
    if (snap.empty) break;

    const batch = run.db.batch();
    for (const document of snap.docs) batch.delete(document.ref);
    await batch.commit();
    run.deleted += snap.size;

    if (snap.size < PAGE) break;
  }

  if (spent(run)) return;

  for (const document of await ref.listDocuments()) {
    if (spent(run)) return;
    await purgeDocument(run, document);
  }
}

async function purgeDocument(run: Run, ref: DocumentReference): Promise<void> {
  for (const child of await ref.listCollections()) {
    if (spent(run)) return;
    await purgeCollection(run, child);
  }
  if (spent(run)) return;
  await ref.delete();
  run.deleted += 1;
}

/**
 * The people, in both places they exist.
 *
 * The profile document and the sign-in account are removed together and in
 * that order, because a profile with no account behind it is invisible while
 * an account with no profile can still sign in and lands on a screen that
 * cannot say who they are.
 *
 * `deleteUsers` never throws for a uid that is already gone, which matters on
 * a second pass: the previous call may have removed the account and run out of
 * budget before removing the document.
 */
async function purgePeople(run: Run, schoolId: string): Promise<number> {
  const auth = getAuth(firebaseApp());
  let removed = 0;

  while (!spent(run)) {
    const snap = await run.db.collection('users').where('schoolId', '==', schoolId).limit(PAGE).get();
    if (snap.empty) break;

    const uids = snap.docs.map((d) => d.id);
    for (let at = 0; at < uids.length; at += AUTH_CHUNK) {
      await auth.deleteUsers(uids.slice(at, at + AUTH_CHUNK)).catch(() => {
        /* an account already gone, or never created. The document still goes. */
      });
    }

    const batch = run.db.batch();
    for (const document of snap.docs) batch.delete(document.ref);
    await batch.commit();

    removed += snap.size;
    run.deleted += snap.size;

    if (snap.size < PAGE) break;
  }

  return removed;
}

/* ------------------------------------------------------------------ handler */

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') return json(res, { error: 'Use POST.' }, 405);

  const header = req.headers.authorization ?? '';
  const idToken = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!idToken) return json(res, { error: 'Sign in again and retry.' }, 401);

  let uid: string;
  try {
    uid = (await getAuth(firebaseApp()).verifyIdToken(idToken)).uid;
  } catch {
    return json(res, { error: 'That sign-in has expired. Sign in again and retry.' }, 401);
  }

  let body: { schoolId?: string; confirm?: string };
  try {
    body = (await readJsonBody(req)) as typeof body;
  } catch {
    return json(res, { error: 'Could not read that request.' }, 400);
  }

  const schoolId = (body.schoolId ?? '').trim();
  if (!schoolId || !/^[a-z0-9-]{1,60}$/.test(schoolId)) {
    return json(res, { error: 'That is not a school address.' }, 400);
  }
  if ((body.confirm ?? '').trim() !== schoolId) {
    return json(res, { error: 'Type the school address exactly to confirm.' }, 400);
  }

  const db = getFirestore(firebaseApp());

  const me = await db.collection('users').doc(uid).get();
  if (!me.exists || me.get('role') !== 'owner') {
    return json(res, { error: 'Only the platform owner can remove a school.' }, 403);
  }

  const run: Run = { db, deleted: 0, until: Date.now() + BUDGET_MS };
  const schoolRef = db.collection('schools').doc(schoolId);

  try {
    /* 1. everything under the school */
    for (const child of await schoolRef.listCollections()) {
      if (spent(run)) break;
      await purgeCollection(run, child);
    }

    /* 2. the people, profiles and sign-ins together */
    let people = 0;
    if (!spent(run)) people = await purgePeople(run, schoolId);

    /*
     * 3. the tenant record, only when the two above are genuinely finished.
     *
     * Re-checked rather than assumed: `spent()` being false is not proof the
     * sweep completed, and deleting the record early would take the school out
     * of the owner's list while its records were still there — orphaned, and
     * unreachable by the one screen that could have finished the job.
     */
    const [left, stillThere] = await Promise.all([
      schoolRef.listCollections(),
      db.collection('users').where('schoolId', '==', schoolId).limit(1).get(),
    ]);

    let emptied = stillThere.empty;
    for (const child of left) {
      const probe = await child.limit(1).get();
      if (!probe.empty) emptied = false;
    }

    if (emptied) {
      await schoolRef.delete();
      run.deleted += 1;
      return json(res, { done: true, deleted: run.deleted, people }, 200);
    }

    return json(res, { done: false, deleted: run.deleted, people }, 200);
  } catch (error) {
    return json(
      res,
      {
        error: error instanceof Error ? error.message : 'Could not finish removing that school.',
        deleted: run.deleted,
      },
      500,
    );
  }
}
