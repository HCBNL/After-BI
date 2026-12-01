/**
 * POST /api/exam — everything a pupil does in a CBT sitting.
 *
 * WHY A SERVER ROUTE AND NOT THE SECURITY RULES
 *
 * A pupil has no account. They are a `Student` record, and the decision was
 * made not to mint Firebase Auth users for them. With no `request.auth`, the
 * Firestore rules cannot tell one pupil from another, or a pupil from anybody
 * on the internet — so the only way to let an unauthenticated pupil save
 * answers from the browser would be to open `attempts` to public writes, and
 * then anybody could write anybody's paper. This route holds admin
 * credentials instead, and the rules keep `attempts` closed to every client.
 *
 * HOW A PUPIL GETS IN
 *
 *   1. The office opens a sitting; every pupil on the roll gets a 4-digit PIN
 *      (`sittings/{id}/pins/{studentId}`, office-only in the rules).
 *   2. The pupil types admission number + PIN at /exam/{schoolId}.
 *   3. `signin` finds the sitting that is open now and holds that admission
 *      number, checks the PIN, checks the pupil is still in that class, and
 *      returns a SITTING TOKEN: HMAC-signed, naming this school, this sitting,
 *      this pupil's attempt, the class, and a per-device session key, and
 *      expiring shortly after this pupil's own deadline.
 *   4. Every later call (`resume`, `save`, `submit`) carries the token and is
 *      re-checked against the stored sitting and attempt: still open, still
 *      inside the window, same session, not already submitted.
 *
 * Name + admission number was rejected as the sign-in because both are public
 * — a classmate knows both. The PIN is the secret, and five wrong ones lock
 * that pupil out of that sitting until the office reissues.
 *
 * The session key means a PIN works on ONE computer at a time: signing in
 * again (after a crash, on another machine) moves the attempt there and the
 * old screen is told so on its next save. A pupil whose PIN was borrowed finds
 * out immediately, and so does the invigilator.
 *
 * MARKING
 *
 * The paper is the copy frozen onto the sitting when the office opened it;
 * objectives carry their answer, so the server marks on every save and the
 * attempt always holds the current objective score — including for a pupil
 * who never presses Submit. Theory is stored as typed and marked by a teacher.
 * The answer key never leaves this file: what the pupil receives is the text
 * and the options, shuffled per pupil when the office asked for that.
 *
 * NEEDS, IN VERCEL
 *
 *   FIREBASE_SERVICE_ACCOUNT   the same variable /api/lesson-note uses.
 *   EXAM_TOKEN_SECRET          optional. Without it the token key is derived
 *                              from the service account's private key, so
 *                              there is nothing new to set; setting it lets
 *                              you invalidate every live token by changing it.
 *
 * GET /api/exam answers with a health check, like /api/lesson-note.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type DocumentReference, type Firestore } from 'firebase-admin/firestore';

/* ------------------------------------------------------------- constants */

/** Wrong PINs before the pupil's sign-in is locked. Mirrors `MAX_PIN_TRIES` in src/lib/cbt.ts. */
const MAX_PIN_TRIES = 5;
/** A save that was in flight when the clock ran out still counts. */
const GRACE_MS = 60_000;
/** How long a warm instance trusts its copy of a sitting. Closing early takes at most this long to bite. */
const SITTING_CACHE_MS = 15_000;
const MAX_THEORY_CHARS = 6_000;
const MAX_BODY = 256 * 1024;

/* --------------------------------------------------------------- shapes */

type Question =
  | { kind: 'objective'; text: string; options: string[]; answer: number; imageUrl?: string | null }
  | { kind: 'theory'; text: string; answer: string; marks: number; imageUrl?: string | null };

interface Sitting {
  id: string;
  termId: string;
  termName: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  topic: string;
  opensAt: string;
  closesAt: string;
  durationMinutes: number;
  status: 'open' | 'closed' | 'purged';
  paper?: Question[];
  objectiveCount: number;
  theoryCount: number;
  objectiveMarks: number;
  theoryMarks: number;
  showScore: boolean;
  shuffle: boolean;
  purgeAfter: string;
}

