/**
 * Delete one academic session and everything filed against its terms.
 *
 * WHAT IT IS FOR
 *
 * Clearing out a session that was set up to try the app: the marks teachers
 * typed while testing, the registers, the practice report cards. A session a
 * school has genuinely taught is CLOSED, never deleted; this is the other case.
 *
 * WHY THE SERVER
 *
 * `firestore.rules` refuses the browser the power to delete a register, a
 * payment or a pupil's exam script, and that is right: a stolen tab in a
 * staffroom must not be able to do it. This route holds admin credentials, so
 * it checks the caller itself:
 *
 *   • signed in, with a live ID token;
 *   • this school's SUPER administrator (read from `users/{uid}`, never from
 *     the request), or the platform owner;
 *   • the session's name typed back exactly, which is not security but the
 *     pause before an irreversible thing.
 *
 * WHAT IT REMOVES, for the session's terms only
 *
 *   scores, results, attendance, schemes, lessonNotes, questions,
 *   sittings (with their PINs), attempts, feeSchedules, fees, payments,
 *   locks on those terms or on the session, then the terms, then the session.
 *
 * Pupils, staff, families, classes and subjects are untouched: they belong to
 * the school, not to a year.
 *
 * Like `school-delete.ts` it works against a time budget and answers
 * `done: false` when it runs out; the browser calls again. The session
 * document goes last, so an interrupted run can always be finished.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type DocumentReference, type Firestore, type Query } from 'firebase-admin/firestore';

export const maxDuration = 60;

const BUDGET_MS = 42_000;
const PAGE = 300;

/** Every collection whose documents carry a `termId`. */
const BY_TERM = [
  'scores',
  'results',
  'attendance',
  'schemes',
  'lessonNotes',
  'questions',
  'sittings',
  'attempts',
  'feeSchedules',
  'fees',
  'payments',
] as const;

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

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const pre = (req as IncomingMessage & { body?: unknown }).body;
  if (pre && typeof pre === 'object') return pre;
  if (typeof pre === 'string' && pre) return JSON.parse(pre);
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

interface Run {
  db: Firestore;
  deleted: number;
  until: number;
}

const spent = (run: Run) => Date.now() >= run.until;

/** Delete a document and anything under it (a sitting's PINs). */
async function purgeDocument(run: Run, ref: DocumentReference): Promise<void> {
  for (const child of await ref.listCollections()) {
    while (!spent(run)) {
      const snap = await child.limit(PAGE).get();
      if (snap.empty) break;
      const batch = run.db.batch();
      for (const d of snap.docs) batch.delete(d.ref);
      await batch.commit();
      run.deleted += snap.size;
      if (snap.size < PAGE) break;
    }
  }
  if (spent(run)) return;
  await ref.delete();
  run.deleted += 1;
}

/** Delete every document a query matches, page by page. True when finished. */
async function purgeQuery(run: Run, query: Query, deep: boolean): Promise<boolean> {
  while (!spent(run)) {
    const snap = await query.limit(PAGE).get();
    if (snap.empty) return true;
    if (deep) {
      for (const d of snap.docs) {
        if (spent(run)) return false;
        await purgeDocument(run, d.ref);
      }
    } else {
      const batch = run.db.batch();
      for (const d of snap.docs) batch.delete(d.ref);
      await batch.commit();
      run.deleted += snap.size;
    }
    if (snap.size < PAGE) return true;
  }
  return false;
}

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

  let body: { schoolId?: string; sessionId?: string; confirm?: string };
  try {
    body = (await readJsonBody(req)) as typeof body;
  } catch {
    return json(res, { error: 'Could not read that request.' }, 400);
  }

  const schoolId = (body.schoolId ?? '').trim();
  const sessionId = (body.sessionId ?? '').trim();
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(schoolId) || !/^[A-Za-z0-9_-]{1,80}$/.test(sessionId)) {
    return json(res, { error: 'That is not a session.' }, 400);
  }

  const db = getFirestore(firebaseApp());

  /* The caller's role and school come from their profile, never the request. */
  const me = (await db.collection('users').doc(uid).get()).data() as
    | { role?: string; schoolId?: string; status?: string; firstName?: string; lastName?: string; title?: string }
    | undefined;
  const allowed =
    me?.status !== 'suspended' && (me?.role === 'owner' || (me?.role === 'superadmin' && me.schoolId === schoolId));
  if (!allowed) {
    return json(res, { error: 'Only the school’s super administrator can delete a session with its records.' }, 403);
  }

  const school = db.collection('schools').doc(schoolId);
  const sessionRef = school.collection('sessions').doc(sessionId);
  const [sessionSnap, termSnap] = await Promise.all([
    sessionRef.get(),
    school.collection('terms').where('sessionId', '==', sessionId).get(),
  ]);
  const name = String(sessionSnap.get('name') ?? termSnap.docs[0]?.get('sessionName') ?? '');
  if (!sessionSnap.exists && termSnap.empty) return json(res, { done: true, deleted: 0 }, 200);
  if ((body.confirm ?? '').replace(/\s+/g, '') !== name.replace(/\s+/g, '')) {
    return json(res, { error: `Type ${name} exactly to confirm.` }, 400);
  }

  const termIds = termSnap.docs.map((d) => d.id);
  const run: Run = { db, deleted: 0, until: Date.now() + BUDGET_MS };

  try {
    let finished = true;

    /* 1. Everything filed against the terms. `in` takes up to 30 values. */
    if (termIds.length) {
      for (const name of BY_TERM) {
        if (spent(run)) {
          finished = false;
          break;
        }
        const done = await purgeQuery(run, school.collection(name).where('termId', 'in', termIds), name === 'sittings');
        if (!done) finished = false;
      }
    }

    /* 2. Record locks on those terms, their classes, or the session. */
    if (finished && !spent(run)) {
      const locks = await school.collection('locks').get();
      const mine = locks.docs.filter((d) => {
        const key = String(d.get('key') ?? '');
        return key === sessionId || termIds.some((id) => key === id || key.startsWith(`${id}_`));
      });
      if (mine.length) {
        const batch = db.batch();
        for (const d of mine) batch.delete(d.ref);
        await batch.commit();
        run.deleted += mine.length;
      }
    }

    /* 3. The terms, then the session, only once the records are gone. */
    if (!finished || spent(run)) return json(res, { done: false, deleted: run.deleted }, 200);

    const batch = db.batch();
    for (const d of termSnap.docs) batch.delete(d.ref);
    batch.delete(sessionRef);
    await batch.commit();
    run.deleted += termSnap.size + 1;

    return json(res, { done: true, deleted: run.deleted }, 200);
  } catch (error) {
    return json(
      res,
      { error: error instanceof Error ? error.message : 'Could not finish deleting that session.', deleted: run.deleted },
      500,
    );
  }
}
