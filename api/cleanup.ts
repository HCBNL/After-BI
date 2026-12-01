/**
 * GET /api/cleanup — the nightly tidy-up, run by Vercel Cron (vercel.json).
 *
 * Keeps the database from growing without end, on any Firebase plan: Vercel
 * runs this, so it works even where the scheduled Cloud Function
 * (`purgeExamAttempts`) was never deployed. Both are safe to run together.
 *
 *   1. CBT — thirty days after a sitting closes, every pupil's attempt and PIN
 *      is deleted and one summary row is kept (highest, lowest, average).
 *   2. AI meter — a teacher's day-by-day usage records older than three
 *      months are deleted. The school's credit balance is untouched.
 *
 * Tests and lesson notes are limited as they are saved (see `keepNewest` in
 * src/lib/db.ts), so they need nothing here.
 *
 * NEEDS, IN VERCEL: FIREBASE_SERVICE_ACCOUNT and CRON_SECRET.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import {
  FieldValue,
  getFirestore,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
} from 'firebase-admin/firestore';

const CHUNK = 400;
/** Per school per night, so one very large school cannot time the job out. */
const MAX_SITTINGS = 25;
const USAGE_MONTHS = 3;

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

async function deleteRefs(db: Firestore, refs: DocumentReference[]): Promise<number> {
  for (let i = 0; i < refs.length; i += CHUNK) {
    const batch = db.batch();
    for (const r of refs.slice(i, i + CHUNK)) batch.delete(r);
    await batch.commit();
  }
  return refs.length;
}

type Attempt = { score?: number; theoryMarks?: Record<string, number> };

function total(a: Attempt): number {
  const theory = Object.values(a.theoryMarks ?? {}).reduce((s, m) => s + (Number(m) || 0), 0);
  return (Number(a.score) || 0) + theory;
}

/** The same summary `functions/purge.js` keeps, so either job leaves the same record. */
function summarise(sitting: Record<string, unknown>, attempts: Attempt[], now: Date) {
  const totals = attempts.map(total);
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    className: String(sitting.className ?? ''),
    subjectName: String(sitting.subjectName ?? ''),
    date: String(sitting.opensAt ?? '').slice(0, 10),
    sat: attempts.length,
    roll: Number(sitting.roll) || 0,
    highest: totals.length ? Math.max(...totals) : null,
    lowest: totals.length ? Math.min(...totals) : null,
    average: totals.length ? round(totals.reduce((a, b) => a + b, 0) / totals.length) : null,
    outOf: (Number(sitting.objectiveMarks) || 0) + (Number(sitting.theoryMarks) || 0),
    purgedAt: now.toISOString(),
  };
}

async function purgeSitting(db: Firestore, schoolId: string, snap: DocumentSnapshot, now: Date): Promise<number> {
  const sitting = snap.data() ?? {};
  const attempts = await db.collection(`schools/${schoolId}/attempts`).where('sittingId', '==', snap.id).get();
  if (!sitting.summary) {
    await snap.ref.update({ summary: summarise(sitting, attempts.docs.map((d) => d.data() as Attempt), now) });
  }
  const pins = await snap.ref.collection('pins').get();
  const removed = await deleteRefs(db, [...attempts.docs.map((d) => d.ref), ...pins.docs.map((d) => d.ref)]);
  await snap.ref.update({ status: 'purged', paper: FieldValue.delete(), purgeAfter: FieldValue.delete() });
  return removed;
}

function monthsAgo(now: Date, months: number): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function cleanup(db: Firestore, now: Date) {
  const report = { schools: 0, sittings: 0, attempts: 0, usage: 0 };
  const cutoff = now.toISOString();
  const oldMonth = monthsAgo(now, USAGE_MONTHS);
  const schools = await db.collection('schools').select().get();

  for (const school of schools.docs) {
    report.schools += 1;
    try {
      const due = await db
        .collection(`schools/${school.id}/sittings`)
        .where('purgeAfter', '<=', cutoff)
        .limit(MAX_SITTINGS)
        .get();
      for (const snap of due.docs) {
        if (snap.data().status === 'purged') continue;
        report.attempts += await purgeSitting(db, school.id, snap, now);
        report.sittings += 1;
      }

      const usage = await db
        .collection(`schools/${school.id}/aiUsage`)
        .where('month', '<', oldMonth)
        .limit(CHUNK)
        .get();
      report.usage += await deleteRefs(
        db,
        usage.docs.filter((d) => !d.id.startsWith('school_')).map((d) => d.ref),
      );
    } catch (error) {
      console.error('[cleanup] school', school.id, error);
    }
  }
  return report;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const reply = (status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
  };
  const secret = process.env.CRON_SECRET;
  if (!secret) return reply(503, { error: 'CRON_SECRET is not set on this deployment.' });
  if (req.headers.authorization !== `Bearer ${secret}`) return reply(401, { error: 'Not allowed.' });

  try {
    const report = await cleanup(getFirestore(firebaseApp()), new Date());
    console.log('[cleanup] done', JSON.stringify(report));
    /* Game mode: its old game records go in the same nightly run (no extra cron). */
    let academy: unknown = null;
    try {
      const host = req.headers.host;
      if (host) {
        const r = await fetch(`https://${host}/api/academy?action=purge`, { headers: { authorization: `Bearer ${secret}` } });
        academy = await r.json().catch(() => null);
      }
    } catch (error) {
      console.error('[cleanup] academy purge failed', error);
    }
    reply(200, { ...report, academy });
  } catch (error) {
    console.error('[cleanup] failed', error);
    reply(500, { error: error instanceof Error ? error.message : 'Cleanup failed.' });
  }
}