interface Attempt {
  id: string;
  sittingId: string;
  termId: string;
  classId: string;
  subjectId: string;
  studentId: string;
  admissionNo: string;
  studentName: string;
  answers: Record<string, number | string>;
  score: number;
  objectiveMarks: number;
  startedAt: string;
  deadline: string;
  lastSavedAt?: string;
  submittedAt?: string | null;
  autoSubmitted?: boolean;
  purgeAfter: string;
  sessionKey: string;
}

interface Pin {
  studentId: string;
  admissionNo: string;
  admissionKey: string;
  studentName: string;
  pin: string;
  failedTries?: number;
  locked?: boolean;
}

interface TokenBody {
  v: 1;
  /** school */
  s: string;
  /** sitting */
  x: string;
  /** attempt */
  a: string;
  /** class */
  c: string;
  /** session key */
  k: string;
  /** expires, ms */
  e: number;
}

class Refusal extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/* -------------------------------------------------------------- firebase */

let app: App | null = null;
let privateKey = '';

function readServiceAccount(raw: string): { project_id: string; client_email: string; private_key: string } {
  const trimmed = raw.trim();
  const json = trimmed.startsWith('{') ? trimmed : Buffer.from(trimmed, 'base64').toString('utf8');
  let parsed: { project_id?: string; client_email?: string; private_key?: string };
  try {
    parsed = JSON.parse(json) as typeof parsed;
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT could not be read as JSON or base64 JSON. Run "npm run key" for a safe value to paste.');
  }
  for (const field of ['project_id', 'client_email', 'private_key'] as const) {
    if (!parsed[field]) throw new Error(`FIREBASE_SERVICE_ACCOUNT is missing "${field}".`);
  }
  return parsed as { project_id: string; client_email: string; private_key: string };
}

function firebase(): Firestore {
  if (!app) {
    const existing = getApps()[0];
    if (existing) {
      app = existing;
      privateKey = process.env.FIREBASE_SERVICE_ACCOUNT ? readServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT).private_key : '';
    } else if (process.env.FIRESTORE_EMULATOR_HOST && !process.env.FIREBASE_SERVICE_ACCOUNT) {
      // Local tests against the emulator. Never true on Vercel.
      app = initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-getschool' });
      privateKey = 'emulator';
    } else {
      const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
      if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set on this deployment.');
      const parsed = readServiceAccount(raw);
      privateKey = parsed.private_key;
      app = initializeApp({
        credential: cert({
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, '\n'),
        }),
      });
    }
  }
  return getFirestore(app);
}

/* ----------------------------------------------------------------- token */

function tokenKey(): Buffer {
  const explicit = process.env.EXAM_TOKEN_SECRET;
  if (explicit && explicit.length >= 16) return Buffer.from(explicit, 'utf8');
  if (!privateKey) throw new Error('No key to sign exam tokens with.');
  return createHash('sha256').update(`getschool-exam-token|${privateKey}`).digest();
}

const b64url = (buf: Buffer) => buf.toString('base64url');

function signToken(body: TokenBody): string {
  const payload = b64url(Buffer.from(JSON.stringify(body), 'utf8'));
  const mac = createHmac('sha256', tokenKey()).update(payload).digest();
  return `${payload}.${b64url(mac)}`;
}

function readToken(token: unknown): TokenBody {
  if (typeof token !== 'string' || token.length > 2000 || !token.includes('.')) {
    throw new Refusal(401, 'signed-out', 'Please sign in again.');
  }
  const [payload, mac] = token.split('.');
  const want = createHmac('sha256', tokenKey()).update(payload).digest();
  const got = Buffer.from(mac, 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) {
    throw new Refusal(401, 'signed-out', 'Please sign in again.');
  }
  let body: TokenBody;
  try {
    body = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as TokenBody;
  } catch {
    throw new Refusal(401, 'signed-out', 'Please sign in again.');
  }
  if (body.v !== 1 || Date.now() > body.e) throw new Refusal(401, 'signed-out', 'This exam session has ended.');
  return body;
}

