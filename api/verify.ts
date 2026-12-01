/**
 * GET /api/verify?ref=…&s=…&id=… — is this report card genuine?
 *
 * Every report card carries a reference and a QR square pointing at
 * getschool.app/verify. This is what that page asks. Nobody signs in: a
 * secondary school admissions officer holding a photocopy has no account.
 *
 * WHAT IT SAYS, AND WHAT IT DOES NOT
 *
 * Only a PUBLISHED card is confirmed, and only the facts needed to compare
 * against the paper in hand — school, pupil, class, term, average. No
 * subject marks, no remarks, no contact details. A draft, or a reference that
 * matches nothing, answers "not found" the same way, so the endpoint cannot be
 * used to learn whether a draft exists.
 *
 * TWO WAYS IN
 *
 *   s + id   what the QR on cards printed from now on carries: the school id
 *            and the exact result id. One document read.
 *   ref      what is printed in the footer ("Ref 2025-2026-T3_STU-000123"),
 *            typed by hand or scanned from an older card. Upper-cased on the
 *            sheet, so the likely original spellings are tried against a
 *            collection-group lookup on `id` (index in firestore.indexes.json).
 *
 * OTHER THINGS IT CHECKS (`kind`)
 *
 *   staff     a GetSchool field staff ID card: ?kind=staff&no=GS-123456&u=uid.
 *             Confirms the person is on GetSchool's staff and not suspended.
 *   student   a school's student ID card: ?kind=student&s=schoolId&id=studentId.
 *             Confirms the pupil is currently enrolled at that school.
 *   demo      the sample documents field staff show schools. Always answers
 *             "sample", so a demo card can never pass as a real one.
 *
 * NEEDS, IN VERCEL: FIREBASE_SERVICE_ACCOUNT, as the other functions do.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type DocumentData, type DocumentSnapshot, type Firestore } from 'firebase-admin/firestore';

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

const SAFE = /^[A-Za-z0-9_\-]{1,120}$/;

/** The spellings a printed (upper-cased) reference may have had. */
function candidates(ref: string): string[] {
  const out = new Set<string>([ref]);
  const cut = ref.indexOf('_');
  if (cut > 0) {
    const term = ref.slice(0, cut);
    const rest = ref.slice(cut + 1);
    out.add(`${term}_${rest.toLowerCase()}`);
    out.add(`${term.toLowerCase()}_${rest.toLowerCase()}`);
    // Term ids look like "2025-2026-T3": digits and a capital T.
    out.add(`${term.toLowerCase().replace(/-t(\d)$/, '-T$1')}_${rest.toLowerCase()}`);
  }
  out.add(ref.toLowerCase());
  return [...out].slice(0, 10);
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/** The number printed on a staff ID card. Must match src/lib/staffCardPdf.ts. */
function staffNumber(uid: string): string {
  let h = 0;
  for (const c of uid) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `GS-${(h % 1_000_000).toString().padStart(6, '0')}`;
}

const STAFF_NO = /^GS-?\d{6}$/i;

async function verifyStaff(res: ServerResponse, params: URLSearchParams): Promise<void> {
  const raw = (params.get('no') ?? '').trim().toUpperCase();
  const no = raw.startsWith('GS-') ? raw : raw.replace(/^GS/, 'GS-');
  const uid = (params.get('u') ?? '').trim();
  if (!STAFF_NO.test(no)) {
    return send(res, 400, { valid: false, kind: 'staff', reason: 'Type the staff number as printed on the card, for example GS-123456.' });
  }
  try {
    const db = getFirestore(firebaseApp());
    let person: DocumentData | undefined;
    let personId = '';
    if (uid && SAFE.test(uid) && staffNumber(uid) === no) {
      const snap = await db.doc(`users/${uid}`).get();
      if (snap.exists && snap.data()?.role === 'agent') {
        person = snap.data();
        personId = snap.id;
      }
    }
    if (!person) {
      // Typed by hand: field staff are few, so match the number across them.
      const all = await db.collection('users').where('role', '==', 'agent').get();
      const hit = all.docs.find((d) => staffNumber(d.id) === no);
      if (hit) {
        person = hit.data();
        personId = hit.id;
      }
    }
    if (!person || !personId) {
      return send(res, 404, {
        valid: false,
        kind: 'staff',
        reason: 'No GetSchool staff member has that number. Do not share school information with the holder, and call GetSchool on +234 915 957 6184.',
      });
    }
    const name = `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim();
    const facts = {
      kind: 'staff',
      name,
      staffNo: no,
      position: String(person.position ?? ''),
      location: String(person.location ?? ''),
      phone: String(person.phone ?? ''),
      email: String(person.email ?? ''),
    };
    if (person.status === 'suspended') {
      return send(res, 200, {
        ...facts,
        valid: false,
        withdrawn: true,
        phone: '',
        email: '',
        reason: `${name || 'This person'} no longer works for GetSchool. This card has been withdrawn. Please call GetSchool on +234 915 957 6184.`,
      });
    }
    return send(res, 200, { ...facts, valid: true });
  } catch {
    return send(res, 503, { valid: false, kind: 'staff', reason: 'Verification is not reachable right now. Try again in a minute.' });
  }
}

async function schoolName(db: Firestore, schoolId: string): Promise<string> {
  try {
    const settings = await db.doc(`schools/${schoolId}/settings/school`).get();
    const name = String(settings.data()?.name ?? '');
    return name || String((await db.doc(`schools/${schoolId}`).get()).data()?.name ?? '');
  } catch {
    return '';
  }
}

async function verifyStudent(res: ServerResponse, params: URLSearchParams): Promise<void> {
  const schoolId = (params.get('s') ?? '').trim();
  const id = (params.get('id') ?? '').trim();
  if (!SAFE.test(schoolId) || !SAFE.test(id)) {
    return send(res, 400, { valid: false, kind: 'student', reason: 'Scan the QR square on the back of the ID card.' });
  }
  try {
    const db = getFirestore(firebaseApp());
    const snap = await db.doc(`schools/${schoolId}/students/${id}`).get();
    const data = snap.data();
    if (!snap.exists || !data) {
      return send(res, 404, { valid: false, kind: 'student', reason: 'This ID card does not match any pupil. Please contact the school.' });
    }
    const school = await schoolName(db, schoolId);
    const name = [data.firstName, data.middleName, data.lastName].filter(Boolean).join(' ');
    const facts = {
      kind: 'student',
      school,
      student: name,
      admissionNo: String(data.admissionNo ?? ''),
      className: String(data.className ?? ''),
    };
    if (data.status !== 'active') {
      return send(res, 200, {
        ...facts,
        valid: false,
        withdrawn: true,
        className: '',
        reason: `${name || 'This pupil'} is no longer enrolled at ${school || 'the school'}${data.status === 'graduated' ? ' (graduated)' : ''}. This card is no longer valid.`,
      });
    }
    return send(res, 200, { ...facts, valid: true });
  } catch {
    return send(res, 503, { valid: false, kind: 'student', reason: 'Verification is not reachable right now. Try again in a minute.' });
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const params = new URL(req.url ?? '/', 'https://getschool.app').searchParams;
  const kind = (params.get('kind') ?? '').trim();
  if (kind === 'staff') return verifyStaff(res, params);
  if (kind === 'student') return verifyStudent(res, params);
  if (kind === 'demo') {
    return send(res, 200, {
      valid: false,
      kind: 'demo',
      demo: true,
      reason: 'This is a GetSchool sample document, made to show schools what GetSchool produces. It is not a real school record.',
    });
  }
  const ref = (params.get('ref') ?? '').trim();
  const schoolId = (params.get('s') ?? '').trim();
  const id = (params.get('id') ?? '').trim();

  if ((!ref || !SAFE.test(ref)) && !(schoolId && id && SAFE.test(schoolId) && SAFE.test(id))) {
    return send(res, 400, { valid: false, reason: 'Type the reference exactly as it is printed on the card.' });
  }

  try {
    const db = getFirestore(firebaseApp());
    let snap: DocumentSnapshot | null = null;

    if (schoolId && id && SAFE.test(schoolId) && SAFE.test(id)) {
      const direct = await db.doc(`schools/${schoolId}/results/${id}`).get();
      if (direct.exists) snap = direct;
    }

    if (!snap && ref) {
      const found = await db.collectionGroup('results').where('id', 'in', candidates(ref)).limit(5).get();
      const published = found.docs.filter((d) => d.data().status === 'published');
      // Two schools can share a term id and a pupil number. Refuse to guess.
      if (published.length === 1) snap = published[0];
      else if (published.length > 1) {
        return send(res, 409, {
          valid: false,
          reason: 'That reference matches more than one school. Scan the QR square on the card instead.',
        });
      }
    }

    const data = snap?.data();
    if (!snap || !data || data.status !== 'published') {
      return send(res, 404, {
        valid: false,
        reason: 'No published report card has that reference. Check it against the card, or ask the school.',
      });
    }

    const owner = snap.ref.parent.parent?.id ?? schoolId;
    const school = await schoolName(db, owner);

    return send(res, 200, {
      valid: true,
      reference: String(data.id ?? snap.id).toUpperCase(),
      kind: 'result',
      school,
      student: String(data.studentName ?? ''),
      admissionNo: String(data.admissionNo ?? ''),
      className: String(data.className ?? ''),
      term: String(data.termName ?? ''),
      session: String(data.sessionName ?? ''),
      average: typeof data.average === 'number' ? Math.round(data.average * 10) / 10 : null,
      subjects: typeof data.subjectCount === 'number' ? data.subjectCount : null,
      publishedAt: typeof data.publishedAt === 'string' ? data.publishedAt : null,
    });
  } catch {
    return send(res, 503, { valid: false, reason: 'Verification is not reachable right now. Try again in a minute.' });
  }
}