/* ------------------------------------------------------------- utilities */

function json(res: ServerResponse, body: unknown, status: number): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/**
 * MIRRORED IN src/lib/cbt.ts (`admissionKey`). The office writes this form
 * onto each PIN record; a difference here means nobody can sign in.
 * `npm run check:cbt` compares the two.
 */
function admissionKey(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

function safeId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(value)) {
    throw new Refusal(400, 'bad-request', 'That exam address is not right. Check the link on your slip.');
  }
  return value;
}

/** Constant-time, so response timing says nothing about how close a guess was. */
function pinsEqual(stored: string, typed: string): boolean {
  const a = Buffer.from(String(stored));
  const b = Buffer.from(typed);
  return a.length === b.length && timingSafeEqual(a, b);
}

const TIME = new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Africa/Lagos' });
const DAY = new Intl.DateTimeFormat('en-NG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Lagos' });

/* --------------------------------------------------------------- sittings */

const sittingCache = new Map<string, { at: number; sitting: Sitting }>();

async function loadSitting(db: Firestore, schoolId: string, sittingId: string, fresh = false): Promise<Sitting> {
  const key = `${schoolId}/${sittingId}`;
  const hit = sittingCache.get(key);
  if (!fresh && hit && Date.now() - hit.at < SITTING_CACHE_MS) return hit.sitting;
  const snap = await db.doc(`schools/${schoolId}/sittings/${sittingId}`).get();
  if (!snap.exists) throw new Refusal(410, 'closed', 'This exam is no longer available.');
  const sitting = { id: snap.id, ...snap.data() } as Sitting;
  sittingCache.set(key, { at: Date.now(), sitting });
  return sitting;
}

function sittingIsLive(sitting: Sitting, now = Date.now()): boolean {
  return sitting.status === 'open' && now >= Date.parse(sitting.opensAt) && now < Date.parse(sitting.closesAt);
}

/* --------------------------------------------------------------- marking */

function markObjectives(paper: Question[], answers: Record<string, number | string>): number {
  let right = 0;
  paper.forEach((q, i) => {
    if (q.kind === 'objective' && answers[String(i)] === q.answer) right += 1;
  });
  return right;
}

/**
 * Merge what the pupil sent into what is stored, refusing anything that is
 * not an answer to this paper. `null` clears an answer.
 */
function mergeAnswers(
  paper: Question[],
  current: Record<string, number | string>,
  incoming: unknown,
): Record<string, number | string> {
  if (incoming === undefined || incoming === null) return current;
  if (typeof incoming !== 'object' || Array.isArray(incoming)) {
    throw new Refusal(400, 'bad-request', 'Those answers could not be read.');
  }
  const next = { ...current };
  for (const [key, value] of Object.entries(incoming as Record<string, unknown>)) {
    if (!/^\d{1,4}$/.test(key)) continue;
    const q = paper[Number(key)];
    if (!q) continue;
    if (value === null || value === '') {
      delete next[key];
      continue;
    }
    if (q.kind === 'objective') {
      if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < q.options.length) next[key] = value;
    } else if (typeof value === 'string') {
      next[key] = value.slice(0, MAX_THEORY_CHARS);
    }
  }
  return next;
}

/* ------------------------------------------------------ what the pupil sees */

/** A small seeded generator, so a pupil who signs in again sees the same order. */
function seeded(seed: string): () => number {
  let a = createHash('sha256').update(seed).digest().readUInt32LE(0);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(rows: T[], random: () => number): T[] {
  const out = [...rows];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The paper without its answers.
 *
 * Section A (objectives) then Section B (theory), the way a paper is laid out.
 * `qi` is the question's place in the frozen paper, which is what answers are
 * keyed by; `i` on an option is its original index, which is what is sent back.
 * The screen can therefore show any order without the server ever having to
 * translate.
 */
function pupilPaper(sitting: Sitting, attemptId: string) {
  const paper = sitting.paper ?? [];
  const random = seeded(attemptId);
  const indexed = paper.map((q, qi) => ({ q, qi }));
  const objectives = indexed.filter((row) => row.q.kind === 'objective');
  const theory = indexed.filter((row) => row.q.kind === 'theory');
  const order = sitting.shuffle ? [...shuffled(objectives, random), ...shuffled(theory, random)] : [...objectives, ...theory];

  return order.map(({ q, qi }) =>
    q.kind === 'objective'
      ? {
          qi,
          kind: 'objective' as const,
          text: q.text,
          imageUrl: q.imageUrl ?? null,
          options: (sitting.shuffle
            ? shuffled(q.options.map((text, i) => ({ i, text })), random)
            : q.options.map((text, i) => ({ i, text }))),
        }
      : { qi, kind: 'theory' as const, text: q.text, imageUrl: q.imageUrl ?? null, marks: q.marks },
  );
}

async function schoolFace(
  db: Firestore,
  schoolId: string,
): Promise<{ name: string; shortName: string; logoURL: string; interfaceColour: string }> {
  const snap = await db.doc(`schools/${schoolId}/settings/public`).get();
  const data = snap.data() ?? {};
  return {
    name: String(data.name ?? ''),
    shortName: String(data.shortName ?? ''),
    logoURL: String(data.logoURL ?? ''),
    // The school's interface colour, so the exam room wears it. The page makes it readable.
    interfaceColour: String(data.interfaceColour ?? ''),
  };
}

function result(sitting: Sitting, attempt: Attempt) {
  const answered = Object.keys(attempt.answers ?? {}).length;
  return {
    answered,
    questions: (sitting.paper ?? []).length,
    showScore: sitting.showScore,
    ...(sitting.showScore
      ? { score: attempt.score, objectiveMarks: sitting.objectiveMarks, theoryCount: sitting.theoryCount }
      : {}),
    autoSubmitted: Boolean(attempt.autoSubmitted),
  };
}

async function view(db: Firestore, schoolId: string, sitting: Sitting, attempt: Attempt, token: string) {
  const finished = Boolean(attempt.submittedAt);
  return {
    token,
    school: await schoolFace(db, schoolId),
    sitting: {
      subjectName: sitting.subjectName,
      className: sitting.className,
      termName: sitting.termName,
      topic: sitting.topic,
      durationMinutes: sitting.durationMinutes,
      objectiveCount: sitting.objectiveCount,
      theoryCount: sitting.theoryCount,
    },
    pupil: { name: attempt.studentName, admissionNo: attempt.admissionNo },
    attemptId: attempt.id,
    startedAt: attempt.startedAt,
    deadline: attempt.deadline,
    serverNow: new Date().toISOString(),
    finished,
    ...(finished
      ? { result: result(sitting, attempt) }
      : { questions: pupilPaper(sitting, attempt.id), answers: attempt.answers ?? {} }),
  };
}

/* -------------------------------------------------------------- actions */

async function actionSchool(db: Firestore, body: Record<string, unknown>) {
  const schoolId = safeId(body.school);
  const face = await schoolFace(db, schoolId);
  if (!face.name) throw new Refusal(404, 'no-school', 'There is no school at this address. Check the link on your slip.');
  return face;
}

async function actionSignin(db: Firestore, body: Record<string, unknown>) {
  const schoolId = safeId(body.school);
  const admission = typeof body.admissionNo === 'string' ? admissionKey(body.admissionNo) : '';
  const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
  if (!admission || admission.length > 40) throw new Refusal(400, 'bad-request', 'Type your admission number.');
  if (!/^\d{4}$/.test(pin)) throw new Refusal(400, 'bad-request', 'Your PIN is the four digits on your slip.');

  const tenant = await db.doc(`schools/${schoolId}`).get();
  if (tenant.exists && tenant.data()?.status === 'suspended') {
    throw new Refusal(403, 'suspended', 'This school’s account is suspended. Tell the invigilator.');
  }

  const now = Date.now();
  /*
   * Sittings whose window has not ended, then the open ones among them.
   *
   * Not `status == 'open'`: a sitting stays `open` after its time is up until
   * somebody closes it or the purge archives it, so that query grows all term
   * and every sign-in would read the lot. A single range on `closesAt` needs
   * no composite index and returns only today's handful.
   */
  const open = (await db.collection(`schools/${schoolId}/sittings`).where('closesAt', '>', new Date(now).toISOString()).get()).docs
    .map((d) => ({ id: d.id, ...d.data() }) as Sitting)
    .filter((s) => s.status === 'open');

  // Which open sittings hold this admission number at all.
  // In parallel: on a busy exam morning a large school has dozens of sittings open at once.
  const lookups = await Promise.all(
    open.map(async (sitting) => {
      const found = await db
        .collection(`schools/${schoolId}/sittings/${sitting.id}/pins`)
        .where('admissionKey', '==', admission)
        .limit(1)
        .get();
      return found.empty ? null : { sitting, pinRef: found.docs[0].ref, pin: found.docs[0].data() as Pin };
    }),
  );
  const holding = lookups.filter((row): row is { sitting: Sitting; pinRef: DocumentReference; pin: Pin } => row !== null);

  const wrong = () =>
    new Refusal(401, 'wrong', 'That admission number and PIN do not match an exam that is open now. Check your slip.');

  if (!holding.length) throw wrong();

  // Upcoming only: say when, rather than "wrong", so nobody retypes a correct PIN five times.
  const live = holding.filter((h) => now >= Date.parse(h.sitting.opensAt));
  const match = live.find((h) => !h.pin.locked && pinsEqual(h.pin.pin, pin));

  if (!match) {
    if (!live.length) {
      const next = holding.sort((a, b) => a.sitting.opensAt.localeCompare(b.sitting.opensAt))[0].sitting;
      const opens = new Date(next.opensAt);
      throw new Refusal(403, 'not-open', `${next.subjectName} opens at ${TIME.format(opens)} on ${DAY.format(opens)}. Wait for the invigilator.`);
    }
    if (live.every((h) => h.pin.locked)) {
      throw new Refusal(423, 'locked', 'Too many wrong PINs. Ask the invigilator for a new one.');
    }
    // Count the miss against every live sitting holding this admission number.
    let left = MAX_PIN_TRIES;
    for (const h of live.filter((row) => !row.pin.locked)) {
      const tries = await db.runTransaction(async (tx) => {
        const snap = await tx.get(h.pinRef);
        const count = Number(snap.data()?.failedTries ?? 0) + 1;
        tx.update(h.pinRef, { failedTries: count, locked: count >= MAX_PIN_TRIES });
        return count;
      });
      left = Math.min(left, MAX_PIN_TRIES - tries);
    }
    if (left <= 0) throw new Refusal(423, 'locked', 'Too many wrong PINs. Ask the invigilator for a new one.');
    throw new Refusal(401, 'wrong', `That PIN is not right. ${left} ${left === 1 ? 'try' : 'tries'} left before it locks.`);
  }

  const { sitting, pinRef } = match;
  sittingCache.set(`${schoolId}/${sitting.id}`, { at: Date.now(), sitting });

  // Still in that class? A PIN was issued to the roll as it stood; a pupil moved since is not this class's candidate.
  const student = (await db.doc(`schools/${schoolId}/students/${match.pin.studentId}`).get()).data();
  if (!student || student.status !== 'active' || student.classId !== sitting.classId) {
    throw new Refusal(403, 'wrong-class', `You are not on ${sitting.className}’s list for this exam. Tell the invigilator.`);
  }

  const attemptRef = db.doc(`schools/${schoolId}/attempts/${sitting.id}_${match.pin.studentId}`);
  const sessionKey = b64url(randomBytes(12));
  const nowIso = new Date(now).toISOString();

  const attempt = await db.runTransaction(async (tx) => {
    const snap = await tx.get(attemptRef);
    if (snap.exists) {
      const existing = { id: snap.id, ...snap.data() } as Attempt;
      if (existing.submittedAt) return existing;
      if (now > Date.parse(existing.deadline) + GRACE_MS) {
        const done = { ...existing, submittedAt: existing.deadline, autoSubmitted: true };
        tx.update(attemptRef, { submittedAt: existing.deadline, autoSubmitted: true });
        return done;
      }
      tx.update(attemptRef, { sessionKey });
      return { ...existing, sessionKey };
    }
    const deadline = new Date(Math.min(now + sitting.durationMinutes * 60_000, Date.parse(sitting.closesAt))).toISOString();
    const fresh: Attempt = {
      id: attemptRef.id,
      sittingId: sitting.id,
      termId: sitting.termId,
      classId: sitting.classId,
      subjectId: sitting.subjectId,
      studentId: match.pin.studentId,
      admissionNo: match.pin.admissionNo,
      studentName: match.pin.studentName,
      answers: {},
      score: 0,
      objectiveMarks: sitting.objectiveMarks,
      startedAt: nowIso,
      deadline,
      submittedAt: null,
      purgeAfter: sitting.purgeAfter,
      sessionKey,
    };
    tx.create(attemptRef, fresh);
    return fresh;
  });

  // A right PIN clears the count; a later typo should not inherit three old misses.
  if (Number(match.pin.failedTries ?? 0) > 0) await pinRef.update({ failedTries: 0 });

  const token = signToken({
    v: 1,
    s: schoolId,
    x: sitting.id,
    a: attempt.id,
    c: sitting.classId,
    k: attempt.sessionKey,
    e: Date.parse(attempt.deadline) + GRACE_MS + 10 * 60_000,
  });
  return view(db, schoolId, sitting, attempt, token);
}

/** Token → the sitting and the attempt, both checked. */
async function authorised(db: Firestore, body: Record<string, unknown>) {
  const token = readToken(body.token);
  const sitting = await loadSitting(db, token.s, token.x);
  if (sitting.classId !== token.c) throw new Refusal(401, 'signed-out', 'Please sign in again.');
  const attemptRef = db.doc(`schools/${token.s}/attempts/${token.a}`);
  return { token, sitting, attemptRef };
}

function checkSession(attempt: Attempt, token: TokenBody) {
  if (attempt.sessionKey !== token.k) {
    throw new Refusal(409, 'moved', 'This exam was opened on another computer. Your answers are safe there. Tell the invigilator if that was not you.');
  }
}

async function actionResume(db: Firestore, body: Record<string, unknown>) {
  const { token, sitting, attemptRef } = await authorised(db, body);
  const snap = await attemptRef.get();
  if (!snap.exists) throw new Refusal(401, 'signed-out', 'Please sign in again.');
  let attempt = { id: snap.id, ...snap.data() } as Attempt;
  checkSession(attempt, token);

  const timeUp = Date.now() > Date.parse(attempt.deadline) + GRACE_MS;
  if (!attempt.submittedAt && (timeUp || !sittingIsLive(sitting))) {
    const at = timeUp ? attempt.deadline : new Date().toISOString();
    await attemptRef.update({ submittedAt: at, autoSubmitted: true });
    attempt = { ...attempt, submittedAt: at, autoSubmitted: true };
  }
  return view(db, token.s, sitting, attempt, String(body.token));
}

/**
 * Save — and, with `finish`, submit.
 *
 * One transaction per call, on this pupil's own document: nobody else writes
 * it, so there is no contention to speak of, and the score is always worked
 * out from exactly the answers that were stored.
 */
async function actionSave(db: Firestore, body: Record<string, unknown>, finish: boolean) {
  const { token, sitting, attemptRef } = await authorised(db, body);
  const paper = sitting.paper ?? [];

  const outcome = await db.runTransaction(async (tx) => {
    const snap = await tx.get(attemptRef);
    if (!snap.exists) throw new Refusal(401, 'signed-out', 'Please sign in again.');
    const attempt = { id: snap.id, ...snap.data() } as Attempt;
    checkSession(attempt, token);
    if (attempt.submittedAt) return { attempt, late: false };

    const now = Date.now();
    const late = now > Date.parse(attempt.deadline) + GRACE_MS || sitting.status !== 'open' || now >= Date.parse(sitting.closesAt) + GRACE_MS;
    if (late) {
      // Past the whistle: what was already saved stands, this last batch does not.
      const patch = { submittedAt: new Date(Math.min(now, Date.parse(attempt.deadline))).toISOString(), autoSubmitted: true };
      tx.update(attemptRef, patch);
      return { attempt: { ...attempt, ...patch }, late: true };
    }

    const answers = mergeAnswers(paper, attempt.answers ?? {}, body.answers);
    const score = markObjectives(paper, answers);
    const nowIso = new Date(now).toISOString();
    const patch: Partial<Attempt> = { answers, score, lastSavedAt: nowIso };
    if (finish) {
      patch.submittedAt = nowIso;
      patch.autoSubmitted = false;
    }
    tx.update(attemptRef, patch);
    return { attempt: { ...attempt, ...patch } as Attempt, late: false };
  });

  const { attempt, late } = outcome;
  if (attempt.submittedAt) {
    return { saved: !late, finished: true, late, result: result(sitting, attempt), serverNow: new Date().toISOString() };
  }
  return { saved: true, finished: false, savedAt: attempt.lastSavedAt, deadline: attempt.deadline, serverNow: new Date().toISOString() };
}

/* --------------------------------------------------------------- handler */

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const parsed = (req as IncomingMessage & { body?: unknown }).body;
  if (parsed !== undefined && parsed !== null) {
    if (typeof parsed === 'string') return JSON.parse(parsed) as Record<string, unknown>;
    if (Buffer.isBuffer(parsed)) return JSON.parse(parsed.toString('utf8')) as Record<string, unknown>;
    if (typeof parsed === 'object') return parsed as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    size += buf.length;
    if (size > MAX_BODY) throw new Refusal(413, 'bad-request', 'That is too much to save at once.');
    chunks.push(buf);
  }
  if (!chunks.length) throw new Refusal(400, 'bad-request', 'Empty request.');
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method === 'GET') {
    let ready = false;
    let problem: string | null = null;
    try {
      firebase();
      tokenKey();
      ready = true;
    } catch (error) {
      problem = error instanceof Error ? error.message : 'Not configured.';
    }
    return json(
      res,
      {
        endpoint: 'exam',
        ready,
        checks: {
          FIREBASE_SERVICE_ACCOUNT: ready ? 'set' : `NOT READY: ${problem}`,
          EXAM_TOKEN_SECRET: process.env.EXAM_TOKEN_SECRET ? 'set' : 'derived from the service account',
        },
      },
      ready ? 200 : 503,
    );
  }

  if (req.method !== 'POST') return json(res, { error: 'Use POST.', code: 'bad-request' }, 405);

  let db: Firestore;
  try {
    db = firebase();
  } catch {
    return json(
      res,
      { error: 'The exam room is not finished being set up on this server. Tell the school office.', code: 'config' },
      503,
    );
  }

  try {
    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      if (error instanceof Refusal) throw error;
      throw new Refusal(400, 'bad-request', 'That request could not be read.');
    }

    switch (body.action) {
      case 'school':
        return json(res, await actionSchool(db, body), 200);
      case 'signin':
        return json(res, await actionSignin(db, body), 200);
      case 'resume':
        return json(res, await actionResume(db, body), 200);
      case 'save':
        return json(res, await actionSave(db, body, false), 200);
      case 'submit':
        return json(res, await actionSave(db, body, true), 200);
      default:
        throw new Refusal(400, 'bad-request', 'Unknown action.');
    }
  } catch (error) {
    if (error instanceof Refusal) {
      return json(res, { error: error.message, code: error.code }, error.status);
    }
    console.error('[exam]', error);
    return json(res, { error: 'Something went wrong on the server. Your saved answers are safe — try again.', code: 'server' }, 500);
  }
}
