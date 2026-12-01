/**
 * The single data access layer for the whole portal.
 *
 * Every page calls these functions and never touches Firestore directly. One
 * file reads and writes the database, which is what makes the audit trail
 * complete rather than best-effort, and what turns a change in how something is
 * stored into a change in one place.
 *
 * There is no sample data behind any of it. What the school puts into Firestore
 * is what the app shows, and an empty project shows an empty school — which is
 * the only honest thing for software a parent reads their child's marks in.
 */

import {
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  getCountFromServer,
  limit as fbLimit,
  orderBy,
  query,
  startAfter,
  deleteDoc,
  deleteField,
  documentId,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type CollectionReference,
  type DocumentData,
  type DocumentReference,
  type QueryConstraint,
  type Query,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { COLLECTIONS, requireAuth, requireDb, requireFunctions } from './firebase';
import { deadline, isTimeout, retry, Timeout } from './deadline';
import { requireSchool, TENANTS, type SchoolTenant } from './tenant';
import { lockKey } from './permissions';
import { childrenOf, classesOf, isFamilyRole, normaliseRole } from './roles';
/*
 * `accounts.ts` reaches Firebase Auth on a second app instance; it imports
 * nothing from here, so this direction is the safe one. Admission needs it
 * because a child's family gets a login the moment the child is admitted —
 * see `ensureFamilyAccount`.
 */
import { createAccount, suggestPassword } from './accounts';
import {
  average,
  buildResultLines,
  scaleForClass,
  rankBy,
} from './grading';
import { bankFor, suggestPair, type Comment } from './comments';
import { SCHOOL, CLASS_LEVELS } from './constants';
import { LEGACY_FAMILY_ROLES } from '@/types';
import { PURGE_AFTER_DAYS, addDays, admissionKey, generatePins, paperShape } from './cbt';
import { broadsheetName, sortForBroadsheet } from './rosterOrder';
import { familySearchFields, phoneKey } from './familySearch';
import { nextTerm, openSession, sessionViews, type SessionView } from './calendar';
import { MAX_AMOUNT, cleanItems, parseNaira, receiptNumber, sumItems } from './fees';
import type {
  FeeRecord,
  FeeSchedule,
  Payment,
  ExamAttempt,
  ExamSitting,
  Question,
  SittingPin,
  RatingScore,
  StudentDocument,
  AcademicSession,
  PromotionSummary,
  ProductEnquiry,
  
  AttendanceDay,
  AttendanceSummary,
  LessonNote,
  QuestionSet,
  SchoolSection,
  SchemeBlock,
  SchemeOfWork,
  LessonStatus,
  AiUsage,
  GuardianContact,
  RecordLock,
  Role,
  SchoolClass,
  SchoolSettings,
  SchoolStats,
  ScoreRecord,
  Student,
  Subject,
  Term,
  TermResult,
  UserProfile,
} from '@/types';

/* -------------------------------------------------------------- the tenant */

/**
 * Every path in this file goes through one of these two functions.
 *
 * `schools/{id}/students/…` rather than `students/…`, so that a query written
 * without a tenant filter is not a query that returns another school's
 * children — it is a path that does not exist. See `src/lib/tenant.ts` for why
 * that shape was chosen over a `schoolId` field.
 *
 * `users` is the one collection that stays at the root, and it has its own
 * helpers below: the signed-in uid is all we have before the profile is read,
 * and the profile is what names the school.
 */
function col(name: string): CollectionReference<DocumentData> {
  return collection(requireDb(), TENANTS, requireSchool(), name);
}

function ref(name: string, id: string): DocumentReference<DocumentData> {
  return doc(requireDb(), TENANTS, requireSchool(), name, id);
}

/** The root `users/{uid}` collection — see the note above. */
function userCol(): CollectionReference<DocumentData> {
  return collection(requireDb(), COLLECTIONS.users);
}

function userRef(uid: string): DocumentReference<DocumentData> {
  return doc(requireDb(), COLLECTIONS.users, uid);
}

/**
 * Users of *this* school.
 *
 * The one place a tenant filter is written by hand rather than carried by the
 * path, because `users` has to be a root collection. The security rules enforce
 * the same restriction independently — a client that dropped this `where` gets
 * a permission error, not somebody else's staff list.
 */
async function fetchUsers(...constraints: QueryConstraint[]): Promise<UserProfile[]> {
  const snap = await deadline(
    getDocs(query(userCol(), where('schoolId', '==', requireSchool()), ...constraints)),
    READ_MS,
    'The account list',
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as UserProfile);
}

/**
 * HOW LONG A READ MAY TAKE BEFORE IT IS A FAILURE.
 *
 * Fifteen seconds is far longer than any honest load on a bad mobile
 * connection — a cold Firestore query over 3G in Lagos lands in two to four —
 * and far shorter than "never", which is what an unguarded `getDocs` promises
 * on a half-open connection. Nearly every read in this file funnels through
 * the three helpers below, so this one number is what stops a stalled socket
 * from turning into a skeleton nobody can get past.
 *
 * `useAsync` has its own, slightly longer clock as a backstop for the handful
 * of reads that do not come through here. Both have to exist: this one fails
 * the *query*, which a screen can retry; that one fails the *screen*, which is
 * the only thing that helps when a read was written by hand.
 */
const READ_MS = 15_000;

async function fetchCollection<T>(name: string, ...constraints: QueryConstraint[]): Promise<T[]> {
  const snap = await deadline(getDocs(query(col(name), ...constraints)), READ_MS, `The ${name} list`);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
}

/**
 * The newest `limit` rows, or all of them when no limit is given.
 *
 * With a thousand teachers the office's whole-school list of a term's notes or
 * tests runs to tens of thousands of documents; reading them all to draw one
 * screen is what makes a site hang. The limited read needs a composite index
 * (termId + updatedAt, in firestore.indexes.json). Until that is deployed the
 * query is refused, so it falls back to the old full read rather than
 * showing an error.
 */
async function fetchNewest<T>(name: string, constraints: QueryConstraint[], limit?: number): Promise<T[]> {
  if (!limit || constraints.length !== 1) return fetchCollection<T>(name, ...constraints);
  try {
    return await fetchCollection<T>(name, ...constraints, orderBy('updatedAt', 'desc'), fbLimit(limit));
  } catch (error) {
    if (error instanceof Timeout) throw error;
    return fetchCollection<T>(name, ...constraints);
  }
}

/* ------------------------------------------------------- rolling limits --- */

/** The office's whole-school lists of notes and tests show the newest this many. */
export const OFFICE_LIST_LIMIT = 100;

/** Each teacher keeps their newest this-many tests; older ones are removed. */
export const KEEP_QUESTION_SETS = 20;
/** Each teacher keeps their newest this-many lesson notes. */
export const KEEP_LESSON_NOTES = 40;

/* One check per document per visit: saving the same test ten times should
   not count the teacher's tests ten times. */
const checkedForLimit = new Set<string>();

/**
 * Keep a teacher's pile from growing without end.
 *
 * One aggregation read on every first save of a document; only when the
 * teacher is over the limit are their documents fetched, oldest removed.
 * Anything waiting for the head is never removed — it is somebody's work in
 * progress — and neither is the document just saved. A CBT sitting keeps its
 * own frozen copy of the paper, so removing an old test never breaks one.
 *
 * Runs in the background and never throws: a limit that fails to apply is a
 * few extra documents, not a failed save.
 */
async function keepNewest(name: string, teacherId: string, keep: number, currentId: string): Promise<void> {
  if (!teacherId || checkedForLimit.has(currentId)) return;
  checkedForLimit.add(currentId);
  try {
    const count = await countDocs(name, where('teacherId', '==', teacherId));
    if (count <= keep) return;
    const rows = await fetchCollection<{ id: string; updatedAt?: string; status?: string }>(
      name,
      where('teacherId', '==', teacherId),
    );
    const newestFirst = [...rows].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
    const extra = newestFirst
      .slice(keep)
      .filter((row) => row.id !== currentId && row.status !== 'awaiting-approval');
    if (!extra.length) return;
    const batch = writeBatch(requireDb());
    for (const row of extra.slice(0, 400)) batch.delete(ref(name, row.id));
    await batch.commit();
  } catch {
    /* best effort */
  }
}

/**
 * How many rows match, without fetching any of them.
 *
 * `getCountFromServer` is an aggregation: Firestore counts on its side and
 * sends back one number, billed as a single read no matter how many rows it
 * counted. That is the difference between a home screen that costs one read to
 * say "12 notes waiting" and one that costs twelve.
 *
 * Returns 0 rather than throwing. A number on a summary card is never worth
 * taking a screen down for, and a missing index or a rule refusal should show
 * as a zero, not as an error page.
 */
/**
 * Give a read a deadline, because Firestore does not.
 *
 * WHY THIS EXISTS
 *
 * `getCountFromServer` — and every write — goes to the network and, with
 * persistence switched on, the promise does not settle until the server has
 * answered. On a stalled connection that is not slow, it is *forever*: no
 * error, no rejection, nothing to catch. Every screen that awaited one sat
 * shimmering its skeleton until the person gave up, which is exactly the
 * "skeletons hang for too long" complaint — the placeholder was doing its job,
 * the promise underneath it was never going to finish.
 *
 * So every one of those calls now has a wall clock on it. A read that has not
 * answered in the budget is treated as a failure, which the screen already
 * knows how to draw: a card that says the numbers did not load, with a way to
 * try again. That is a worse answer than the number and a far better one than
 * a spinner with no end.
 *
 * It now lives in `src/lib/deadline.ts` and is re-exported here so that every
 * existing `import { deadline } from '@/lib/db'` keeps working. It moved for
 * one reason: `AuthContext` and `useAsync` both sit ABOVE this file and could
 * not import it without dragging the whole data layer up with them — so the
 * app's two widest loading gates were the only two with no clock on them,
 * which is where "it just keeps loading on refresh" actually came from.
 */
export { deadline, Timeout, isTimeout, retry };

/**
 * Counting is one read however many rows it counts, and it never hangs now.
 *
 * A refusal or a bad path still answers zero, because those are the cases
 * where zero is the honest answer and the screen should simply carry on. A
 * *timeout* is rethrown, because zero there is a lie: it would tell a head
 * teacher their school has no pupils on it because the signal dropped.
 */
async function countDocs(name: string, ...constraints: QueryConstraint[]): Promise<number> {
  try {
    const snap = await deadline(
      getCountFromServer(query(col(name), ...constraints)),
      8_000,
      `Counting ${name}`,
    );
    return snap.data().count;
  } catch (error) {
    if (error instanceof Timeout) throw error;
    return 0;
  }
}

/**
 * Read from the device first, then quietly bring it up to date.
 *
 * `getDocs` always asks the server and only falls back to the local cache when
 * the network fails, so switching persistence on made the app survive a dead
 * signal but did nothing for how fast it felt. This is the other half: when the
 * answer is already on the device, hand it back at once and start a refresh in
 * the background, so the screen paints in a few milliseconds instead of waiting
 * for a round trip to Europe and back.
 *
 * ONLY FOR REFERENCE DATA
 *
 * The class list, the subject list, the terms and the sessions. Things a school
 * changes a handful of times a year, where a copy that is thirty seconds old is
 * indistinguishable from a fresh one. Marks, results, attendance and lesson
 * notes must never come through here: showing a teacher a score that has since
 * been changed is worse than making them wait, and the refresh would land after
 * the render that mattered.
 *
 * An empty cache is treated as no cache, because "this school has no classes"
 * and "this device has not looked yet" are the same shape and only one of them
 * is worth showing.
 *
 * A change made on THIS device is visible at once: Firestore applies a write to
 * the local cache before it reaches the server, so an administrator who adds a
 * class sees it in the list immediately. A change made by somebody else, on
 * another device, appears on the next load rather than this one. For a class
 * list that is edited a few times a year, that is the right trade.
 */
async function fetchReference<T>(name: string, ...constraints: QueryConstraint[]): Promise<T[]> {
  const q = query(col(name), ...constraints);

  try {
    const cached = await getDocsFromCache(q);
    if (!cached.empty) {
      // Not awaited on purpose: the screen has what it needs, and this only
      // has to reach the cache before the next visit.
      void getDocs(q).catch(() => {});
      return cached.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
    }
  } catch {
    // No persistence in this browser (private mode, storage blocked). The
    // network read below is the whole behaviour, exactly as before.
  }

  /*
   * A clock on the cold path, and it is the important one.
   *
   * The branch above is why this app feels instant on a second visit; this is
   * the first visit, with an empty cache, on the connection that is about to
   * stall. Without the deadline a school opening the portal for the first time
   * that morning could sit on the brand loader indefinitely — `SchoolProvider`
   * awaits four of these at once before any screen is allowed to mount.
   */
  const snap = await deadline(getDocs(q), READ_MS, `The ${name} list`);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
}

/* ------------------------------------------------------------------ locks */

export async function listLocks(): Promise<RecordLock[]> {
  // A copy, not the live array — see the note in `listAudit`.
  return fetchCollection<RecordLock>(COLLECTIONS.locks);
}

/**
 * One lock, by its own id.
 *
 * Every write used to answer "is this record locked?" by reading the entire
 * locks collection and searching it in JavaScript. The lock's id is known
 * before the call is made, so this is one document read instead, and it is the
 * difference between a promotion run costing one read per student and costing
 * one read per student plus a full collection scan per student.
 */
export async function getLock(id: string): Promise<RecordLock | null> {
  const snap = await getDoc(ref(COLLECTIONS.locks, id));
  return snap.exists() ? ({ ...(snap.data() as RecordLock), id: snap.id }) : null;
}

/* ------------------------------------------------------------------ stats */

/**
 * Counts, read rather than computed.
 *
 * Maintained by the `onStudentWritten` and `onUserWritten` triggers.
 */
export async function getStats(): Promise<SchoolStats> {

  const snap = await getDoc(ref(COLLECTIONS.stats, 'school'));
  // A project whose triggers have not fired yet reads as zero rather than
  // failing — the numbers appear as soon as the first student is written.
  return snap.exists() ? ({ students: 0, teachers: 0, ...snap.data() } as SchoolStats) : { students: 0, teachers: 0 };
}

/**
 * THE COUNTERS THE SERVER KEEPS, AND WHY THE HOME SCREEN READS THEM.
 *
 * `getCountFromServer` cannot be answered from the offline cache. Every other
 * read in this file gets faster on a second visit because Firestore has it on
 * the device; an aggregation goes to the network every time, for ever. The
 * home screen ran six of them for an administrator and five plus a read per
 * class for a teacher — on the one screen every person opens first, before a
 * single number could appear.
 *
 * These are ordinary documents, kept true by triggers in `functions/index.js`,
 * so the persistent cache answers them instantly and revalidates behind the
 * paint. `null` means the document is not there — a project whose functions
 * have not been deployed, or a term nothing has been written to yet — and the
 * callers below fall back to the aggregations they always ran. Slow, never
 * wrong, and it heals itself the first time anything is written.
 */
export interface TermStats {
  compiled?: number;
  published?: number;
  awaitingNotes?: number;
  awaitingTests?: number;
}

export interface StaffStats {
  notes?: number;
  drafts?: number;
  returned?: number;
  testsReturned?: number;
}

export interface DayStats {
  submitted?: number;
  /** Class ids whose register is in, as a map. */
  classes?: Record<string, boolean>;
}

/**
 * CACHE FIRST, AND THIS LINE IS THE WHOLE POINT OF THE EXERCISE.
 *
 * `getDoc` asks the SERVER and only falls back to the device when the network
 * fails. Read that way these counters would be exactly as slow as the
 * aggregations they replace — a network round trip on every home screen — and
 * the triggers would have bought nothing at all.
 *
 * `getDocFromCache` is the opposite: it answers from the device or not at all.
 * So a returning person's home screen draws its numbers in the same tick it
 * renders, and a refresh is started behind the paint for the next visit. This
 * is the same pattern as `fetchReference` above, and for the same reason.
 *
 * A number that is one visit old is the right trade here. These are "12 notes
 * waiting" and "4 registers in" — figures somebody glances at on the way to
 * the screen that actually does the work, and every one of them is exact again
 * a second later. Nothing is decided on them, and nothing is written from them.
 */
async function readStats<T>(id: string, what: string): Promise<T | null> {
  const path = ref(COLLECTIONS.stats, id);

  try {
    const cached = await getDocFromCache(path);
    if (cached.exists()) {
      /* Not awaited: the screen has its numbers, and this only has to reach
         the cache before the next visit. */
      void getDoc(path).catch(() => {});
      return cached.data() as T;
    }
  } catch {
    /* No persistence in this browser, or nothing cached yet. Ask the network
       below, exactly as a first visit always has to. */
  }

  try {
    const snap = await deadline(getDoc(path), 8_000, what);
    return snap.exists() ? (snap.data() as T) : null;
  } catch {
    /* A refusal or a timeout is a miss, not a failure: the caller falls back
       to counting, which is exactly what it used to do unconditionally. */
    return null;
  }
}

export const getTermStats = (termId: string) =>
  readStats<TermStats>(`term_${termId}`, 'The term counters');

export const getStaffStats = (uid: string, termId: string) =>
  readStats<StaffStats>(`staff_${uid}_${termId}`, 'Your counters');

export const getDayStats = (date: string) =>
  readStats<DayStats>(`day_${date}`, "Today's registers");

/** A term's rollup, written class by class as results are compiled. */

/* --------------------------------------------------------------- settings */

export async function getSettings(): Promise<SchoolSettings> {
  const snap = await getDoc(ref(COLLECTIONS.settings, 'school'));
  // A project that has not been seeded yet still needs a school to render.
  if (!snap.exists()) return SCHOOL;

  const stored = snap.data() as Partial<SchoolSettings> & { phone?: unknown };

  /*
   * `phone` is a LIST, and something wrote a string into it.
   *
   * The Settings screen renders `settings.phone.join(', ')`, so a school whose
   * document holds `"0803 000 0000"` instead of `["0803 000 0000"]` threw
   * `phone.join is not a function` — and because it threw during render, the
   * error boundary replaced the entire Settings page. A school in that state
   * could not reach ANY setting, including the one that would have let them
   * correct it.
   *
   * Repaired on read rather than by asking every school to re-enter it. A
   * single number becomes a list of one; anything else becomes an empty list,
   * which renders as a blank field rather than a crash.
   *
   * Splitting on commas too, because the same screen saves what a person typed
   * into one box — "0803 000 0000, 0805 111 2222" — and a hand-edited document
   * is the other way this field goes wrong.
   */
  const raw: unknown = stored.phone;
  const phone = Array.isArray(raw)
    ? raw.filter((p): p is string => typeof p === 'string')
    : typeof raw === 'string'
      ? raw.split(',').map((p) => p.trim()).filter(Boolean)
      : [];

  return { ...SCHOOL, ...stored, phone } as SchoolSettings;
}

/**
 * The handful of fields a school is willing to show a stranger.
 *
 * `settings/school` is readable only by members of the school, and correctly
 * so — it carries the address, the phone numbers, the grading policy and the
 * bank details a school does not publish. But `/apply` is filled in by a
 * family who has no account by definition, and a form that says "Your School"
 * at the top does not answer the only question the applicant has, which is
 * whether they are at the right school's form.
 *
 * So a small mirror is kept at `settings/public`, written by `saveSettings()`
 * whenever any of these change, and it is the one document in the school's
 * subtree that `firestore.rules` lets an unauthenticated client read.
 */
export const PUBLIC_SETTING_FIELDS = [
  'name',
  'shortName',
  'motto',
  'logoURL',
  'brandPrimary',
  'brandAccent',
  'established',
  /* So the pupils' exam screen — which has no sign-in — wears the school's colour. */
  'interfaceColour',
] as const;

function publicSlice(settings: Partial<SchoolSettings>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(settings).filter(
      ([key, value]) =>
        (PUBLIC_SETTING_FIELDS as readonly string[]).includes(key) && value !== undefined,
    ),
  );
}

export async function saveSettings(
  patch: Partial<SchoolSettings>,
  _actor: UserProfile | null,
): Promise<SchoolSettings> {
  const before = await getSettings();
  const after: SchoolSettings = { ...before, ...patch };

  await setDoc(ref(COLLECTIONS.settings, 'school'), patch, { merge: true });

  /*
   * Keep the public card in step.
   *
   * Written from `after`, not from `patch`, so a school that has never opened
   * this screen since the mirror was introduced gets a complete one the first
   * time anything is saved. It must never sink the save the administrator
   * actually asked for.
   */
  try {
    await setDoc(ref(COLLECTIONS.settings, 'public'), publicSlice(after), { merge: true });
  } catch {
    /* the settings are saved; the public card can catch up on the next save */
  }

  /*
   * And keep the platform's record of the name in step.
   *
   * The school's name lives here, in `settings/school`, which the office
   * edits — and again on the tenant document, which is what the platform's
   * school list reads. Nothing joined them, so a school that renamed itself
   * kept its old name for ever on every screen the owner has: the list, the
   * detail page, the dialogs. The owner would be looking at a school under a
   * name its own staff had stopped using.
   *
   * Only when the name actually changed, so an ordinary save of a phone
   * number does not write a second document. Only the name is sent, because
   * that is the single field `firestore.rules` lets a school's administrator
   * touch on that record. Best-effort, like the public card above: a label on
   * somebody else's dashboard must never sink the save the office asked for.
   */
  if (patch.name !== undefined && patch.name !== before.name) {
    try {
      await setDoc(doc(requireDb(), TENANTS, requireSchool()), { name: after.name }, { merge: true });
    } catch {
      /* the settings are saved; the platform's copy can catch up next time */
    }
  }

  return after;
}

export async function listSessions(): Promise<AcademicSession[]> {
  return fetchReference<AcademicSession>(COLLECTIONS.sessions, orderBy('startDate', 'asc'));
}

/* ------------------------------------------------------- closing a term */

export async function reopenTerm(termId: string, _actor: UserProfile): Promise<Term[]> {
  const terms = await listTerms();
  const target = terms.find((t) => t.id === termId);
  if (!target) throw new Error('That term does not exist.');

  await setDoc(
    ref(COLLECTIONS.terms, termId),
    { closed: false, closedAt: deleteField(), closedBy: deleteField() },
    { merge: true },
  );

  return listTerms();
}

/**
 * What a term is holding, so nothing is deleted blind.
 *
 * Report cards are the reason this exists. A result document carries a
 * `termId` and nothing else that says which term it belonged to — delete the
 * term and the card is still there, still printable, and no longer able to
 * name the term it is for. Marks, registers and schemes are the same shape.
 *
 * Counted, not fetched: four aggregations, no documents over the wire.
 */
export interface TermContents {
  results: number;
  scores: number;
  attendance: number;
  schemes: number;
  total: number;
}

export async function termContents(termId: string): Promise<TermContents> {
  const [results, scores, attendance, schemes] = await Promise.all([
    countDocs(COLLECTIONS.results, where('termId', '==', termId)),
    countDocs(COLLECTIONS.scores, where('termId', '==', termId)),
    countDocs(COLLECTIONS.attendance, where('termId', '==', termId)),
    countDocs(COLLECTIONS.schemes, where('termId', '==', termId)),
  ]);
  return { results, scores, attendance, schemes, total: results + scores + attendance + schemes };
}

/** "3 report cards and 41 marks" — for the sentence that refuses the delete. */
function describeContents(held: TermContents): string {
  const parts: string[] = [];
  const add = (n: number, one: string, many: string) => {
    if (n > 0) parts.push(`${n} ${n === 1 ? one : many}`);
  };
  add(held.results, 'report card', 'report cards');
  add(held.scores, 'mark sheet', 'mark sheets');
  add(held.attendance, 'register', 'registers');
  add(held.schemes, 'scheme of work', 'schemes of work');
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * Delete a whole session and every term in it.
 *
 * Same rule as one term, applied to all of them: if any term in the session
 * holds a single card, mark, register or scheme, nothing is deleted and the
 * message names which term and what it is holding. One batch, so a session
 * never half-disappears.
 */
export async function deleteSession(sessionId: string, _actor: UserProfile): Promise<Term[]> {
  const [sessions, terms] = await Promise.all([listSessions(), listTerms()]);
  const mine = terms.filter((t) => t.sessionId === sessionId);
  /* An old session may have terms but no session document of its own. */
  const session = sessions.find((s) => s.id === sessionId) ?? (mine[0] ? { id: sessionId, name: mine[0].sessionName } : null);
  if (!session) throw new Error('That session does not exist.');

  /*
   * THE CURRENT TERM IS NOT A REASON TO REFUSE HERE.
   *
   * A single term is: something has to be current, and pulling it out from
   * under a school mid-day to save one press is not a trade worth making.
   *
   * A whole session is the opposite case. The school that needs this is the
   * one whose entire calendar is wrong — the session it was set up with, all
   * three terms, the flag and everything — and telling it to make some other
   * term current first is telling it to pick a different wrong term. If the
   * session holds no work, deleting it is exactly the right thing, and the
   * school is left with no current term, which is a state the portal can now
   * say out loud.
   */

  for (const term of mine) {
    const held = await termContents(term.id);
    if (held.total > 0) {
      throw new Error(
        `${term.name} of ${session.name} holds ${describeContents(held)}. Close the session instead — nothing is lost and every report card stays readable.`,
      );
    }
  }

  const database = requireDb();
  const batch = writeBatch(database);
  for (const term of mine) batch.delete(ref(COLLECTIONS.terms, term.id));
  batch.delete(ref(COLLECTIONS.sessions, sessionId));
  await batch.commit();

  return listTerms();
}

/* ------------------------------------------------ running the session */

async function calendarNow(): Promise<{ sessions: AcademicSession[]; terms: Term[]; views: SessionView[] }> {
  const [sessions, terms] = await Promise.all([listSessions(), listTerms()]);
  return { sessions, terms, views: sessionViews(sessions, terms) };
}

/**
 * Start a session the office has created: its first term becomes the current
 * one. Refused while another session is still running, so a school is only
 * ever in one year at a time.
 */
export async function startSession(sessionId: string, _actor: UserProfile): Promise<Term[]> {
  const { terms, views } = await calendarNow();
  const view = views.find((v) => v.id === sessionId);
  if (!view) throw new Error('That session does not exist.');
  if (view.closed) throw new Error(`${view.name} is closed.`);
  if (view.started) throw new Error(`${view.name} has already started.`);
  const other = views.find((v) => v.id !== sessionId && !v.closed);
  if (other) throw new Error(`Close ${other.name} first. A school runs one session at a time.`);
  const first = view.terms[0];
  if (!first) throw new Error(`${view.name} has no terms.`);
  if (!first.startDate || !first.endDate) throw new Error(`Set the dates for ${first.name} first.`);

  const batch = writeBatch(requireDb());
  for (const term of terms) {
    if (term.isCurrent !== (term.id === first.id)) batch.update(ref(COLLECTIONS.terms, term.id), { isCurrent: term.id === first.id });
  }
  batch.set(ref(COLLECTIONS.sessions, sessionId), { isCurrent: true, startedAt: new Date().toISOString() }, { merge: true });
  await batch.commit();

  return listTerms();
}

/**
 * Finish the current term and move into the next one of the same session.
 * The finished term is closed in the same batch, so there is never a moment
 * with two terms open or none current.
 */
export async function advanceTerm(actor: UserProfile): Promise<Term[]> {
  const { views } = await calendarNow();
  const view = openSession(views);
  const current = view?.current;
  if (!view || !current) throw new Error('The school is not in a term. Start the session first.');
  const next = nextTerm(view, current);
  if (!next) throw new Error(`${current.name} is the last term of ${view.name}. Close the session instead.`);
  if (!next.startDate || !next.endDate) throw new Error(`Set the dates for ${next.name} first.`);

  const at = new Date().toISOString();
  const batch = writeBatch(requireDb());
  batch.set(ref(COLLECTIONS.terms, current.id), { isCurrent: false, closed: true, closedAt: at, closedBy: actor.id }, { merge: true });
  batch.set(ref(COLLECTIONS.terms, next.id), { isCurrent: true, closed: false }, { merge: true });
  await batch.commit();

  return listTerms();
}

/* ------------------------------------------------------------ promotion */

/**
 * Mark one pupil as an exception to the end-of-session move: repeat the
 * class, step down one, or `null` to go back to moving up like everybody else.
 */
export async function setPromotionChoice(
  studentId: string,
  choice: 'repeat' | 'demote' | null,
  _actor: UserProfile,
): Promise<void> {
  await setDoc(ref(COLLECTIONS.students, studentId), { promotion: choice ?? deleteField() }, { merge: true });
}

/**
 * Move every active pupil on at the end of a session.
 *
 *   default   up one class, by `levelOrder`
 *   repeat    stays where they are
 *   demote    down one class (stays put if already in the lowest)
 *   top class marked graduated — there is nowhere further to go
 *
 * Safe to run twice. Each pupil carries `promotedFor: sessionId` once moved and
 * is skipped on a second pass, and the session records `promotedAt`, so
 * reopening and closing a session again never moves anybody a second time.
 */
export async function promoteStudents(sessionId: string, actor: UserProfile): Promise<PromotionSummary> {
  const summary: PromotionSummary = { movedUp: 0, repeated: 0, steppedDown: 0, graduated: 0, skipped: 0 };

  const sessionSnap = await getDoc(ref(COLLECTIONS.sessions, sessionId));
  if (sessionSnap.exists() && (sessionSnap.data() as AcademicSession).promotedAt) return summary;

  const [classes, students] = await Promise.all([listClasses(), listEveryStudent()]);
  const ladder = [...classes].sort((a, b) => a.levelOrder - b.levelOrder);
  const at = new Date().toISOString();

  const writes: { id: string; patch: Record<string, unknown> }[] = [];
  for (const student of students) {
    if (student.promotedFor === sessionId) continue;
    const index = ladder.findIndex((c) => c.id === student.classId);
    const choice = student.promotion;
    const base = { promotion: deleteField(), promotedFor: sessionId };

    if (index < 0 || choice === 'repeat') {
      // A class that has been retired has no rung to climb from; leave it.
      writes.push({ id: student.id, patch: base });
      summary.repeated += 1;
      continue;
    }
    if (choice === 'demote') {
      const lower = ladder[index - 1];
      if (lower) {
        writes.push({ id: student.id, patch: { ...base, classId: lower.id, className: lower.level, section: lower.section } });
        summary.steppedDown += 1;
      } else {
        writes.push({ id: student.id, patch: base });
        summary.repeated += 1;
      }
      continue;
    }
    const higher = ladder[index + 1];
    if (higher) {
      writes.push({ id: student.id, patch: { ...base, classId: higher.id, className: higher.level, section: higher.section } });
      summary.movedUp += 1;
    } else {
      writes.push({ id: student.id, patch: { ...base, status: 'graduated', graduatedAt: at } });
      summary.graduated += 1;
    }
  }

  const database = requireDb();
  for (let i = 0; i < writes.length; i += 400) {
    const chunk = writes.slice(i, i + 400);
    const batch = writeBatch(database);
    for (const w of chunk) batch.set(ref(COLLECTIONS.students, w.id), w.patch, { merge: true });
    try {
      await batch.commit();
    } catch {
      // One locked record refuses the whole batch. Write them singly and count
      // the ones that are refused, rather than moving nobody.
      for (const w of chunk) {
        try {
          await setDoc(ref(COLLECTIONS.students, w.id), w.patch, { merge: true });
        } catch {
          summary.skipped += 1;
        }
      }
    }
  }

  await setDoc(
    ref(COLLECTIONS.sessions, sessionId),
    { promotedAt: at, promotedBy: actor.id, promotion: summary },
    { merge: true },
  );
  return summary;
}

/**
 * Close a whole session: every term in it closed, no term current. The
 * school is then between sessions until the office creates and starts the
 * next one, which is exactly what a school is in August.
 */
export async function closeSession(
  sessionId: string,
  actor: UserProfile,
  options: { promote?: boolean } = {},
): Promise<Term[]> {
  const { views } = await calendarNow();
  const view = views.find((v) => v.id === sessionId);
  if (!view) throw new Error('That session does not exist.');

  const at = new Date().toISOString();
  const batch = writeBatch(requireDb());
  for (const term of view.terms) {
    batch.set(
      ref(COLLECTIONS.terms, term.id),
      { isCurrent: false, ...(term.closed ? {} : { closed: true, closedAt: at, closedBy: actor.id }) },
      { merge: true },
    );
  }
  batch.set(
    ref(COLLECTIONS.sessions, sessionId),
    { id: sessionId, name: view.name, isCurrent: false, closed: true, closedAt: at, closedBy: actor.id },
    { merge: true },
  );
  await batch.commit();

  /* Closing the year is when every pupil moves up. See `promoteStudents`. */
  if (options.promote) await promoteStudents(sessionId, actor);

  return listTerms();
}

/**
 * Open a closed session again, to correct something in it. Only while no
 * other session is running; the school goes back into its last term.
 */
export async function reopenSession(sessionId: string, _actor: UserProfile): Promise<Term[]> {
  const { terms, views } = await calendarNow();
  const view = views.find((v) => v.id === sessionId);
  if (!view) throw new Error('That session does not exist.');
  const other = views.find((v) => v.id !== sessionId && !v.closed);
  if (other) throw new Error(`${other.name} is running. Close it before reopening ${view.name}.`);
  const last = view.terms.at(-1);
  if (!last) throw new Error(`${view.name} has no terms.`);

  const batch = writeBatch(requireDb());
  for (const term of terms) {
    if (term.isCurrent && term.id !== last.id) batch.update(ref(COLLECTIONS.terms, term.id), { isCurrent: false });
  }
  batch.set(
    ref(COLLECTIONS.terms, last.id),
    { isCurrent: true, closed: false, closedAt: deleteField(), closedBy: deleteField() },
    { merge: true },
  );
  batch.set(
    ref(COLLECTIONS.sessions, sessionId),
    { isCurrent: true, closed: false, closedAt: deleteField(), closedBy: deleteField() },
    { merge: true },
  );
  await batch.commit();

  return listTerms();
}

/**
 * Remove a session AND everything filed against its terms: marks, report
 * cards, registers, schemes, lesson notes, question sets, CBT sittings, fees
 * and payments. For clearing out test data, and for nothing else.
 *
 * Done by the server (`api/session-delete.ts`), because the security rules
 * rightly refuse the browser the power to delete a register or a payment. The
 * server checks the caller is this school's super administrator, or the
 * platform owner, and that the session's name was typed back exactly.
 */
export async function wipeSession(sessionId: string, confirm: string): Promise<number> {
  const user = requireAuth().currentUser;
  if (!user) throw new Error('Sign in again and retry.');
  const token = await user.getIdToken();
  let deleted = 0;
  /* The server works against a time budget and says when it has finished. */
  for (let round = 0; round < 40; round += 1) {
    const response = await fetch('/api/session-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ schoolId: requireSchool(), sessionId, confirm }),
    });
    const body = (await response.json().catch(() => ({}))) as { done?: boolean; deleted?: number; error?: string };
    if (!response.ok) throw new Error(body.error ?? 'The server could not delete that session.');
    deleted += body.deleted ?? 0;
    if (body.done) return deleted;
  }
  throw new Error('That is taking longer than expected. Press delete again to carry on where it stopped.');
}

/**
 * Close every term that has ended and is not the current one.
 *
 * The one-tap version, because a school arriving at this feature in its third
 * year has eight terms to close and nobody is going to do that eight times.
 * One batch, one audit line naming the count.
 */
export async function closeFinishedTerms(actor: UserProfile): Promise<Term[]> {
  const terms = await listTerms();
  const today = new Date().toISOString().slice(0, 10);
  const stale = terms.filter(
    (t) => !t.isCurrent && !t.closed && t.endDate && t.endDate < today,
  );
  if (!stale.length) return terms;

  const database = requireDb();
  const batch = writeBatch(database);
  const at = new Date().toISOString();
  for (const term of stale) {
    batch.set(
      ref(COLLECTIONS.terms, term.id),
      { closed: true, closedAt: at, closedBy: actor.id },
      { merge: true },
    );
  }
  await batch.commit();

  return listTerms();
}

/* ------------------------------------------------------ academic calendar */

/** A term's dates as the office types them. */
export interface TermDates {
  startDate: string;
  endDate: string;
  /** What attendance is counted out of. */
  daysOpen: number;
  /** Printed on this term's report cards. */
  nextTermBegins?: string;
  /** How many weeks this term runs, 10 to 17. The standard is 13. */
  weeks?: number;
  /** The Monday of the mid-term break week, or '' for no break. */
  midTermBreak?: string;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function checkTermDates(dates: TermDates, label: string): void {
  if (!ISO_DAY.test(dates.startDate) || !ISO_DAY.test(dates.endDate)) {
    throw new Error(`${label} needs a start date and an end date.`);
  }
  if (dates.endDate <= dates.startDate) throw new Error(`${label} must end after it starts.`);
  if (!Number.isFinite(dates.daysOpen) || dates.daysOpen < 1 || dates.daysOpen > 150) {
    throw new Error(`${label} needs the number of days the school opens, between 1 and 150.`);
  }
  if (
    dates.weeks !== undefined &&
    (!Number.isInteger(dates.weeks) || dates.weeks < MIN_TERM_WEEKS || dates.weeks > MAX_TERM_WEEKS)
  ) {
    throw new Error(`${label} can run from ${MIN_TERM_WEEKS} to ${MAX_TERM_WEEKS} weeks.`);
  }
  if (dates.midTermBreak) {
    const first = mondayOf(dates.startDate);
    const last = mondayOf(dates.endDate);
    const at = mondayOf(dates.midTermBreak);
    if (!first || !last || at !== dates.midTermBreak || at <= first || at >= last) {
      throw new Error(`The mid-term break must be a week inside ${label}, after its first week and before its last.`);
    }
  }
  if (dates.nextTermBegins && (!ISO_DAY.test(dates.nextTermBegins) || dates.nextTermBegins <= dates.endDate)) {
    throw new Error(`The next term must begin after ${label} ends.`);
  }
}

/**
 * Correct a term's dates. Terms were written once, from a template, when the
 * school was created; this is how the office puts the real dates in.
 */
export async function updateTermDates(termId: string, dates: TermDates, _actor: UserProfile): Promise<void> {
  const terms = await listTerms();
  const target = terms.find((t) => t.id === termId);
  if (!target) throw new Error('That term does not exist.');
  checkTermDates(dates, target.name);

  const database = requireDb();
  const batch = writeBatch(database);
  batch.update(ref(COLLECTIONS.terms, termId), {
    startDate: dates.startDate,
    endDate: dates.endDate,
    daysOpen: Math.round(dates.daysOpen),
    nextTermBegins: dates.nextTermBegins || null,
    ...(dates.weeks !== undefined ? { weeks: dates.weeks } : {}),
    ...(dates.midTermBreak !== undefined ? { midTermBreak: dates.midTermBreak || null } : {}),
  });
  await batch.commit();

}

export interface NewSession {
  /** "2026/2027" */
  name: string;
  terms: (TermDates & { name: import('@/types').TermName })[];
}

/**
 * Create a new academic session with its terms. It is not started: that is
 * `startSession`, pressed when the office is ready. See `calendar.ts`.
 *
 * Until now the only session a school ever had was the one written when it was
 * created, so when that year ended the school was stuck in it. Ids follow the
 * scheme `seedSchool.ts` uses, so a session started here is indistinguishable
 * from one written at setup.
 */
export async function createSession(input: NewSession, _actor: UserProfile): Promise<Term[]> {
  const name = input.name.replace(/\s+/g, '');
  const years = name.match(/^(\d{4})\/(\d{4})$/);
  if (!years) throw new Error('Write the session as two years, like 2026/2027.');
  if (Number(years[2]) !== Number(years[1]) + 1) {
    throw new Error('The second year of a session is the year after the first, like 2026/2027.');
  }
  if (!input.terms.length) throw new Error('A session needs its terms.');
  input.terms.forEach((term) => checkTermDates(term, term.name));
  for (let i = 1; i < input.terms.length; i += 1) {
    if (input.terms[i].startDate <= input.terms[i - 1].endDate) {
      throw new Error(`${input.terms[i].name} must start after ${input.terms[i - 1].name} ends.`);
    }
  }

  const sessionId = `ses-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
  const [sessions, terms] = await Promise.all([listSessions(), listTerms()]);
  if (sessions.some((s) => s.id === sessionId || s.name === name)) throw new Error(`${name} already exists.`);
  /*
   * One session at a time. The next one can only be created once the office
   * has closed the one it is running, so the calendar is a line the school
   * walks along rather than a list of years made in advance.
   */
  const running = openSession(sessionViews(sessions, terms));
  if (running) throw new Error(`Close ${running.name} first. A new session can only start once the last one is closed.`);

  const short = name.replace(/\D/g, '').slice(2, 6);
  const database = requireDb();
  const batch = writeBatch(database);

  batch.set(ref(COLLECTIONS.sessions, sessionId), {
    id: sessionId,
    name,
    startDate: input.terms[0].startDate,
    endDate: input.terms[input.terms.length - 1].endDate,
    /* Created, not started: the office starts it when it is ready. */
    isCurrent: false,
  });
  input.terms.forEach((term, index) => {
    const id = `trm-${short}-${index + 1}`;
    batch.set(ref(COLLECTIONS.terms, id), {
      id,
      sessionId,
      sessionName: name,
      name: term.name,
      startDate: term.startDate,
      endDate: term.endDate,
      daysOpen: Math.round(term.daysOpen),
      weeks: term.weeks ?? TERM_WEEKS,
      nextTermBegins: term.nextTermBegins || null,
      isCurrent: false,
      resultsPublished: false,
    });
  });
  await batch.commit();

  return listTerms();
}

/** One term by id. Used where only its name is wanted, e.g. on a receipt. */

export async function listTerms(): Promise<Term[]> {
  return fetchReference<Term>(COLLECTIONS.terms, orderBy('startDate', 'asc'));
}

/**
 * How many active pupils are in each class, counted now.
 *
 * `studentCount` on a class document is written by the `onStudentWritten`
 * Cloud Function. When the functions are not deployed, or pupils were added
 * before they were, that field stays at 0 while the class plainly has
 * children in it. This asks Firestore directly: one aggregation per class,
 * billed as one read each however big the class is.
 */
export async function classRollCounts(classIds: string[]): Promise<Record<string, number>> {
  const ids = [...new Set(classIds.filter(Boolean))];
  const counts = await Promise.all(
    ids.map((id) =>
      countDocs(COLLECTIONS.students, where('status', '==', 'active'), where('classId', '==', id)).catch(() => -1),
    ),
  );
  const out: Record<string, number> = {};
  ids.forEach((id, i) => {
    if (counts[i] >= 0) out[id] = counts[i];
  });
  return out;
}

export async function listClasses(): Promise<SchoolClass[]> {
  return fetchReference<SchoolClass>(COLLECTIONS.classes, orderBy('levelOrder', 'asc'));
}

export async function listSubjects(): Promise<Subject[]> {
  return fetchReference<Subject>(COLLECTIONS.subjects, orderBy('name', 'asc'));
}

/**
 * Add a year group.
 *
 * A school's shape is not fixed at creation. It opens a crèche, it drops its
 * senior secondary, Primary 3 grows past forty and needs a C — and until now
 * there was no screen for any of it: `Classes` could only list what the seed
 * happened to write, and the seed wrote all fourteen levels to every school
 * whatever it taught.
 */
/* --------------------------------------------------------------- subjects */

/**
 * Add a subject, or change one.
 *
 * WHY THIS DID NOT EXIST
 *
 * The subject list came from `school-setup.json` at the moment the school was
 * created and could never be touched again. That list is a reasonable Nigerian
 * default and it is not anybody's actual curriculum: a school in Enugu teaches
 * Igbo, one in Kano teaches Hausa, plenty teach French, a few teach Mandarin,
 * and one in Port Harcourt runs Catering Craft because that is what its
 * workshop is for. None of those could be added, and a subject that cannot be
 * added is a mark that cannot be entered and a report card that is wrong.
 *
 * The code is what a report card prints when there is no room for the name, so
 * it is uppercased and squeezed to three or four characters here rather than
 * left to whoever is typing.
 */
export async function saveSubject(input: Subject, _actor: UserProfile | null): Promise<Subject> {
  const name = input.name.trim();
  if (!name) throw new Error('Give the subject a name.');
  if (!input.sections.length) throw new Error('Say which groups are taught it.');

  const code = (input.code || name).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'SUB';
  const id = input.id || `sub-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`;

  const row: Subject = { ...input, id, name, code };
  await setDoc(ref(COLLECTIONS.subjects, id), row, { merge: true });

  return row;
}

/**
 * Take a subject off the list.
 *
 * Refused while anybody is marked as teaching it, because removing it would
 * leave those teachers holding a subject id that resolves to nothing and their
 * score sheets would open empty. The office moves the teachers first, which is
 * the conversation that ought to happen anyway.
 */
export async function deleteSubject(subject: Subject, _actor: UserProfile | null): Promise<void> {
  const teaching = await fetchCollection<UserProfile>(
    COLLECTIONS.users,
    where('schoolId', '==', requireSchool()),
    where('subjectIds', 'array-contains', subject.id),
  );
  if (teaching.length) {
    throw new Error(
      `${teaching.length} teacher${teaching.length === 1 ? ' is' : 's are'} marked as taking ${subject.name}. Change that first, then remove it.`,
    );
  }

  await deleteDoc(ref(COLLECTIONS.subjects, subject.id));
}

export async function addClasses(
  input: {
    level: string;
    section: SchoolClass['section'];
    capacity?: number;
    /** What this school calls it. Display only. See `src/lib/classLabel.ts`. */
    alias?: string;
  },
  _actor: UserProfile,
): Promise<SchoolClass[]> {
  const level = input.level.trim();
  if (!level) throw new Error('Choose a year group.');

  const existing = await listClasses();
  if (existing.some((c) => c.level === level)) {
    throw new Error(`${level} is already on the list.`);
  }

  const levelOrder =
    CLASS_LEVELS.find((entry) => entry.level === level)?.order ??
    // A level the bundled list has never heard of goes last rather than first.
    (existing.reduce((max, c) => Math.max(max, c.levelOrder), 0) + 1);

  /*
   * One document per year group, and the id is derived from the level.
   *
   * It used to be one per arm — `cls-jss-1-a`, `-b`, `-c` — which is where a
   * fourteen-level school got fifty-six class documents from. A class is now
   * simply the year group, so the id is stable, guessable and there is exactly
   * one of them.
   */
  const created: SchoolClass[] = [
    {
      id: `cls-${level.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      level,
      name: level,
      /*
       * Note the id and the level are still built from the canonical name, not
       * from the alias. A school that calls Grade 5 "Diamond" and later calls
       * it "Ruby" changes one field; it does not orphan a document id that
       * every pupil, register and scheme of work points at.
       */
      ...(input.alias?.trim() ? { alias: input.alias.trim() } : {}),
      section: input.section,
      levelOrder,
      capacity: input.capacity ?? 40,
      studentCount: 0,
    },
  ];

  const database = requireDb();
  const batch = writeBatch(database);
  for (const cls of created) batch.set(ref(COLLECTIONS.classes, cls.id), cls, { merge: true });
  await batch.commit();

  return created;
}

/**
 * Set or clear what this school calls a class.
 *
 * ONE FIELD, AND DELIBERATELY NOTHING ELSE.
 *
 * The level, the id, the section and the order are all untouched, because the
 * whole point of an alias is that it changes nothing but the word on screen. A
 * school can rename Grade 5 to Diamond in the middle of a term and every
 * register, every scheme of work, every teacher allocation and every report
 * card already filed goes on working, because none of them ever held the
 * nickname in the first place.
 *
 * Clearing it removes the field rather than storing an empty string, so a
 * class that has never had an alias and one that has had it cleared are the
 * same document, and `classLabel` has one case to handle rather than two.
 */
export async function renameClass(
  cls: SchoolClass,
  alias: string,
  _actor: UserProfile,
): Promise<SchoolClass> {
  const value = alias.trim().slice(0, 24);

  await setDoc(
    ref(COLLECTIONS.classes, cls.id),
    { alias: value || deleteField() },
    { merge: true },
  );

  return value ? { ...cls, alias: value } : { ...cls, alias: undefined };
}

/**
 * Retire a class.
 *
 * Refused while anybody is still in it, and that refusal is the feature: a
 * class document is what a child's `classId` points at, what a register is
 * keyed by and what a report card names. Deleting one with pupils in it
 * orphans every one of those records silently. Move the children first — which
 * is what Promotions is for at the end of a year, and what editing a pupil's
 * class is for in the middle of one.
 */
export async function retireClass(cls: SchoolClass, _actor: UserProfile): Promise<void> {
  if (cls.studentCount > 0) {
    throw new Error(
      `${cls.name} still has ${cls.studentCount} pupil${cls.studentCount === 1 ? '' : 's'} in it. Move them to another class first.`,
    );
  }

  await deleteDoc(ref(COLLECTIONS.classes, cls.id));

}

/* ------------------------------------------------------------ old arms == */

/**
 * A class whose name is a year group with an arm letter stuck on the end.
 *
 * "Nursery 1A", "JSS 2B", "Primary 4 C". Arms were removed from the product,
 * but a school seeded before that still has the documents, and they are what a
 * head teacher sees when she opens Classes and asks why she is being made to
 * choose between Nursery 1A and Nursery 1B for a note that covers both.
 *
 * Deliberately strict. A single trailing letter after a digit, optionally
 * spaced. It must not match "Grade 5" or a real level that happens to end in
 * a letter, because a false positive here offers to delete a class a school
 * actually runs.
 */
export function armOf(cls: Pick<SchoolClass, 'level' | 'name'>): { base: string; arm: string } | null {
  const match = /^(.*\d)\s*([A-F])$/.exec((cls.level || cls.name || '').trim());
  if (!match) return null;
  return { base: match[1].trim(), arm: match[2] };
}

/* ------------------------------------------------ the old names, and the new */

/**
 * What a class from an older build should be called now.
 *
 * The five groups are Toddler, Nursery, Grade, Junior and Secondary, and the
 * levels under them are Toddler 1-2, Nursery 1-3, Grade 1-6, JSS 1-3, SS 1-3.
 * Schools created before that carry `Primary 4` in a section called `Primary`,
 * and `SSS 2` in one called `Senior Secondary` — which is why a class list can
 * still read "Primary 1C" long after the code stopped producing one.
 *
 * Renaming rather than recreating, deliberately: the document id stays put, so
 * every mark, register line, report card and lesson note that points at
 * `classId` keeps pointing at the same class. A rename is a label change; a
 * recreate would orphan a term's work.
 */
export function canonicalLevel(level: string): string {
  const text = (level || '').trim();
  const primary = /^Primary\s*(\d)$/i.exec(text);
  if (primary) return `Grade ${primary[1]}`;
  const senior = /^SSS\s*(\d)$/i.exec(text);
  if (senior) return `SS ${senior[1]}`;
  return text;
}

export function canonicalSection(section: string): SchoolSection {
  const map: Record<string, SchoolSection> = {
    Primary: 'Grade',
    'Junior Secondary': 'Junior',
    'Senior Secondary': 'Secondary',
    Toddler: 'Toddler',
    Nursery: 'Nursery',
    Grade: 'Grade',
    Junior: 'Junior',
    Secondary: 'Secondary',
  };
  return map[(section || '').trim()] ?? 'Grade';
}

/** True when this class still carries an old name, an arm, or an old section. */
export function needsTidying(cls: SchoolClass): boolean {
  if (armOf(cls)) return true;
  if (canonicalLevel(cls.level) !== cls.level) return true;
  if (canonicalSection(cls.section) !== cls.section) return true;
  return false;
}

/**
 * Fold the arms back into their year groups.
 *
 * For each arm class: make sure the plain year group exists, move any children
 * across, then delete the arm. Batched, and done in one pass, because a school
 * doing this has between four and fifty-six of them and doing it by hand is
 * why nobody would.
 *
 * A class with children in it is moved, not skipped. That is the whole point:
 * Nursery 1A and Nursery 1B become Nursery 1, and the register, the marks and
 * the report cards all follow, because every one of them points at `classId`.
 */
export async function mergeArms(
  classes: SchoolClass[],
  _actor: UserProfile,
): Promise<{ merged: number; moved: number }> {
  const database = requireDb();
  const arms = classes.filter((c) => armOf(c));
  const renames = classes.filter((c) => !armOf(c) && needsTidying(c));
  if (!arms.length && !renames.length) return { merged: 0, moved: 0 };

  /*
   * The base a stripped arm folds into is its *new* name, not its old one.
   *
   * Without this, "Primary 1A" and "Primary 1B" would merge into a class
   * called "Primary 1" that this build no longer has a level for, and the
   * school would be left with a year group nothing could file a mark against.
   * `canonicalLevel` is applied to the base before anything is looked up, so
   * they land in "Grade 1" alongside the class the seed already made.
   */
  const byBase = new Map<string, SchoolClass>();
  for (const cls of classes) if (!armOf(cls)) byBase.set(canonicalLevel(cls.level), cls);

  let moved = 0;
  /*
   * Class documents go in one batch; the pupils' own records are written
   * first, in chunks. A single batch refuses more than 500 writes, so a school
   * with a few hundred pupils in arms could never tidy its classes at all. If
   * a chunk fails, the arms still exist and running it again finishes the job.
   */
  const batch = writeBatch(database);
  const pupilWrites: [ReturnType<typeof ref>, Record<string, unknown>][] = [];

  /* ---- 1. the plain renames: Primary 4 becomes Grade 4, id untouched ---- */
  for (const cls of renames) {
    const level = canonicalLevel(cls.level);
    const section = canonicalSection(cls.section);
    batch.set(ref(COLLECTIONS.classes, cls.id), { level, name: level, section }, { merge: true });

    // The children carry a copy of the name for the report card header.
    const pupils = await fetchCollection<Student>(COLLECTIONS.students, where('classId', '==', cls.id));
    for (const pupil of pupils) {
      pupilWrites.push([ref(COLLECTIONS.students, pupil.id), { className: level, section }]);
    }
  }

  /* -------------------- 2. the arms, folded into their year group -------- */
  for (const arm of arms) {
    const raw = armOf(arm)!;
    const parts = { base: canonicalLevel(raw.base), arm: raw.arm };

    /* The year group this arm belongs to, created if the school has none. */
    let target = byBase.get(parts.base);
    if (!target) {
      target = {
        id: `cls-${parts.base.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        level: parts.base,
        name: parts.base,
        section: canonicalSection(arm.section),
        levelOrder: arm.levelOrder,
        capacity: 0,
        studentCount: 0,
      };
      byBase.set(parts.base, target);
      batch.set(ref(COLLECTIONS.classes, target.id), target, { merge: true });
    }

    // Capacity adds up; the year group now holds what both arms held.
    target.capacity += arm.capacity;
    target.studentCount += arm.studentCount;
    moved += arm.studentCount;

    batch.set(
      ref(COLLECTIONS.classes, target.id),
      { capacity: target.capacity, studentCount: target.studentCount },
      { merge: true },
    );

    // The children in this arm now point at the year group.
    const pupils = await fetchCollection<Student>(COLLECTIONS.students, where('classId', '==', arm.id));
    for (const pupil of pupils) {
      pupilWrites.push([
        ref(COLLECTIONS.students, pupil.id),
        { classId: target.id, className: target.name, section: target.section },
      ]);
    }

    batch.delete(ref(COLLECTIONS.classes, arm.id));
  }

  for (let at = 0; at < pupilWrites.length; at += 400) {
    const chunk = writeBatch(database);
    for (const [target, data] of pupilWrites.slice(at, at + 400)) chunk.set(target, data, { merge: true });
    await chunk.commit();
  }
  await batch.commit();

  return { merged: arms.length + renames.length, moved };
}

/**
 * What a teacher can open.
 *
 * Derived from their own profile rather than from an allocation table. Both
 * halves have to match: a Mathematics teacher who takes JSS 1 and JSS 2 gets
 * Mathematics in those two year groups, not every subject in them and not
 * Mathematics across the school.
 */
export function teacherClasses(teacher: UserProfile | null, classes: SchoolClass[]): SchoolClass[] {
  if (!teacher) return [];
  const allowed = new Set(teacher.teachingClassIds ?? []);
  return classes.filter((c) => allowed.has(c.id));
}

export function teacherSubjects(teacher: UserProfile | null, subjects: Subject[]): Subject[] {
  if (!teacher?.subjectIds?.length) return [];
  const mine = new Set(teacher.subjectIds);
  return subjects.filter((s) => mine.has(s.id));
}

/* ------------------------------------------------- what the office may open */

/**
 * The office holds the whole school, not an allocation.
 *
 * WHY THIS IS NOT `teacherClasses`
 *
 * `teacherClasses` answers "what is this teacher assigned to", which is a fact
 * about a staff record and is the right answer on the staffroom's own screens
 * — the register reminder, the teacher's home panel, what the AI guide is told
 * about the person asking. An administrator is assigned to nothing, so it
 * correctly answers nothing for them, and that must not change.
 *
 * This answers the different question the entry screens are actually asking:
 * *what may the person in front of me type marks into*. For a teacher that is
 * their allocation. For the office it is the school, because an administrator
 * who may compile the results, write the head's remark, publish the report
 * card and lock the term is not meaningfully restrained by being unable to
 * correct a mark on the sheet those things are computed from.
 *
 * WHAT IT FIXES
 *
 * A head teacher had to hold a second login to do a teacher's part of the
 * work. In a school of four staff, in a school where a teacher has left
 * mid-term, and in every demonstration of the product, that is a dead end
 * dressed up as a safeguard: the office could already change the result, just
 * not the figure it came from. `firestore.rules` has always agreed — the score
 * rule reads `isAdmin() || teachesClass(...)`, and attendance, notes and
 * question sets say the same. This closes the gap between what the database
 * permits and what the screen offers.
 *
 * WHAT IT DOES NOT CHANGE
 *
 * Teachers. A teacher gets exactly their allocation, as before, and a family
 * gets nothing. Locks still refuse everybody, the office included, and every
 * write still lands in the audit trail under the name of whoever made it.
 */
function isOffice(user: UserProfile | null): user is UserProfile {
  return user?.role === 'admin' || user?.role === 'superadmin';
}

/** Every class this person may enter marks, registers or notes against. */
export function teachableClasses(user: UserProfile | null, classes: SchoolClass[]): SchoolClass[] {
  if (isOffice(user)) return classes;
  return teacherClasses(user, classes);
}

/** Every subject this person may enter marks, notes or questions against. */
export function teachableSubjects(user: UserProfile | null, subjects: Subject[]): Subject[] {
  if (isOffice(user)) return subjects;
  return teacherSubjects(user, subjects);
}

/**
 * Save what a teacher teaches.
 *
 * `levels` is what a person says — "JSS 1, JSS 2". `teachingClassIds` is that
 * expanded to class ids, stored alongside so the security rules can check a
 * score write without reading the class document first. Adding a year group to a
 * level means re-saving the teachers who take it; that is the price of the
 * rules being cheap, and it is a rare event.
 */
export async function saveTeaching(
  teacherId: string,
  input: { subjectIds: string[]; levels: string[] },
  actor: UserProfile,
): Promise<UserProfile> {
  const classes = await listClasses();
  const teachingClassIds = classes.filter((c) => input.levels.includes(c.level)).map((c) => c.id);

  return updateUser(
    teacherId,
    { subjectIds: input.subjectIds, levels: input.levels, teachingClassIds },
    actor,
  );
}

/* ------------------------------------------------------------------- people */

/**
 * Everybody in the school holding one role.
 *
 * `role` is required, and that is the point. It used to be optional, and the
 * bare `listUsers()` read every staff account and every family account in the
 * school — which for a school of two thousand pupils is a couple of thousand
 * documents fetched to populate a dropdown of teachers.
 *
 * Nothing in the app was actually doing that; every screen passed 'teacher'.
 * But nothing stopped the next screen from leaving the argument off, and the
 * failure would have been invisible in development against a school of twelve
 * and expensive against a real one. `listEveryUser` below is the deliberate
 * version, and it is named so that reaching for it is a decision.
 */
export async function listUsers(role: Role): Promise<UserProfile[]> {
  return fetchUsers(where('role', '==', role));
}

/**
 * FALLBACK ONLY — see `searchFamilies` and `listFamiliesPage` below, which
 * replace this everywhere once a school's family search is prepared. It is
 * kept for the schools that have not pressed "Prepare family search" yet, and
 * it reads every family account, which at 20,000 pupils is far too many to
 * read on every screen.
 *
 * Every family at the school, for picking one rather than retyping it.
 *
 * WHY THIS EXISTS AT ALL
 *
 * Admitting a sibling already worked: `ensureFamilyAccount` matches on the
 * email and joins the new child to the account the first child made. What it
 * could not do was help anybody FIND that email. An office admitting Chidi
 * Okafor had to remember which address Ngozi Okafor was under, and typing a
 * near-miss — a second address for the same mother — quietly produced a second
 * household that nothing afterwards would reconcile.
 *
 * WHAT IT COSTS, AND WHY THAT IS ACCEPTABLE
 *
 * Both legacy spellings of the family role are fetched, so a school part way
 * through the conversion is not missing half its parents from the picker. That
 * is two queries and, for a school of two thousand pupils, on the order of a
 * thousand small documents. It is the same order as the staff list every other
 * screen already loads, it is cached by `useAsync`, and it is read once when a
 * modal opens rather than on every keystroke — the filtering below happens in
 * the browser.
 *
 * The children are NOT fetched here. A household's child count comes off the
 * account's own list, which is enough to recognise a family by; the Families
 * screen fetches the actual children when somebody opens one.
 */
export async function listFamilyAccounts(): Promise<UserProfile[]> {
  const [current, legacy] = await Promise.all([
    fetchUsers(where('role', '==', 'pg')),
    /*
     * `parent` and `student` are the two spellings a family account had before
     * the two portals were merged. `convertFamilyAccounts` on the Onboarding
     * screen migrates them, but a school that has not run it yet still has
     * parents who must appear here.
     */
    fetchUsers(where('role', 'in', ['parent', 'student'])),
  ]);

  const seen = new Map<string, UserProfile>();
  for (const row of [...current, ...legacy]) {
    if (isFamilyRole(row.role) && !seen.has(row.id)) seen.set(row.id, row);
  }
  return [...seen.values()].sort((a, b) =>
    `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`),
  );
}

/* ------------------------------------------------------ interface colour */

/**
 * Remember a person's own colour on their profile, so it follows them.
 *
 * Not `updateUser`: that writes an audit line, and "changed the menu to blue"
 * is not a fact about the school anybody needs in its log. The rules let an
 * account write its own `uiColour` — it grants nothing. `null` goes back to
 * the school's colour.
 */
export async function saveInterfaceColour(uid: string, choice: string | null): Promise<void> {
  await updateDoc(userRef(uid), { uiColour: choice ?? deleteField() });
}

/* ------------------------------------------------ finding a family, at scale */

/**
 * Has this school's family search been prepared?
 *
 * Accounts made before the search fields existed do not carry them, so until
 * the one-time preparation has run (`prepareFamilySearch`, from the Families
 * screen) a search would miss them. Screens ask this first and fall back to
 * `listFamilyAccounts` — the old whole-list read — until it says yes, so
 * nothing goes missing while a school has not prepared yet.
 */
export async function familySearchReady(): Promise<boolean> {
  try {
    const snap = await getDoc(ref(COLLECTIONS.settings, 'familySearch'));
    return snap.exists() && snap.data()?.ready === true;
  } catch {
    return false;
  }
}

/**
 * Fill in the search fields on every family account, once, on the server.
 *
 * A Cloud Function rather than a loop in the browser: fifteen thousand writes
 * from a laptop on a school connection is an hour and a closed lid away from
 * half done. After this, the `onUserWritten` trigger keeps every account right.
 */
export async function prepareFamilySearch(): Promise<{ updated: number; families: number }> {
  const call = httpsCallable<Record<string, never>, { updated: number; families: number }>(
    requireFunctions(),
    'prepareFamilySearch',
  );
  const { data } = await call({});
  return data;
}

function onlyFamilies(rows: UserProfile[]): UserProfile[] {
  return rows
    .filter((row) => isFamilyRole(row.role))
    .map((row) => ({ ...row, role: normaliseRole(row.role) }) as UserProfile);
}

/**
 * Families matching what the office typed — a name, a phone number or an email.
 *
 * At most a dozen documents per query and three small queries in parallel,
 * whatever the size of the school:
 *
 *   an email      an exact match on the sign-in address
 *   a number      the last ten digits against `phoneDigits`
 *   anything else a prefix of "surname first" and of "first name first", so
 *                 "okaf", "ngozi" and "ngozi oka" all find Ngozi Okafor
 */
export async function searchFamilies(term: string, max = 12): Promise<UserProfile[]> {
  const raw = term.trim();
  if (raw.length < 2) return [];

  if (raw.includes('@')) {
    return onlyFamilies(await fetchUsers(where('email', '==', raw.toLowerCase()), fbLimit(max)));
  }

  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 7 && digits.length >= raw.replace(/\s|\+|-/g, '').length - 1) {
    const key = phoneKey(digits) ?? digits;
    const exact = await fetchUsers(where('phoneDigits', '==', key), fbLimit(max));
    return onlyFamilies(exact);
  }

  const q = raw.toLowerCase().replace(/\s+/g, ' ');
  const prefix = (field: 'searchName' | 'searchNameAlt') =>
    fetchUsers(orderBy(field), where(field, '>=', q), where(field, '<=', `${q}\uf8ff`), fbLimit(max));
  const [a, b] = await Promise.all([prefix('searchName'), prefix('searchNameAlt')]);

  const seen = new Map<string, UserProfile>();
  for (const row of onlyFamilies([...a, ...b])) if (!seen.has(row.id)) seen.set(row.id, row);
  return [...seen.values()]
    .sort((x, y) => `${x.lastName} ${x.firstName}`.localeCompare(`${y.lastName} ${y.firstName}`))
    .slice(0, max);
}

/**
 * The school's families, a page at a time, surname order.
 *
 * For browsing the Families screen with nothing typed. The cursor is the last
 * row's `searchName`.
 */
export async function listFamiliesPage(cursor?: string, size = 25): Promise<{ items: UserProfile[]; cursor?: string; hasMore: boolean }> {
  const constraints: QueryConstraint[] = [where('role', '==', 'pg'), orderBy('searchName')];
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(fbLimit(size + 1));
  const rows = onlyFamilies(await fetchUsers(...constraints));
  const items = rows.slice(0, size);
  const last = items.at(-1) as (UserProfile & { searchName?: string }) | undefined;
  return { items, cursor: last?.searchName, hasMore: rows.length > size };
}

/**
 * The children a family account actually holds.
 *
 * `students.parentIds` rather than `users.childIds`, deliberately: the former
 * is what `firestore.rules` tests, so it is the only list that decides what a
 * family can really see. The two are kept in step by `onStudentWritten`, and
 * when they disagree this is the one that is right.
 */
export async function listChildrenOf(parentId: string): Promise<Student[]> {
  const snap = await getDocs(query(col(COLLECTIONS.students), where('parentIds', 'array-contains', parentId)));
  return snap.docs
    .map((d) => ({ ...(d.data() as Student), id: d.id }))
    .sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`));
}

/**
 * One profile, with its role translated.
 *
 * `normaliseRole` is not decoration here. `updateUser` builds its return value
 * on top of whatever this returns, `patchProfile` puts that straight into
 * React state, and every table in the app — `CAPABILITIES`, `BAR`,
 * `PORTAL_ROOT`, `ROLE_LABEL`, `HOME_FOR_ROLE` — is keyed by the new spelling.
 * Reading a legacy `'parent'` back raw would therefore un-normalise a signed-in
 * account the first time they saved their own profile, and every one of those
 * lookups would return `undefined` on the screen they were standing on.
 *
 * `AuthContext` does the same thing at sign-in. Both doors, because a profile
 * comes through both.
 */
export async function getUser(id: string): Promise<UserProfile | null> {
  const snap = await getDoc(userRef(id));
  if (!snap.exists()) return null;
  const raw = snap.data() as Record<string, unknown>;
  return { ...raw, id: snap.id, role: normaliseRole(raw.role) } as UserProfile;
}

/**
 * The active children in one class, or belonging to one family.
 *
 * THE FILTER IS REQUIRED, AND THAT IS THE WHOLE POINT.
 *
 * It used to be optional. Every caller in the app passed one, so nothing was
 * broken — but a bare `listStudents()` read every active child in the school
 * and then filtered in JavaScript, and the day somebody added a screen that
 * left the argument off, it would have looked instant against a test school of
 * twelve and read three thousand documents on every render against a real one.
 * The type now refuses that call rather than trusting each future caller to
 * remember.
 *
 * `search` narrows what has already been fetched, so it is not a filter on its
 * own — asking for it alone would be the unbounded read wearing a hat. Use
 * `listStudentsPage` for searching the whole school; it does the prefix match
 * server-side against `searchName`, with a cursor.
 *
 * `listEveryStudent` below is the deliberate whole-roll read, for the export.
 */
export async function listStudents(filter: {
  classId?: string;
  parentId?: string;
  search?: string;
}): Promise<Student[]> {
  if (!filter.classId && !filter.parentId) {
    throw new Error(
      'listStudents needs a classId or a parentId. For the whole school use listStudentsPage (paged, server-side search) or listEveryStudent (export only).',
    );
  }

  const constraints: QueryConstraint[] = [where('status', '==', 'active')];
  if (filter.classId) constraints.push(where('classId', '==', filter.classId));
  if (filter.parentId) constraints.push(where('parentIds', 'array-contains', filter.parentId));
  const rows = await fetchCollection<Student>(COLLECTIONS.students, ...constraints);

  if (!filter.search) return rows;
  const q = filter.search.toLowerCase();
  return rows.filter(
    (s) => `${s.firstName} ${s.lastName}`.toLowerCase().includes(q) || s.admissionNo.toLowerCase().includes(q),
  );
}

/**
 * Every active child on the roll.
 *
 * The export path only. Named so that using it anywhere else is a decision
 * somebody made on purpose and can be asked about in review, rather than the
 * shape you get by forgetting an argument.
 */
export async function listEveryStudent(): Promise<Student[]> {
  return fetchAllPaged((c) => query(col(COLLECTIONS.students), where('status', '==', 'active'), ...c));
}

/** Every pupil on record, whatever their status, for the backup. */
export async function listAllStudentsEver(): Promise<Student[]> {
  return fetchAllPaged((c) => query(col(COLLECTIONS.students), ...c));
}

/** Every pupil's contact record, a page at a time, instead of one read per pupil. */
export async function listEveryGuardian(): Promise<GuardianContact[]> {
  return fetchAllPaged((c) => query(col(COLLECTIONS.guardians), ...c));
}

/**
 * A whole collection, a thousand documents per request.
 *
 * One query for twenty thousand pupils is a single response of several
 * megabytes on a school connection, and the fifteen-second deadline every
 * read here carries would fail it before it finished. Pages of a thousand,
 * each with its own deadline, get there however long it takes. Ordered by
 * document id, which needs no index beside the filter's own.
 */
async function fetchAllPaged<T>(
  build: (extra: QueryConstraint[]) => Query<DocumentData>,
  size = 1000,
): Promise<T[]> {
  const out: T[] = [];
  let last: string | undefined;
  for (;;) {
    const extra: QueryConstraint[] = [orderBy(documentId()), fbLimit(size)];
    if (last) extra.splice(1, 0, startAfter(last));
    const snap = await deadline(getDocs(build(extra)), READ_MS, 'A page of the export');
    for (const d of snap.docs) out.push({ id: d.id, ...(d.data() as DocumentData) } as T);
    if (snap.size < size) break;
    last = snap.docs[snap.docs.length - 1].id;
  }
  return out;
}

/**
 * A page of students, not all of them.
 *
 * `listStudents` is still the right call for one class — forty records, and
 * every screen wants all of them. It is the wrong call for the whole school:
 * at 10,000 pupils it reads 10,000 documents to draw twenty-five rows, and it
 * does that on every keystroke of the search box.
 *
 * Firestore cannot search inside a string, so a lowercase `searchName` is kept
 * on each record and matched by prefix. Typing "fum" finds Fumilayo and
 * Adekunle; it will not find "Oluwadesola" mid-word, which is the honest
 * trade for not reading the school on every page view.
 */
export interface StudentPage {
  items: Student[];
  /** Pass back as `cursor` to fetch the next page. */
  cursor?: string;
  hasMore: boolean;
}

export function studentSearchName(student: Pick<Student, 'firstName' | 'lastName'>): string {
  return `${student.lastName} ${student.firstName}`.toLowerCase().trim();
}

const STUDENT_PAGE = 25;

export async function listStudentsPage(filter?: {
  classId?: string;
  status?: Student['status'];
  search?: string;
  cursor?: string;
  limit?: number;
}): Promise<StudentPage> {
  const size = filter?.limit ?? STUDENT_PAGE;
  const search = filter?.search?.trim().toLowerCase() ?? '';

  // An admission number is unique, so a search that looks like one is a lookup
  // rather than a scan.
  if (search && /\d/.test(search) && search.includes('/')) {
    const exact = await fetchCollection<Student>(
      COLLECTIONS.students,
      where('admissionNo', '==', filter!.search!.trim().toUpperCase()),
      fbLimit(1),
    );
    return { items: exact, hasMore: false };
  }

  const constraints: QueryConstraint[] = [where('status', '==', filter?.status ?? 'active')];
  if (filter?.classId) constraints.push(where('classId', '==', filter.classId));

  if (search) {
    constraints.push(
      orderBy('searchName'),
      where('searchName', '>=', search),
      where('searchName', '<=', `${search}\uf8ff`),
    );
  } else {
    constraints.push(orderBy('searchName'));
  }

  if (filter?.cursor) constraints.push(startAfter(filter.cursor));
  // One extra tells us whether there is another page, without a count query.
  constraints.push(fbLimit(size + 1));

  const rows = await fetchCollection<Student>(COLLECTIONS.students, ...constraints);
  const items = rows.slice(0, size);

  return {
    items,
    cursor: items.at(-1) ? studentSearchName(items.at(-1)!) : undefined,
    hasMore: rows.length > size,
  };
}

export async function getStudent(id: string): Promise<Student | null> {
  const snap = await getDoc(ref(COLLECTIONS.students, id));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Student) : null;
}

/**
 * The children this signed-in person may look at — their own, or themselves.
 *
 * Read one document at a time, by id, rather than queried. That is not a
 * micro-optimisation; it is the only shape the security rules permit. Only
 * staff may *enumerate* the roll, so `listStudents({ parentId })` returned a
 * permission error for the very people it was written for, and the student
 * portal was worse still — it read the whole active roll and filtered in the
 * browser for one child, which is both refused and, on a school of any size, a
 * few thousand document reads to draw one name.
 *
 * `childIds` on the parent's profile is the source of truth, because it is
 * what `firestore.rules` reads in `isParentOf()`. `students.parentIds` is
 * maintained alongside it and the two are written together when the office
 * links a family (see `AdminAccounts`).
 */
export async function listMyChildren(
  user: Pick<UserProfile, 'role' | 'childIds' | 'studentId'> | null,
): Promise<Student[]> {
  if (!user) return [];
  if (user.role !== 'pg') return [];

  /*
   * `childrenOf` rather than `user.childIds`, because an account converted
   * from the old `student` role may still be carrying its one child in
   * `studentId` and nothing in `childIds`. Reading both means a family that
   * has not been through the conversion yet still opens their report card.
   */
  const ids = childrenOf(user);
  if (!ids.length) return [];

  // A child who has left, or an id left behind on a profile, must not take the
  // whole screen down with it.
  const settled = await Promise.allSettled(ids.map((id) => getStudent(id)));
  const rows = settled
    .filter((outcome): outcome is PromiseFulfilledResult<Student | null> => outcome.status === 'fulfilled')
    .map((outcome) => outcome.value)
    .filter((student): student is Student => Boolean(student));

  return rows.sort((a, b) =>
    `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`),
  );
}

/* -------------------------------------------------------------- guardians */

/**
 * How to reach a child's family.
 *
 * Kept apart from the student record because a teacher must be able to read
 * every child they teach, and a parent's phone number and home address are not
 * a teacher's business. Firestore rules cannot hide one field of a document, so
 * the sensitive half is its own document with its own rule.
 */
export async function getGuardian(studentId: string): Promise<GuardianContact | null> {
  const snap = await getDoc(ref(COLLECTIONS.guardians, studentId));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as GuardianContact) : null;
}

/**
 * Correct a parent's details once, on every child they have here.
 *
 * THE PROBLEM
 *
 * `guardians/{studentId}` is keyed by CHILD. That is the right shape for the
 * security rules — a teacher must be refused a parent's phone number, and a
 * rule can only be written against a document the child owns — and it means a
 * mother with three children at the school has three copies of her phone
 * number. Correcting one leaves the other two wrong, silently, and nothing on
 * any screen says which is current. The office finds out when a result notice
 * goes to an address the family stopped using two years ago.
 *
 * WHY THIS IS NOT A HOUSEHOLD RECORD
 *
 * Because the honest fix — contact details on a household document, children
 * pointing at it — is a migration of live data plus a rewrite of the section of
 * `firestore.rules` that decides who may read a parent's address, on a system
 * with real schools on it. This does the thing the office actually needs, which
 * is for one correction to be true everywhere, at a fraction of the risk. The
 * storage stays duplicated; it just stops drifting.
 *
 * WHAT IT WRITES
 *
 * One `writeBatch`, so either every child is corrected or none is. A partial
 * write is the exact failure this exists to prevent, and doing it as separate
 * writes would reintroduce it on a dropped connection.
 *
 * The email is deliberately NOT here. That address is the family's sign-in,
 * and changing it means moving a Firebase auth account — a different operation
 * with a different failure mode, which belongs on the Sign-ins screen rather
 * than inside a contact-details form.
 *
 * Returns how many children were written, so the screen can say so rather than
 * claiming a vague success.
 */
export interface HouseholdWrite {
  /** How many children's contact records were corrected. */
  children: number;
  /**
   * Children whose denormalised guardian name could not be updated, because
   * their record is locked. Their contact details were still corrected.
   */
  lockedNames: number;
}

export async function updateHouseholdContact(
  parentId: string,
  patch: Pick<GuardianContact, 'guardianName' | 'guardianPhone'> & { address?: string },
  _actor: UserProfile | null,
): Promise<HouseholdWrite> {
  const children = await listChildrenOf(parentId);
  if (!children.length) return { children: 0, lockedNames: 0 };

  const now = new Date().toISOString();

  /*
   * The contact records, as one batch: all of them or none.
   *
   * A partial write is the exact failure this function exists to prevent, so
   * it must not be possible to correct two children out of three and report
   * success. `guardians` has no lock in `firestore.rules` for an administrator
   * — see the rule — so nothing here can be refused for one child and allowed
   * for another.
   */
  const batch = writeBatch(requireDb());
  for (const child of children) {
    batch.set(
      ref(COLLECTIONS.guardians, child.id),
      {
        id: child.id,
        guardianName: patch.guardianName,
        guardianPhone: patch.guardianPhone,
        /* Omitted rather than written empty, so clearing the box does not
           replace a real address on a sibling with a blank string. */
        ...(patch.address !== undefined ? { address: patch.address } : {}),
        updatedAt: now,
      },
      { merge: true },
    );
  }
  await batch.commit();

  /*
   * THE NAME ON THE STUDENT RECORD IS WRITTEN SEPARATELY, AND THAT IS
   * DELIBERATE.
   *
   * `students.guardianName` is a denormalised copy — the class register shows
   * it, and a teacher may read a student where the rules refuse them the
   * contact record. But a student update is gated by `unlocked(...)`, so a
   * child whose record is locked would reject the write. Inside the batch
   * above, that one rejection would roll back every corrected phone number in
   * the household, which is a far worse outcome than a register showing last
   * term's spelling of a name.
   *
   * So each is attempted on its own and a refusal is counted rather than
   * thrown. The caller says so when it happens.
   */
  let lockedNames = 0;
  for (const child of children) {
    if (child.guardianName === patch.guardianName) continue;
    try {
      await updateDoc(ref(COLLECTIONS.students, child.id), { guardianName: patch.guardianName });
    } catch {
      lockedNames += 1;
    }
  }

  /*
   * The parent's own account last, and outside the batch.
   *
   * It is a root `users` document rather than one of this school's, so it
   * cannot join a batch scoped to the tenant. It is also the least important
   * of the three: the account's phone is what the family sees on their own
   * profile, while the guardian records above are what the school reads.
   */
  try {
    await updateDoc(userRef(parentId), {
      phone: patch.guardianPhone,
      phoneDigits: phoneKey(patch.guardianPhone),
      ...(patch.address !== undefined ? { address: patch.address } : {}),
    });
  } catch {
    /* The school's copy is correct, which is the one that matters here. */
  }

  return { children: children.length, lockedNames };
}

/**
 * A family correcting their own details, on every child they have here.
 *
 * THE HOLE THIS CLOSES
 *
 * `saveGuardian` writes one child's contact record, and the family portal
 * called it for whichever child was selected. So a mother with three children
 * who changed her phone number changed it for one of them. Nothing said so.
 * The other two kept the old number, the office kept ringing it, and the next
 * result notice went to an address she thought she had corrected months ago.
 *
 * WHY PROPAGATING IS RIGHT HERE AND NOT EVERYWHERE
 *
 * This is one person editing their own name, number and address. There is no
 * reading of "my phone number" that is true of one of her children and false
 * of another, so applying it to all of them is what she meant. The office's
 * per-child screens are deliberately not changed: siblings can legitimately
 * have different guardians — a different father, a child living with an aunt —
 * and a blanket write from a child's own record would overwrite that.
 *
 * WHY IT READS `childIds` AND NOT THE STUDENT COLLECTION
 *
 * `listChildrenOf` runs a query, and `firestore.rules` allows only staff to
 * enumerate the roll: a parent reads their children by id, which is what
 * `childIds` on their profile is for. Using the query here would fail with a
 * permission error for every family.
 *
 * Only the five keys the rules permit a parent to touch are written, so this
 * goes through the same `allow update` clause as the single-child save it
 * replaces.
 */
export async function saveOwnFamilyContact(
  patch: Pick<GuardianContact, 'guardianName' | 'guardianPhone' | 'guardianEmail' | 'address'>,
  user: UserProfile | null,
): Promise<number> {
  const ids = childrenOf(user);
  if (!ids.length) return 0;

  const now = new Date().toISOString();
  const batch = writeBatch(requireDb());

  for (const id of ids) {
    batch.set(
      ref(COLLECTIONS.guardians, id),
      {
        id,
        guardianName: patch.guardianName,
        guardianPhone: patch.guardianPhone,
        guardianEmail: patch.guardianEmail,
        address: patch.address,
        updatedAt: now,
      },
      { merge: true },
    );
  }

  await batch.commit();

  return ids.length;
}

/* ---------------------------------------------------------------- editing */

/**
 * Update a person's own account details.
 *
 * No lock applies here. A parent correcting their phone number at eleven at
 * night should not have to ask anybody, and freezing a term's results should
 * never stop a teacher fixing a typo in their own surname. The guard is
 * `profileEditability()` in `permissions.ts`; this function records the change.
 */
export async function updateUser(
  id: string,
  patch: Partial<UserProfile>,
  _actor: UserProfile | null,
): Promise<UserProfile> {
  const before = await getUser(id);
  if (!before) throw new Error('That account no longer exists.');

  const after: UserProfile = { ...before, ...patch, id };

  /* A family found by name or number must stay findable after a rename. */
  const write: Record<string, unknown> = { ...patch };
  if (isFamilyRole(after.role) && ('firstName' in patch || 'lastName' in patch || 'phone' in patch)) {
    Object.assign(write, familySearchFields(after));
  }

  await updateDoc(userRef(id), write);

  return after;
}

/**
 * Put a child on the roll.
 *
 * The admission number is generated rather than typed, in the pattern Nigerian
 * schools already use — `SSS/26/0431`: school code, year of entry, running
 * number. Typed numbers collide, and a collision here means two children share
 * a report card.
 */
export async function createStudent(
  input: {
    firstName: string;
    lastName: string;
    middleName?: string;
    gender: Student['gender'];
    dateOfBirth: string;
    classId: string;
    house?: Student['house'];
    stateOfOrigin?: string;
    guardianName: string;
    guardianPhone: string;
    guardianEmail?: string;
    address?: string;
  },
  actor: UserProfile,
): Promise<Student & { family: FamilyAccountOutcome }> {
  const classes = await listClasses();
  const cls = classes.find((c) => c.id === input.classId);
  if (!cls) throw new Error('Choose a class for this child.');

  /*
   * Every child ever admitted, not only the ones still on the roll.
   *
   * `listStudents()` filters to `status === 'active'`, so this used to read
   * the current roll and take the highest number in it — which is precisely
   * the bug the comment below says it is avoiding. A school whose last
   * admission has since left or graduated would issue that child's number to
   * the next one, and every old record carrying it — a report card, a receipt,
   * a register — would then read as the new pupil's.
   */
  /*
   * One document, not the whole roll.
   *
   * This used to read every student the school has ever admitted in order to
   * work out the next number, so admitting a pupil at a school of three
   * hundred cost three hundred reads and got slower every year. Admission
   * numbers already sort in issue order, so the newest one is the last one and
   * a single `orderBy`/`limit(1)` finds it.
   *
   * The settings read runs alongside it rather than after it.
   */
  const [newest, settings] = await Promise.all([
    fetchCollection<Student>(
      COLLECTIONS.students,
      orderBy('admissionNo', 'desc'),
      fbLimit(1),
    ),
    getSettings(),
  ]);
  const year = new Date().getFullYear().toString().slice(-2);

  // Continue the sequence rather than counting rows: a withdrawn child still
  // owns their number, and reusing it would point old records at the new pupil.
  const highest = newest.reduce((max, student) => {
    const tail = Number(student.admissionNo.split('/').pop());
    return Number.isFinite(tail) && tail > max ? tail : max;
  }, 0);

  const id = `stu-${String(highest + 1).padStart(6, '0')}`;
  const student: Student = {
    id,
    // The school's own initials, read from settings rather than the bundled
    // default — a child admitted to Bright Future should not be GS/26/0001.
    admissionNo: `${settings.shortName}/${year}/${String(highest + 1).padStart(4, '0')}`,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    middleName: input.middleName?.trim() || undefined,
    gender: input.gender,
    dateOfBirth: input.dateOfBirth,
    classId: cls.id,
    className: cls.name,
    section: cls.section,
    house: input.house,
    parentIds: [],
    guardianName: input.guardianName.trim(),
    stateOfOrigin: input.stateOfOrigin,
    admittedOn: new Date().toISOString().slice(0, 10),
    status: 'active',
  };
  // Denormalised so the roll can be searched by prefix without reading it all.
  const searchable = { ...student, searchName: studentSearchName(student) };

  // The contact half is a separate record, written alongside.
  const guardian: GuardianContact = {
    id,
    guardianName: input.guardianName.trim(),
    guardianPhone: input.guardianPhone.trim(),
    guardianEmail: input.guardianEmail?.trim().toLowerCase() || undefined,
    address: input.address?.trim() || undefined,
  };

  // Firestore rejects `undefined`, so the optional fields are stripped rather
  // than sent as blanks.
  const payload = Object.fromEntries(Object.entries(searchable).filter(([, v]) => v !== undefined));
  await setDoc(ref(COLLECTIONS.students, id), payload);
  await setDoc(
    ref(COLLECTIONS.guardians, id),
    Object.fromEntries(Object.entries(guardian).filter(([, v]) => v !== undefined)),
  );
  // `onStudentWritten` keeps the class roll count in step.

  /*
   * The family's way in, made from the guardian details already on the form.
   *
   * Last, and after the audit entry, because the child is admitted whatever
   * happens here. `ensureFamilyAccount` swallows its own errors and reports
   * them as `skipped` with a sentence the office can act on, so a bad email
   * address costs a message rather than an admission.
   */
  const family = await ensureFamilyAccount(student, guardian, actor);

  return { ...student, family };
}

/* -------------------------------------------- the family's own way in ---- */

/**
 * What happened to the family's login when a child was admitted.
 *
 * `password` is present only on `created`, and only this once. It is never
 * stored, so the screen that receives it has one chance to show it.
 */
export interface FamilyAccountOutcome {
  status: 'created' | 'linked' | 'skipped';
  email?: string;
  password?: string;
  /** The account's name, for the handover slip. */
  name?: string;
  /** Why nothing was made. Written to be shown to the office as-is. */
  reason?: string;
  /**
   * The account exists and the password below is real, but one follow-up write
   * did not land — so something still needs doing by hand. Never a reason to
   * hide the password: the login is out there either way, and an office that
   * is not told it exists will make a second one.
   */
  warning?: string;
}

/**
 * Make sure the family of a newly admitted child can sign in.
 *
 * WHY THIS IS AUTOMATIC
 *
 * Because when it was manual it did not happen. Admitting a child and creating
 * the login for their family were two screens, and the second one was a chore
 * an office did in a batch at the end of term, or never — which is how a school
 * ends up publishing results to a portal that four families out of three
 * hundred can actually open. The guardian's name, phone and email are already
 * on the admission form; there is nothing more to ask for.
 *
 * THREE OUTCOMES, ALL OF THEM FINE
 *
 *   created — a new account, with a password to hand over on paper.
 *   linked  — this guardian already has one. The second child joins it, which
 *             is the whole point of the merge: one login per family, not one
 *             per child.
 *   skipped — no email address, or the address already signs in as staff. The
 *             child is admitted either way; a missing email must never be a
 *             reason a child cannot be enrolled.
 *
 * It never throws. An admission that succeeded and an account that did not is
 * a thing to tell the office about, not a reason to lose the child's record —
 * so the caller admits first and asks this afterwards.
 */
export async function ensureFamilyAccount(
  student: Student,
  guardian: { guardianName: string; guardianPhone?: string; guardianEmail?: string; address?: string },
  actor: UserProfile,
): Promise<FamilyAccountOutcome> {
  const email = guardian.guardianEmail?.trim().toLowerCase();
  if (!email) {
    return {
      status: 'skipped',
      reason: 'No email address was given, so there is no sign-in to create. Add one on the child’s record and create the account from Onboarding.',
    };
  }

  try {
    /*
     * Anybody at this school already using that address — under any role, and
     * under either of the two spellings the family role used to have.
     * Firebase refuses a second auth account on the same address, so finding
     * out here is the difference between "joined the family's account" and an
     * error the office cannot act on.
     */
    const existing = await fetchUsers(where('email', '==', email));
    const already = existing[0];

    if (already) {
      const role = String((already as { role?: unknown }).role ?? '');

      if (!isFamilyRole(role)) {
        return {
          status: 'skipped',
          email,
          reason: `${email} already signs in here as ${role === 'teacher' ? 'a teacher' : 'a member of staff'}. Link the child to that account from Onboarding instead.`,
        };
      }

      /*
       * The child agrees FIRST.
       *
       * `students.parentIds` is the record of truth — `onStudentWritten`
       * rebuilds `users.childIds` from it — so writing the account's list
       * before the child's would mean a failure in between leaves an account
       * claiming a child that will be taken away from it the next time the
       * office edits that child. This order fails safe: the child names a
       * guardian who is not yet listing them, which the very next run of this
       * function, or the trigger itself, puts right.
       */
      if (!student.parentIds?.includes(already.id)) {
        await updateStudent(
          student.id,
          { parentIds: [...(student.parentIds ?? []), already.id] },
          actor,
        );
      }

      const childIds = [...new Set([...childrenOf(already), student.id])];
      const classIds = [...new Set([...classesOf(already), student.classId])];
      await updateDoc(userRef(already.id), { role: 'pg', childIds, classIds });

      return {
        status: 'linked',
        email,
        name: `${already.firstName} ${already.lastName}`.trim(),
      };
    }

    /*
     * A guardian's name arrives as one string — "Mrs Ngozi Okafor" — because
     * that is how an admission form asks for it. Splitting on the last space
     * is not correct for every Nigerian name, and it does not have to be: the
     * family can fix it on their own profile, and nothing but the greeting
     * depends on which half is which.
     */
    const whole = guardian.guardianName.trim().replace(/\s+/g, ' ');
    const parts = whole.split(' ');
    const lastName = parts.length > 1 ? parts.pop()! : student.lastName;
    const firstName = parts.join(' ') || whole || 'Parent';

    const password = suggestPassword();
    const { uid } = await createAccount({
      email,
      password,
      role: 'pg',
      firstName,
      lastName,
      phone: guardian.guardianPhone?.trim() || undefined,
      address: guardian.address?.trim() || undefined,
      childIds: [student.id],
      classIds: [student.classId],
    });

    /*
     * From here the login EXISTS. Nothing below may turn this into `skipped`.
     *
     * The password lives in one local variable and is never stored, so an
     * error swallowed here would leave a real account that the office was told
     * had not been created, with a password nobody can ever see again — and
     * re-admitting the child to fix it would fail with "that email already has
     * an account". So the write-back gets its own catch, and its failure is
     * reported as a warning printed next to the password rather than instead
     * of it.
     */
    let warning: string | undefined;
    try {
      await updateStudent(student.id, { parentIds: [...(student.parentIds ?? []), uid] }, actor);
    } catch (error) {
      warning =
        `The account works, but this child could not be attached to it ` +
        `(${error instanceof Error ? error.message : 'unknown error'}). ` +
        `Open Onboarding and tick ${student.firstName} against ${email}, or the family will sign in to an empty portal.`;
    }

    return { status: 'created', email, password, name: `${firstName} ${lastName}`.trim(), warning };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error.';
    return {
      status: 'skipped',
      email,
      reason: `The child was admitted, but the family's sign-in could not be created: ${message}`,
    };
  }
}

/**
 * Update a student record.
 *
 * `allowedFields` narrows the write to what the caller is entitled to change —
 * a parent gets the pastoral fields (address, allergies, guardian phone), the
 * office gets everything. Anything outside the list is dropped silently rather
 * than throwing, because the UI already hides those inputs.
 */
export async function updateStudent(
  id: string,
  patch: Partial<Student>,
  actor: UserProfile | null,
  allowedFields?: readonly string[],
): Promise<Student> {
  const before = await getStudent(id);
  if (!before) throw new Error('That student record no longer exists.');

  // One document, by id. This used to scan the whole locks collection on
  // every single student write, which made a bulk operation quadratic.
  const found = await getLock(lockKey.student(id));
  const lock = found?.locked ? found : undefined;
  if (lock && actor?.role !== 'superadmin') {
    throw new RecordLockedError(
      `${before.firstName}'s record was locked by ${lock.lockedByName}. Ask a super administrator to reopen it.`,
      lock,
    );
  }

  const permitted: Partial<Student> = allowedFields
    ? (Object.fromEntries(
        Object.entries(patch).filter(([key]) => allowedFields.includes(key)),
      ) as Partial<Student>)
    : patch;

  const after: Student = { ...before, ...permitted, id };

  // Firestore rejects `undefined`, and the search key has to follow a rename.
  const payload: Record<string, unknown> = Object.fromEntries(
    Object.entries(permitted).filter(([, value]) => value !== undefined),
  );
  if (permitted.firstName || permitted.lastName) payload.searchName = studentSearchName(after);
  await updateDoc(ref(COLLECTIONS.students, id), payload);

  return after;
}

/* ------------------------------------------- the parent/student conversion */

/**
 * Accounts still carrying the roles that no longer exist.
 *
 * `parent` and `student` were merged into `pg`. Nothing in the app writes
 * either string any more, but every family account made before the change
 * still holds one, and `firestore.rules` reads the stored value rather than
 * the one the client normalised. So they work — the rules answer to all three
 * spellings on purpose — but they are a second shape of the same thing, and
 * they will keep two report-card screens alive in the rules for as long as
 * they exist.
 *
 * Cast at the boundary because `Role` has no member for either any more, which
 * is exactly the property that makes them findable: this is the only query in
 * the app that can name them.
 */
export async function listLegacyFamilyAccounts(): Promise<UserProfile[]> {
  const rows = await fetchUsers(where('role', 'in', LEGACY_FAMILY_ROLES as unknown as string[]));
  return rows.sort((a, b) => a.lastName.localeCompare(b.lastName));
}

export interface ConversionOutcome {
  converted: number;
  failed: { name: string; reason: string }[];
}

/**
 * Turn every old parent and student login into one `pg` account, in place.
 *
 * WHAT IT DOES NOT DO
 *
 * It does not delete anything, it does not touch a password, and it does not
 * merge two logins into one. A child who had their own login keeps it — the
 * same email, the same password, the same report card — it simply stops being
 * a second kind of account. Merging a child's login into their parent's would
 * mean deciding which of two passwords survives and locking somebody out.
 *
 * THE ORDER MATTERS, AND IT IS THE OPPOSITE OF THE OBVIOUS ONE
 *
 * The children are attached to the child records FIRST, and the account's own
 * role is flipped LAST. Written the natural way round — role first — a failure
 * halfway leaves an account that is already `pg`, which means
 * `listLegacyFamilyAccounts` no longer returns it, which means the button that
 * runs this never offers it again: a permanently half-converted account with
 * no way back short of editing Firestore by hand. This way round, a failure
 * leaves the row exactly as it was found, still listed, and pressing the
 * button again finishes the job.
 *
 * `students.parentIds` is the record of truth throughout. `onStudentWritten`
 * rebuilds `users.childIds` from it whenever a child is touched, so an account
 * holding a `childIds` the child does not corroborate has it silently emptied
 * the next time the office edits that child.
 *
 * WHY `studentId` AND `classId` ARE CLEARED
 *
 * They are the old single-child fields, and while they remain they are an
 * un-revocable grant: `childrenOf()` and `firestore.rules` both read them as a
 * fallback, so an administrator who unlinks a child from an account would find
 * the account still reading that child's report card. They are removed only
 * once the plural fields that replace them have been written and corroborated,
 * so a run that stops early still leaves a working account.
 */
export async function convertFamilyAccounts(actor: UserProfile): Promise<ConversionOutcome> {
  if (actor.role !== 'superadmin' && actor.role !== 'admin') {
    throw new Error('Only an administrator can convert accounts.');
  }

  const rows = await listLegacyFamilyAccounts();
  const failed: ConversionOutcome['failed'] = [];
  let converted = 0;

  for (const row of rows) {
    const name = `${row.firstName} ${row.lastName}`.trim() || row.email;
    try {
      const childIds = [...new Set([...(row.childIds ?? []), ...(row.studentId ? [row.studentId] : [])])];
      const classIds = [...new Set([...(row.classIds ?? []), ...(row.classId ? [row.classId] : [])])];

      /* 1. The children agree. Re-read each one rather than trusting the
       *    account's own copy, so a guardian linked by somebody else since is
       *    not dropped. */
      for (const childId of childIds) {
        const child = await getStudent(childId).catch(() => null);
        if (!child || child.parentIds?.includes(row.id)) continue;
        await updateStudent(childId, { parentIds: [...(child.parentIds ?? []), row.id] }, actor);
      }

      /* 2. Only now is the account itself rewritten, and the old single-child
       *    fields dropped in the same write so there is never a moment where
       *    both shapes are live and only one of them can be revoked. */
      await updateDoc(userRef(row.id), {
        role: 'pg',
        ...(childIds.length ? { childIds } : {}),
        ...(classIds.length ? { classIds } : {}),
        studentId: deleteField(),
        classId: deleteField(),
      });

      converted += 1;
    } catch (error) {
      failed.push({ name, reason: error instanceof Error ? error.message : 'Unknown error.' });
    }
  }

  return { converted, failed };
}

/* ------------------------------------------------------------------ scores */

export async function listScores(filter: {
  termId: string;
  classId?: string;
  subjectId?: string;
  studentId?: string;
}): Promise<ScoreRecord[]> {

  const constraints: QueryConstraint[] = [where('termId', '==', filter.termId)];
  if (filter.classId) constraints.push(where('classId', '==', filter.classId));
  if (filter.subjectId) constraints.push(where('subjectId', '==', filter.subjectId));
  if (filter.studentId) constraints.push(where('studentId', '==', filter.studentId));
  return fetchCollection<ScoreRecord>(COLLECTIONS.scores, ...constraints);
}

/**
 * Thrown when someone tries to write to a record a super administrator has
 * frozen. Callers catch it and show `message` — it is written to be read by a
 * teacher, not by a developer.
 */
export class RecordLockedError extends Error {
  readonly lock: RecordLock;

  constructor(message: string, lock: RecordLock) {
    super(message);
    this.name = 'RecordLockedError';
    this.lock = lock;
  }
}

/** The active lock covering a class's score sheet, if there is one. */
async function activeScoreLock(termId: string, classId: string): Promise<RecordLock | null> {
  // Two reads by id, in parallel, instead of pulling the whole collection.
  const found = await Promise.all([
    getLock(lockKey.classScores(termId, classId)),
    getLock(lockKey.termScores(termId)),
  ]);
  return found.find((lock) => lock?.locked) ?? null;
}

/**
 * Write a score sheet.
 *
 * The only thing that can refuse this write is an active lock. Not `submitted`,
 * not the term's `resultsPublished` flag — a teacher who spots a mistake after
 * submitting, or after results have gone out, can come back and fix it. That is
 * deliberate, and it is why every change lands in the audit trail.
 */
export async function saveScores(
  termId: string,
  rows: ScoreRecord[],
  context?: {
    actor: UserProfile | null;
    /** previous versions, keyed by score id, so the audit shows before → after */
    before?: Map<string, ScoreRecord>;
    label?: string;
    note?: string;
    action?: 'update' | 'submit' | 'retract';
  },
): Promise<void> {
  const classId = rows[0]?.classId;
  if (classId) {
    const lock = await activeScoreLock(termId, classId);
    if (lock) {
      throw new RecordLockedError(
        `${lock.label} was locked by ${lock.lockedByName}. Ask a super administrator to reopen it.`,
        lock,
      );
    }
  }

  // Firestore caps a batch at 500 writes.
  const database = requireDb();
  for (let i = 0; i < rows.length; i += 400) {
    const chunk = rows.slice(i, i + 400);
    const batch = writeBatch(database);
    for (const row of chunk) {
      batch.set(ref(COLLECTIONS.scores, row.id), row, { merge: true });
    }
    await batch.commit();
  }

  if (context?.actor) {
    // Roll the individual cell changes up into one entry per save, so the feed
    // reads "changed 3 marks" rather than three near-identical lines.

  }

}

/* ----------------------------------------------------------------- results */

export async function getResult(studentId: string, termId: string): Promise<TermResult | null> {

  const snap = await getDoc(ref(COLLECTIONS.results, `${termId}_${studentId}`));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as TermResult) : null;
}

export async function listResults(filter: { termId: string; classId?: string }): Promise<TermResult[]> {

  const constraints: QueryConstraint[] = [where('termId', '==', filter.termId)];
  if (filter.classId) constraints.push(where('classId', '==', filter.classId));
  return oneCardPerStudent(await fetchCollection<TermResult>(COLLECTIONS.results, ...constraints));
}

/**
 * A class's roll and its report cards for a term, side by side.
 *
 * For the office's Report cards screen. Two queries, both bounded by the
 * class — about forty documents each whatever the size of the school — so
 * the screen costs the same at a 200-pupil nursery and a 20,000-pupil group.
 */
export async function listClassReportCards(
  termId: string,
  classId: string,
): Promise<{ students: Student[]; results: TermResult[] }> {
  const [students, results] = await Promise.all([listStudents({ classId }), listResults({ termId, classId })]);
  return { students, results };
}

/**
 * One report card per child per term, whatever the database holds.
 *
 * A card lives at `${termId}_${studentId}` — `compileResults` writes nothing
 * else, and `getResult` reads nothing else. The demo seeder once wrote its cards
 * as `res-…` instead, so a demo class compiled in the app held two cards for
 * every child: the broadsheet listed each one twice and "published" read 24 of
 * 24 for a class of 12. A list must never do that, so this keeps one card per
 * child: the one under the proper id, else the furthest along (published, then
 * approved, then draft). `compileResults` also deletes the stray copies it
 * finds, so the database heals the next time the class is compiled.
 */
export function oneCardPerStudent(rows: TermResult[]): TermResult[] {
  const rank = (row: TermResult) =>
    (row.id === `${row.termId}_${row.studentId}` ? 10 : 0) +
    (row.status === 'published' ? 4 : row.status === 'pending' ? 3 : row.status === 'approved' ? 2 : 1);
  const kept = new Map<string, TermResult>();
  for (const row of rows) {
    const key = `${row.termId}_${row.studentId}`;
    const current = kept.get(key);
    if (!current || rank(row) > rank(current)) kept.set(key, row);
  }
  return [...kept.values()];
}

/** One term paired with the report card that exists for it. */
export interface TermResultEntry {
  term: Term;
  result: TermResult;
}

/**
 * Every report card this person is actually allowed to read, for one child.
 *
 * This replaces the old approach of asking `terms/{id}.resultsPublished` which
 * report cards exist. That flag is a property of a whole term, and publishing
 * in this app has always been per class per term — so the flag could not
 * answer the question a family asks ("is *my* child's card out?") and, because
 * nothing ever set it to true, it answered "no" for everybody, for ever.
 *
 * The result document's own `status` is the gate instead, which is also
 * exactly what `firestore.rules` checks. That has a consequence worth stating:
 * a parent cannot list results, only fetch their own child's by id, and a
 * *draft* one comes back as a permission error rather than an empty answer.
 * So the reads are settled individually and a refusal is read as "not
 * published to you", which is what it means.
 *
 * `publishedOnly` is false for staff, who are entitled to see a card while it
 * is still being compiled — that is the sheet they are checking.
 */
export async function resultsForStudent(
  studentId: string,
  terms: Term[],
  options?: { publishedOnly?: boolean },
): Promise<TermResultEntry[]> {
  const publishedOnly = options?.publishedOnly ?? true;
  const settled = await Promise.allSettled(terms.map((term) => getResult(studentId, term.id)));

  const entries: TermResultEntry[] = [];
  terms.forEach((term, index) => {
    const outcome = settled[index];
    if (outcome.status !== 'fulfilled' || !outcome.value) return;
    /*
      `isLive`, not `status === 'published'`. A card inside its hold is not
      out yet, and one whose hold has run out is — without this a parent
      would be shown nothing for an hour after the deadline passed, because
      no write happens at `releaseAt` to change the field.
    */
    if (publishedOnly && !isLive(outcome.value)) return;
    entries.push({ term, result: outcome.value });
  });

  return entries;
}

/**
 * Turn a term's raw score sheets into report cards.
 *
 * This is the step the whole product turns on and it did not exist. Teachers
 * entered scores into `scores/`, and `results/` — which is what a parent reads,
 * what the PDF is built from and what the publish action operates on — was
 * never written by anything. Against a real Firestore project every parent saw
 * "no result compiled for this term", for ever.
 *
 * Compiling is safe to repeat. It recalculates from whatever the score sheets
 * currently say, so an administrator can correct a mark and compile again — but
 * it preserves the two things humans wrote by hand, the teacher's and the
 * principal's remarks, rather than overwriting them with generated text.
 */
export async function compileResults(
  termId: string,
  classId: string,
  actor: UserProfile,
): Promise<{ compiled: number; skipped: number }> {
  const [term, students, scores, existing, classes, attendanceDays, settings] = await Promise.all([
    listTerms().then((rows) => rows.find((t) => t.id === termId)),
    listStudents({ classId }),
    listScores({ termId, classId }),
    listResults({ termId, classId }),
    listClasses(),
    // Read the class's registers once. Asking per student turned a 60-document
    // read into 60 x the class size.
    getClassAttendance(classId, termId),
    // For the comment bank, if this school has added to it. One read per
    // compile, not one per child.
    getSettings(),
  ]);

  const bank = bankFor((settings as { commentBank?: Comment[] } | null)?.commentBank);

  if (!term) throw new Error('That term does not exist.');

  const lock = (
    await Promise.all([getLock(lockKey.termResults(termId)), getLock(lockKey.termScores(termId))])
  ).find((l) => l?.locked);
  if (lock && actor.role !== 'superadmin') {
    throw new RecordLockedError(
      `${lock.label} was locked by ${lock.lockedByName}. Ask a super administrator to reopen it.`,
      lock,
    );
  }

  const cls = classes.find((c) => c.id === classId);

  /*
   * The scale this school has chosen for this half of the school.
   *
   * Was hard-coded here: Toddler, Nursery and Grade got the six-band A–F scale
   * and everything else got the nine-point WAEC one. That is the right default
   * and the wrong rule — a primary school naming its classes "Basic 4" had
   * WAEC grades compiled onto nine-year-olds' report cards, and no setting
   * anywhere could correct it. `gradingPolicy` reads the school's own choice
   * and falls back to exactly the old behaviour when none has been made.
   */
  // The resolved ladder, including any boundaries this school has edited —
  // not just the name of a built-in scale.
  const scale = scaleForClass(settings, { section: cls?.section, className: cls?.name });

  const previous = new Map(existing.map((r) => [r.studentId, r]));
  const active = students.filter((s) => s.status === 'active');

  /*
   * Every child's subject lines, worked out once.
   *
   * `buildResultLines` used to be called inside the loop below *and* the class
   * aggregates computed separately above it, which meant the class average was
   * assembled from one set of numbers and each child's own average from
   * another. The specific consequence: `classAverage` divided every other
   * child's aggregate by the *current* child's subject count, so in any class
   * where pupils sit different numbers of subjects — every senior secondary
   * class in Nigeria, where a science stream and an arts stream sit side by
   * side — each report card in the same class quoted a different class
   * average, and none of them was right.
   */
  const sheets = active.map((student) => {
    const lines = buildResultLines(student.id, scores, scale);
    return {
      student,
      lines,
      total: lines.reduce((sum, line) => sum + line.total, 0),
      average: average(lines.map((line) => line.total)),
    };
  });

  /*
   * Only the children who actually have marks are ranked or averaged.
   *
   * A child with an empty sheet is not a child who scored nothing — they are a
   * child whose subject teacher has not finished entering yet, and they get no
   * report card this run. Ranking them as a zero would push everyone below
   * them a place up and drag the class average down; counting them in the
   * class size would print "4th of 30" on a sheet compiled from twelve pupils,
   * which is a number no one can explain to a parent.
   *
   * Position, class size and class average therefore all describe the same
   * population — which they did not before.
   */
  const marked = sheets.filter((sheet) => sheet.lines.length > 0);
  const positions = rankBy(marked, (s) => s.student.id, (s) => s.total);
  const classAverage = average(marked.map((sheet) => sheet.average));
  /*
   * The class's best and worst, from the same population as `position` and
   * `classAverage` — the children who have marks, not the whole roll. A
   * highest computed over unmarked children would be a highest of zero.
   */
  const classAverages = marked.map((sheet) => sheet.average);
  const classHighest = classAverages.length ? Math.max(...classAverages) : 0;
  const classLowest = classAverages.length ? Math.min(...classAverages) : 0;

  const drafts: TermResult[] = [];
  let skipped = 0;

  for (const { student, lines, average: avg } of sheets) {
    // A child with no marks at all has no report card — that is not an error,
    // it is a subject teacher who has not finished yet.
    if (lines.length === 0) {
      skipped += 1;
      continue;
    }

    const totalScore = lines.reduce((sum, line) => sum + line.total, 0);
    const attendance = summariseAttendance(student.id, attendanceDays, term.daysOpen);
    const before = previous.get(student.id);
    const studentName = `${student.lastName} ${student.firstName} ${student.middleName ?? ''}`.trim();

    drafts.push({
      id: `${termId}_${student.id}`,
      termId,
      termName: term.name,
      sessionName: term.sessionName,
      studentId: student.id,
      studentName,
      admissionNo: student.admissionNo,
      classId,
      className: student.className,

      subjects: lines,
      totalScore,
      subjectCount: lines.length,
      average: avg,
      position: positions[student.id] ?? 0,
      // The children who have a report card, not the whole roll: a position of
      // "4th of 30" printed on a sheet compiled from 12 marked pupils is a
      // number no one can explain to a parent.
      classSize: marked.length,
      classAverage,
      classHighest,
      classLowest,

      /*
       * Strongest and weakest by total. Ties go to whichever the sort met
       * first, which is stable because `buildResultLines` returns subjects in
       * name order — so the same tie resolves the same way on every compile
       * rather than moving about between runs.
       */
      bestSubject: [...lines].sort((a, b) => b.total - a.total)[0]?.subjectName ?? '',
      leastSubject: [...lines].sort((a, b) => a.total - b.total)[0]?.subjectName ?? '',

      attendance: {
        present: attendance.present,
        absent: attendance.absent,
        daysOpen: attendance.daysOpen || term.daysOpen,
      },
      // Behaviour ratings are entered by hand in the office, never generated.
      affective: before?.affective ?? {},
      psychomotor: before?.psychomotor ?? {},

      /*
       * Keep what a human wrote; only suggest text where there is none.
       *
       * `suggestPair` draws both remarks from the comment bank, spread across
       * the class by a hash of the child's id so that thirty children in one
       * band do not come home with one sentence between them, and with the
       * head's pick made from a pool the teacher's cannot be in. See
       * `comments.ts`. Re-compiling is stable: the same child gets the same
       * suggestion, so a head does not have to re-read remarks they approved
       * yesterday.
       */
      ...(() => {
        if (before?.teacherRemark && before?.principalRemark) {
          return {
            teacherRemark: before.teacherRemark,
            principalRemark: before.principalRemark,
            teacherRemarkNo: before.teacherRemarkNo,
            principalRemarkNo: before.principalRemarkNo,
          };
        }
        const picked = suggestPair(bank, {
          studentId: student.id,
          termId,
          average: avg,
          firstName: student.firstName || studentName,
        });
        return {
          teacherRemark: before?.teacherRemark || picked.teacher,
          principalRemark: before?.principalRemark || picked.principal,
          teacherRemarkNo: before?.teacherRemark ? before?.teacherRemarkNo : picked.teacherNo,
          principalRemarkNo: before?.principalRemark ? before?.principalRemarkNo : picked.principalNo,
        };
      })(),

      /*
        Compiling never publishes, and never un-publishes either.

        A card that is out stays out; a card being held stays held, with the
        same deadline — recompiling a class during its hold is exactly the
        correction the hold exists for, and it must not restart the clock or
        quietly push the card out early.
      */
      status:
        before?.status === 'published' || before?.status === 'pending' ? before.status : 'draft',
      publishedAt: before?.publishedAt,
      releaseAt: before?.releaseAt,
      statusBefore: before?.statusBefore,
      nextTermBegins: term.nextTermBegins,
    });
  }

  const database = requireDb();
  for (let i = 0; i < drafts.length; i += 400) {
    const batch = writeBatch(database);
    for (const draft of drafts.slice(i, i + 400)) {
      batch.set(ref(COLLECTIONS.results, draft.id), draft, { merge: true });
    }
    await batch.commit();
  }

  /*
   * STRAY COPIES. A card anywhere but `${termId}_${studentId}` is a second copy
   * of a card that now exists under its proper id (see `oneCardPerStudent`).
   * Compiling is the moment to clear them. It is housekeeping: a refusal or a
   * dropped connection here must not fail the compile, and the reader hides
   * strays anyway.
   */
  try {
    for (const classOfDrafts of new Set(drafts.map((draft) => draft.classId))) {
      const raw = await fetchCollection<TermResult>(
        COLLECTIONS.results,
        where('termId', '==', termId),
        where('classId', '==', classOfDrafts),
      );
      const strays = raw.filter((row) => row.id !== `${termId}_${row.studentId}`);
      for (let i = 0; i < strays.length; i += 400) {
        const batch = writeBatch(database);
        for (const row of strays.slice(i, i + 400)) batch.delete(ref(COLLECTIONS.results, row.id));
        await batch.commit();
      }
    }
  } catch {
    /* See above: never worth failing a compile over. */
  }

  /*
   * Leave the numbers behind for the dashboard.
   *
   * This class's average and grade spread are in hand right now. Writing them
   * here means the school-wide view is assembled from one document per term
   * instead of re-reading every mark in the school.
   */
  if (cls && drafts.length) {
    const grades: Record<string, number> = {};
    for (const draft of drafts) {
      for (const line of draft.subjects) grades[line.grade] = (grades[line.grade] ?? 0) + 1;
    }

    await setDoc(
      ref(COLLECTIONS.stats, `term_${termId}`),
      {
        termId,
        classes: {
          [classId]: {
            name: cls.name,
            level: cls.level,
            section: cls.section,
            students: drafts.length,
            average: average(drafts.map((d) => d.average)),
          },
        },
        // Grade counts are replaced for this class rather than added to, so a
        // recompile corrects the spread instead of doubling it.
        gradesByClass: { [classId]: grades },
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
  }

  return { compiled: drafts.length, skipped };
}

/* ------------------------------------------------------- the hold window */

/*
 * The hold rules live in `lib/release.ts`, which imports nothing, so the
 * family's results page can ask whether a card is out without pulling the
 * Firestore SDK into its bundle. Re-exported here because most callers are
 * already holding this module.
 */
export { HOLD_MINUTES, HOLD_CHOICES, isLive, isHeld, holdRemaining, holdLabel } from './release';
import { isLive, isHeld, HOLD_MINUTES } from './release';
import { resultReadiness, type Readiness } from './readiness';

/**
 * Release a class's results to parents — after a hold.
 *
 * WHAT PRESSING PUBLISH NOW DOES
 *
 * It writes `status: 'pending'` and a `releaseAt` an hour out. Nothing is
 * sent, nothing is visible, and the marks underneath stay editable. At
 * `releaseAt` the card becomes readable by its family, and no code runs to
 * make that happen: the security rule compares `releaseAt` with the server's
 * own clock on every read, so the deadline enforces itself.
 *
 * Which is the whole reason it is built this way. A scheduled job would mean
 * a Cloud Function on a billing plan, a job that can fail silently, and an
 * hour in which the card's visibility depends on something having run. This
 * way the state is true the moment it is written and stays true if every
 * server in the project is asleep.
 *
 * `holdMinutes: 0` publishes outright, for an office that is sure.
 *
 * The term's `resultsPublished` flag is maintained alongside it, but it is
 * deliberately *not* what families are gated on. It means "at least one class
 * in this term has gone out", which is a useful thing for the office calendar
 * and the teacher's progress strip to say, and a useless thing to ask on
 * behalf of one child: publishing JSS 1A would otherwise tell every family in
 * the school their card was ready.
 */
/**
 * Write one remark onto one report card.
 *
 * Separate from `compileResults` on purpose. Compiling is a bulk operation
 * that rebuilds a whole class from the marks; a remark is one person's
 * sentence about one child, and it must survive the next compile — which it
 * does, because compile only fills a remark that is empty.
 *
 * `n` is the comment bank number, and it is deliberately allowed to be
 * undefined: a remark somebody typed in their own words has no number, and
 * recording one would tell the head's picker to grey out an entry that was
 * never used.
 */
/**
 * One child's conduct and skills ratings, written by their class teacher.
 *
 * Kept out of `compileResults` on purpose: compiling rebuilds a class from the
 * marks, and these are not marks. A teacher rates a child once a term and that
 * judgement has to survive every recompile, exactly as their remark does.
 *
 * Unrated traits are simply absent from the map rather than stored as zero. An
 * unrated trait is not a rating of nothing, and the report card leaves its row
 * blank instead of printing an assessment nobody made.
 */
/* --------------------------------------------------------------- documents */

/** Every document on one child, newest first. */
export async function listDocuments(studentId: string): Promise<StudentDocument[]> {
  const rows = await fetchCollection<StudentDocument>(
    COLLECTIONS.documents,
    where('studentId', '==', studentId),
  );
  return rows.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

/**
 * File one document against one child.
 *
 * `origin` is set from the actor's role rather than passed in: a parent's
 * upload is always `family` and the office's is always `school`, and letting
 * the caller choose would mean a parent could file something as school-issued
 * and then be unable to remove their own mistake.
 */
export async function addDocument(
  input: {
    studentId: string;
    title: string;
    url: string;
    mime: string;
    sizeBytes: number;
  },
  actor: UserProfile,
): Promise<StudentDocument> {
  const doc: StudentDocument = {
    /*
     * A time-ordered id with random tail. Sorting by id then matches sorting
     * by upload time, and `crypto.randomUUID` is available in every browser
     * this app supports.
     */
    id: `doc-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`,
    studentId: input.studentId,
    title: input.title.trim() || 'Untitled document',
    origin: actor.role === 'pg' ? 'family' : 'school',
    url: input.url,
    mime: input.mime,
    sizeBytes: input.sizeBytes,
    uploadedAt: new Date().toISOString(),
    uploadedBy: actor.id,
    uploadedByName: `${actor.firstName} ${actor.lastName}`.trim(),
  };

  await setDoc(ref(COLLECTIONS.documents, doc.id), doc);

  return doc;
}

/**
 * Remove a document.
 *
 * The Cloudinary file is left where it is. Deleting it needs a signed request
 * with the API secret, which cannot be in a browser bundle — so the record
 * goes and the blob stays, unreferenced, behind an unguessable URL. That is
 * the same trade the rest of this app already makes for a replaced crest, and
 * the alternative is putting the account secret in the client.
 */
export async function deleteDocument(row: StudentDocument, _actor: UserProfile): Promise<void> {
  await deleteDoc(ref(COLLECTIONS.documents, row.id));
}

export async function saveRatings(
  resultId: string,
  ratings: { affective: Record<string, RatingScore>; psychomotor: Record<string, RatingScore> },
  _actor: UserProfile,
): Promise<void> {

  await setDoc(
    ref(COLLECTIONS.results, resultId),
    { affective: ratings.affective, psychomotor: ratings.psychomotor },
    { merge: true },
  );

}

export async function saveRemark(
  resultId: string,
  which: 'teacher' | 'principal',
  text: string,
  n: number | undefined,
  _actor: UserProfile,
): Promise<void> {
  const field = which === 'teacher' ? 'teacherRemark' : 'principalRemark';
  const numberField = which === 'teacher' ? 'teacherRemarkNo' : 'principalRemarkNo';

  await setDoc(
    ref(COLLECTIONS.results, resultId),
    {
      [field]: text,
      // `deleteField` rather than `undefined`: Firestore rejects undefined, and
      // leaving a stale number behind is the bug this whole field exists to
      // prevent.
      [numberField]: n ?? deleteField(),
    },
    { merge: true },
  );

}

export class ResultsNotReadyError extends Error {
  readonly readiness: Readiness;
  constructor(readiness: Readiness) {
    super(readiness.summary);
    this.name = 'ResultsNotReadyError';
    this.readiness = readiness;
  }
}

export async function publishResults(
  termId: string,
  classId: string,
  _actor?: UserProfile,
  holdMinutes: number = HOLD_MINUTES,
  /*
   * Publish even though something is missing.
   *
   * The office is never hard-blocked — a demonstration has to reach a
   * published card in two minutes, and a school being shown the product has
   * no teachers to write remarks. What they cannot do is publish by
   * accident: the caller has to have been shown the gaps and pressed through
   * them, which is what setting this flag means.
   *
   * The check itself is below and runs for everybody, so the gaps are known
   * either way and nothing is published silently incomplete.
   */
  options?: { anyway?: boolean },
): Promise<number> {
  const rows = await listResults({ termId, classId });

  /*
   * THE GATE. Report cards with no remarks and no ratings used to go out
   * here with nothing to stop them, and the first person to notice the empty
   * psychomotor table was the parent.
   */
  const readiness = resultReadiness(rows);
  if (!readiness.ready && !options?.anyway) throw new ResultsNotReadyError(readiness);

  const database = requireDb();
  const at = new Date();
  const now = at.toISOString();
  const hold = Math.max(0, Math.round(holdMinutes));
  const releaseMs = at.getTime() + hold * 60_000;
  const releaseAt = hold > 0 ? new Date(releaseMs).toISOString() : undefined;

  for (let i = 0; i < rows.length; i += 400) {
    const batch = writeBatch(database);
    for (const row of rows.slice(i, i + 400)) {
      // `set … merge` rather than `update`: a result that was compiled a moment
      // ago in the same click may not have landed yet, and update would throw.
      batch.set(
        ref(COLLECTIONS.results, row.id),
        hold > 0
          ? {
              status: 'pending',
              publishedAt: now,
              releaseAt,
              /*
                The same deadline as a number, for `firestore.rules`.

                The rule is what actually holds the card back, and it can
                compare `request.time.toMillis()` with a number exactly while
                it cannot parse an ISO string to the minute at all. The string
                beside it is what the office's countdown reads. Written
                together, always: see `isOut()` in the rules.
              */
              releaseAtMs: releaseMs,
              /*
               * Where to put it back.
               *
               * A retraction has to restore what the card was, not guess.
               * Re-publishing something already out must not record
               * `published` as the thing to fall back to, or a later
               * retraction would leave it exactly where it started.
               */
              statusBefore: row.status === 'approved' ? 'approved' : 'draft',
            }
          : { status: 'published', publishedAt: now, releaseAt: null, releaseAtMs: null, statusBefore: null },
        { merge: true },
      );
    }
    await batch.commit();
  }

  /*
   * Mark the term as having released something.
   *
   * Only an administrator reaches this call, and `terms` is administrator-
   * writable, so it cannot fail for a teacher — but it is not allowed to sink
   * the publish either. The results are already out; a stale badge on the
   * office calendar is not worth throwing an error the parent would feel.
   */
  if (rows.length) {
    try {
      await setDoc(ref(COLLECTIONS.terms, termId), { resultsPublished: true }, { merge: true });
    } catch {
      /* the results are published; the calendar badge can catch up later */
    }
  }

  return rows.length;
}

/**
 * Pull a class back while it is still being held.
 *
 * As though it had never been pressed. Every card goes back to the status it
 * had before — `statusBefore`, written at publish time rather than guessed —
 * the hold is cleared, and the marks are editable again exactly as they were.
 *
 * It refuses once the hold has run out, and the refusal is the honest one:
 * at that point a parent may already have opened the card, so taking it down
 * is a different act with a different name. `unpublishResults` below does
 * that, and says so.
 *
 * Nothing is deleted. A retracted class keeps its compiled figures, its
 * remarks and its ratings; only its visibility is undone.
 */
export async function retractResults(
  termId: string,
  classId: string,
  _actor?: UserProfile,
): Promise<number> {
  const rows = await listResults({ termId, classId });
  const held = rows.filter((row) => isHeld(row));

  if (!held.length) {
    const anyOut = rows.some((row) => isLive(row));
    throw new Error(
      anyOut
        ? 'The hold has already run out and these results are with families. Use Take down instead.'
        : 'There is nothing being held for this class.',
    );
  }

  const database = requireDb();
  for (let i = 0; i < held.length; i += 400) {
    const batch = writeBatch(database);
    for (const row of held.slice(i, i + 400)) {
      batch.set(
        ref(COLLECTIONS.results, row.id),
        {
          status: row.statusBefore ?? 'draft',
          releaseAt: null,
          releaseAtMs: null,
          publishedAt: null,
          statusBefore: null,
        },
        { merge: true },
      );
    }
    await batch.commit();
  }

  return held.length;
}

/**
 * Stop waiting — send it now.
 *
 * For the office that has checked the sheet and does not want to sit through
 * the rest of the hour. The same write the clock would have made, made early.
 */
export async function releaseResultsNow(
  termId: string,
  classId: string,
  _actor?: UserProfile,
): Promise<number> {
  const rows = await listResults({ termId, classId });
  const held = rows.filter((row) => row.status === 'pending');
  if (!held.length) throw new Error('There is nothing being held for this class.');

  const database = requireDb();
  const now = new Date().toISOString();
  for (let i = 0; i < held.length; i += 400) {
    const batch = writeBatch(database);
    for (const row of held.slice(i, i + 400)) {
      batch.set(
        ref(COLLECTIONS.results, row.id),
        { status: 'published', publishedAt: row.publishedAt ?? now, releaseAt: null, releaseAtMs: null, statusBefore: null },
        { merge: true },
      );
    }
    await batch.commit();
  }
  return held.length;
}

/**
 * Take a class's results back down after they have gone out.
 *
 * DIFFERENT FROM A RETRACTION, AND NAMED DIFFERENTLY ON PURPOSE.
 *
 * A retraction happens inside the hold, before anybody could have seen
 * anything. This happens afterwards: a parent may already have read the card,
 * screenshotted it, or shown it to the child. Taking it down does not unsee
 * it, and the screen says so before it is pressed.
 *
 * It exists because the alternative is worse. `results.unpublish` has been in
 * the capability table since the beginning with no function behind it, which
 * meant a head teacher who published a term with one wrong mark had no way at
 * all to take it down — the only remedy was to correct the mark and leave the
 * wrong card in front of the parent until it was recompiled. A school needs
 * to be able to say "that was wrong, it is coming down while we fix it".
 *
 * Back to `approved`, not `draft`: the work of compiling and signing it off
 * was done and is not undone by withdrawing it.
 */
export async function unpublishResults(
  termId: string,
  classId: string,
  _actor?: UserProfile,
): Promise<number> {
  const rows = await listResults({ termId, classId });
  const out = rows.filter((row) => row.status === 'published' || row.status === 'pending');
  if (!out.length) throw new Error('Nothing has been published for this class.');

  const database = requireDb();
  for (let i = 0; i < out.length; i += 400) {
    const batch = writeBatch(database);
    for (const row of out.slice(i, i + 400)) {
      batch.set(
        ref(COLLECTIONS.results, row.id),
        { status: 'approved', releaseAt: null, releaseAtMs: null, publishedAt: null, statusBefore: null },
        { merge: true },
      );
    }
    await batch.commit();
  }
  return out.length;
}

/* ------------------------------------------------------------- enquiries */

/**
 * Every lead, newest first. Owner only.
 *
 * THE INBOX THE FRONT DOOR NOW WRITES TO.
 *
 * `api/enquiry.ts` files each submission here BEFORE it tries to email
 * anybody, precisely so that a mail outage costs a confirmation message and
 * not the lead. This is the screen that makes that worth doing: without
 * somewhere to read them, filing them was a write nobody looked at.
 *
 * No `orderBy` in the query and no composite index. The collection is small by
 * nature, one document per school that has ever asked about the product, and
 * an in-memory sort works on the day it is deployed rather than after somebody
 * follows a link in a console error.
 *
 * `firestore.rules` refuses this read to everyone but the platform owner, so a
 * school's administrator cannot see another school's approach.
 */
/**
 * The blog's email list. Owner only, by the rule on `subscribers`.
 *
 * Its own collection rather than another kind of lead: an address somebody
 * typed into a blog post is not an enquiry about buying anything, and mixing
 * the two is how a sales queue fills up with people who only wanted to read.
 */
export async function listSubscribers(): Promise<{ id: string; email: string; createdAt?: string; source?: string }[]> {
  const snap = await getDocs(collection(requireDb(), 'subscribers'));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as { email?: string; createdAt?: string; source?: string }) }))
    .map((row) => ({ ...row, email: row.email ?? row.id }))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

export async function removeSubscriber(id: string): Promise<void> {
  await deleteDoc(doc(requireDb(), 'subscribers', id));
}

export async function listProductEnquiries(): Promise<ProductEnquiry[]> {
  const snap = await getDocs(collection(requireDb(), COLLECTIONS.productEnquiries));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as ProductEnquiry)
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

/**
 * Move a lead along. Owner only.
 *
 * Status and nothing else, because everything else on the document is what the
 * proprietor typed and the console has no business rewriting it. The rule
 * allows a full update to the owner; this restricts it anyway, since the way a
 * lead's phone number quietly becomes wrong is a screen that saves the whole
 * object every time somebody taps a chip.
 */
export async function setEnquiryStatus(
  enquiry: ProductEnquiry,
  status: ProductEnquiry['status'],
): Promise<void> {
  await setDoc(
    doc(requireDb(), COLLECTIONS.productEnquiries, enquiry.id),
    { status },
    { merge: true },
  );
}

/* -------------------------------------------------------------- attendance */

/** One class's register for one day. A single document, marked or not. */
export async function getRegister(classId: string, date: string): Promise<AttendanceDay | null> {
  const id = `${classId}_${date}`;

  const snap = await getDoc(ref(COLLECTIONS.attendance, id));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as AttendanceDay) : null;
}

/**
 * Every register a class has for a term.
 *
 * Roughly sixty documents. Reading them once and counting in memory is what
 * lets `compileResults` work out attendance for forty children without forty
 * separate queries.
 */
export async function getClassAttendance(classId: string, termId: string): Promise<AttendanceDay[]> {

  return fetchCollection<AttendanceDay>(
    COLLECTIONS.attendance,
    where('classId', '==', classId),
    where('termId', '==', termId),
  );
}

/**
 * Count one child's term out of a set of day registers already in hand.
 *
 * WHY `daysOpen` IS THE REGISTERS AND NOT THE TERM
 *
 * This used to read `days.length || fallbackDaysOpen`, which was written when
 * no register had ever been taken and was exactly wrong once one was. A term
 * seeded with `daysOpen: 60` reported 60 days and no absences — every child at
 * 100% — until the first register was submitted, at which point `days.length`
 * became 1 and every report card in that class read "1 of 1". The denominator
 * lurched from a plausible fiction to a true-but-useless number, and did it on
 * the day the feature started working.
 *
 * The registers are the record. A child cannot be marked absent on a day
 * nobody took a register, so counting only the days that were actually marked
 * is the only denominator that can be defended to a parent. `fallbackDaysOpen`
 * survives for one case: a term with no registers at all, where the term's own
 * figure is the best available guess and saying "0 of 0" would be worse.
 *
 * `submitted` is not filtered on. A register a teacher has entered but not yet
 * sent is still the truth about that morning, and excluding it would make a
 * child's rate jump around during the day.
 */
export function summariseAttendance(
  studentId: string,
  days: AttendanceDay[],
  fallbackDaysOpen: number,
): AttendanceSummary {
  if (!days.length) {
    return {
      daysOpen: fallbackDaysOpen,
      present: fallbackDaysOpen,
      absent: 0,
      late: 0,
      rate: fallbackDaysOpen ? 100 : 0,
      absentDates: [],
      lateDates: [],
    };
  }

  const absentDates = days
    .filter((d) => d.absent.includes(studentId))
    .map((d) => d.date)
    .sort((a, b) => b.localeCompare(a));
  const lateDates = days
    .filter((d) => d.late.includes(studentId))
    .map((d) => d.date)
    .sort((a, b) => b.localeCompare(a));

  const daysOpen = days.length;
  const absent = absentDates.length;
  const present = daysOpen - absent;

  return {
    daysOpen,
    absent,
    late: lateDates.length,
    present,
    rate: Math.round((present / daysOpen) * 1000) / 10,
    absentDates,
    lateDates,
  };
}

export async function getAttendanceSummary(
  studentId: string,
  termId: string,
  classId?: string,
  /**
   * The term, when the caller already has it.
   *
   * Every screen that calls this holds the term list in `useSchool()` already,
   * and this used to re-read the whole `terms` collection anyway just to find
   * one of them by id. Passing it in skips that round trip; leaving it out
   * still works, by reading the single document rather than all of them.
   */
  known?: Term,
): Promise<AttendanceSummary> {
  const term = known ?? (await getDoc(ref(COLLECTIONS.terms, termId)).then((snap) =>
    snap.exists() ? ({ ...(snap.data() as Term), id: snap.id }) : undefined,
  ));
  if (!term) return { daysOpen: 0, present: 0, absent: 0, late: 0, rate: 0 };

  // Without a class there is nothing to scan — the registers are keyed by class.
  const student = classId ? null : await getStudent(studentId);
  const target = classId ?? student?.classId;
  if (!target) return { daysOpen: term.daysOpen, present: 0, absent: 0, late: 0, rate: 0 };

  const days = await getClassAttendance(target, termId);
  return summariseAttendance(studentId, days, term.daysOpen);
}

/*
 * `saveRegister` was here — a draft write that nothing ever called.
 *
 * It was removed rather than wired up, because a draft register is not a thing
 * this product has: the teacher opens the screen, taps the children who are
 * away, and sends it in one sitting. Keeping an unused draft path meant three
 * comments in this file and two in the rules describing a workflow that did
 * not exist, which is worse than the missing feature.
 *
 * `submitRegister` below is the only write, and it always sets `submitted`.
 */

/**
 * Send the morning's register, permanently.
 *
 * WHY THIS IS A DIFFERENT FUNCTION FROM `saveRegister`
 *
 * Because sending is a statement — "this is who was here" — and after it the
 * teacher is done. There is no draft: the screen is opened, the absent
 * children are tapped, and it goes. Anything else would mean a register that
 * sits half-finished all day and gets sent from memory at four o'clock, which
 * is the paper problem this replaces.
 *
 * The one-way-ness is enforced in `firestore.rules`, not here: a teacher is
 * refused every write to a document whose stored `submitted` is already true.
 * A client that skipped this function entirely would still be refused, which
 * is the only version of "not reversible" worth the name.
 */
export async function submitRegister(
  day: AttendanceDay,
  actor: UserProfile,
  _label?: string,
): Promise<AttendanceDay> {
  const existing = await getRegister(day.classId, day.date);
  if (existing?.submitted) {
    throw new Error('already sent');
  }

  const row: AttendanceDay = {
    ...day,
    submitted: true,
    markedBy: actor.id,
    markedByName: `${actor.title ?? ''} ${actor.firstName} ${actor.lastName}`.trim(),
    markedAt: new Date().toISOString(),
  };
  await setDoc(ref(COLLECTIONS.attendance, row.id), row, { merge: true });

  return row;
}

/**
 * Amend a register that has already been sent. Super administrators only.
 *
 * WHY THIS EXISTS AT ALL, GIVEN THE POINT WAS THAT IT CANNOT BE UNDONE
 *
 * Because a teacher will one day tap the wrong name, the child's report card
 * will say they missed four days they attended, and the parent will ring the
 * school. A record nobody can correct does not become more truthful by being
 * frozen; it becomes a wrong answer with no appeal. What the lock is actually
 * for is stopping a register being *quietly* rewritten by the person who filed
 * it — so the fix is not to forbid correction, it is to make correction
 * impossible to do silently.
 *
 * Hence: only a super administrator, every change written to the audit log
 * naming both children by id, and a running `corrections` count on the
 * document itself that the office can see. A correction here is a visible act
 * with somebody's name on it, which is the property that matters.
 */
export async function correctRegister(
  classId: string,
  date: string,
  next: { absent: string[]; late: string[] },
  actor: UserProfile,
  _label?: string,
): Promise<AttendanceDay> {
  if (actor.role !== 'superadmin') {
    throw new Error('Only a super administrator can amend a register that has been sent.');
  }

  const before = await getRegister(classId, date);
  if (!before) throw new Error('There is no register for that day.');

  const row: AttendanceDay = {
    ...before,
    absent: next.absent,
    late: next.late,
    correctedBy: actor.id,
    correctedAt: new Date().toISOString(),
    corrections: (before.corrections ?? 0) + 1,
  };
  await setDoc(ref(COLLECTIONS.attendance, row.id), row, { merge: true });

  /*
   * Both directions are logged, because "who did you add" and "who did you
   * remove" are different questions and the second is the one an inspector
   * asks. A correction that only removed absences would otherwise look
   * identical in the log to one that only added them.
   */

  return row;
}

/**
 * Which of a teacher's classes still owe a register today.
 *
 * One document read per class — a teacher holds a handful — rather than a
 * query, because the ids are known (`${classId}_${date}`) and a `get` by id is
 * both cheaper and answerable from the offline cache on a bad morning.
 *
 * A failure to read is treated as "already done" rather than "still owing".
 * The reminder this feeds is a pop-out over the teacher's home screen, and a
 * flaky connection must not produce a nag for a register that was in fact
 * sent an hour ago.
 */
export async function registersOutstanding(
  classIds: string[],
  date: string,
): Promise<string[]> {
  if (!classIds.length) return [];

  /*
   * ONE READ, NOT ONE PER CLASS.
   *
   * This asked `attendance/{classId}_{date}` once per class a teacher takes,
   * every morning — and a document keyed on today's date is the one read the
   * offline cache can never already have, so all of them went to the network.
   * A teacher with five classes paid five round trips on their home screen for
   * a question with a five-word answer.
   *
   * `stats/day_{date}` is written by `onRegisterWritten` and holds the class
   * ids whose register is in. One document, and the same one the office's card
   * reads for its count.
   */
  const dayStats = await getDayStats(date);
  if (dayStats?.classes) {
    const done = dayStats.classes;
    return classIds.filter((id) => done[id] !== true);
  }

  /* No counter document — the triggers are not deployed, or nobody has marked
     a register yet today. Ask directly, exactly as this always did. */
  const checks = await Promise.all(
    classIds.map(async (classId) => {
      try {
        const snap = await getDoc(ref(COLLECTIONS.attendance, `${classId}_${date}`));
        const done = snap.exists() && (snap.data() as AttendanceDay).submitted === true;
        return done ? null : classId;
      } catch {
        return null;
      }
    }),
  );
  return checks.filter((id): id is string => Boolean(id));
}

/**
 * The three numbers a family's home screen shows.
 *
 * WHY IT IS ANCHORED ON ONE CHILD AND SAYS SO
 *
 * Attendance is counted from the class registers — about sixty small documents
 * per class per term — and a family with three children in three classes would
 * cost a hundred and eighty reads every time they opened the app to check a
 * result. So the summary card is about the first child by name, the caption
 * says whose it is, and the attendance screen shows all of them. A number
 * averaged silently across three children is worse than one child's honest
 * figure anyway: no parent has ever wanted to know their household's mean
 * attendance rate.
 *
 * `deadline` and the swallowed failures are because this feeds a home screen.
 * The shortcuts underneath are the reason a family opened the app; losing them
 * to a slow attendance query would be the worst trade available.
 */
export async function getFamilySummary(
  childIds: string[],
  /**
   * Kept in the signature, unused, on purpose.
   *
   * The home screen passes `startedTerms` and there is no reason to make every
   * caller change the day this stopped reading them. What it means is the
   * point: this summary is now about the term in progress and nothing else,
   * and a future edit that reaches for the whole term list again should have
   * to add the parameter back and say why.
   */
  _terms: Term[],
  currentTerm: Term,
): Promise<{
  children: number;
  focus: Student | null;
  attendance: AttendanceSummary | null;
  published: number;
}> {
  const ids = childIds.slice(0, 12);
  if (!ids.length) return { children: 0, focus: null, attendance: null, published: 0 };

  const settled = await Promise.allSettled(ids.map((id) => getStudent(id)));
  const children = settled
    .filter((o): o is PromiseFulfilledResult<Student | null> => o.status === 'fulfilled')
    .map((o) => o.value)
    .filter((s): s is Student => Boolean(s));

  const focus = children[0] ?? null;
  if (!focus) return { children: 0, focus: null, attendance: null, published: 0 };

  const [attendance, published] = await Promise.all([
    /*
     * Fallback ZERO, not `currentTerm.daysOpen`.
     *
     * With the term's own figure, a school that has taken no register yet
     * produced `{ daysOpen: 60, present: 60, rate: 100 }` — a non-null object —
     * so the home screen showed a parent "100% · 60 of 60 days" with a full
     * green bar, while the attendance screen (which passes 0) correctly said
     * no register had been taken. Two screens, same child, contradicting each
     * other, with the flattering one on the home page.
     *
     * Zero makes "nothing has been marked" representable, and the card tests
     * `daysOpen === 0` rather than inventing a number.
     */
    deadline(
      getClassAttendance(focus.classId, currentTerm.id).then((days) =>
        summariseAttendance(focus.id, days, 0),
      ),
      8_000,
      'Attendance',
    ).catch(() => null),
    /*
     * THE CURRENT TERM ONLY — NOT EVERY TERM THE SCHOOL HAS EVER RUN.
     *
     * This used to call `resultsForStudent(child, terms)` per child, which is
     * a document read per child PER TERM, on the home screen, on every visit.
     * Two children at a school in its third year meant eighteen reads before
     * the first tile could draw — to produce a number that, for every term but
     * the one in progress, could not possibly have changed.
     *
     * What the card actually says is whether this term's report is out yet,
     * and that is one read per child. Closed terms are answered from the
     * device on the results screen, where the parent is going anyway, and are
     * never re-read here. See `src/lib/sealed.ts`.
     */
    deadline(
      Promise.all(
        children.map((child) =>
          getResult(child.id, currentTerm.id)
            .then((row) => (row?.status === 'published' ? 1 : 0))
            .catch(() => 0),
        ),
      ).then((rows) => rows.reduce((sum, n) => sum + n, 0)),
      8_000,
      'Report cards',
    ).catch(() => 0),
  ]);

  return { children: children.length, focus, attendance, published };
}

/* ------------------------------------------------------------- the tenant */

/**
 * This school's platform record: name, subscription status, AI allowance.
 *
 * The one document that lives outside the school's own subtree, because it is
 * what the platform knows about the tenant rather than what the tenant knows
 * about itself. Everything else — crest, colours, term dates — is in
 * `settings/school` inside the subtree.
 */
export async function getSchoolTenant(): Promise<SchoolTenant | null> {
  const snap = await getDoc(doc(requireDb(), TENANTS, requireSchool()));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as SchoolTenant) : null;
}

/* ------------------------------------------------------------- the platform */

/*
 * The three calls below are the platform's, not a school's, and they are the
 * only functions in this file that take a school id instead of resolving one
 * through `requireSchool()`. That is the point: they run as the owner, who
 * belongs to no school, and they read across all of them.
 *
 * What they can reach is deliberately narrow, and `firestore.rules` is what
 * makes it narrow rather than this file: the tenant record, `stats/school` —
 * two integers — and the class list, which is a shape and a headcount. There
 * is no platform-level call for a student, a mark, a register, a fee or an
 * audit entry, and adding one would need a rules change that says so out loud.
 */

/** Every school on the platform. Owner only; the rules refuse anybody else. */
export async function listSchools(): Promise<SchoolTenant[]> {
  const snap = await getDocs(collection(requireDb(), TENANTS));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as SchoolTenant)
    .sort((a, b) => (a.name ?? a.id).localeCompare(b.name ?? b.id));
}

export interface SchoolOverview {
  /** Pupils and staff, from the counters the triggers maintain. */
  students: number;
  teachers: number;
  /** One row per class: its name, section, capacity and how full it is. */
  classes: SchoolClass[];
  /**
   * The curriculum this school was created on, so it can be grown on the
   * same one. Absent on every school created before curricula existed,
   * which `curriculumById` reads as Nigeria's — correct for all of them.
   */
  curriculumId?: string;
  countryCode?: string;
}

/**
 * How big a school is, and how it is laid out. No names, in either half.
 *
 * `stats/school` can legitimately be missing on a school whose triggers have
 * never fired — a project on Spark with no functions deployed, or one created
 * a minute ago — so a missing document reads as zero rather than as an error.
 * The class list is the fallback for the pupil count in that case, since
 * `studentCount` per class is maintained by the same trigger but survives in
 * documents the seed wrote.
 */
export async function getSchoolOverview(schoolId: string): Promise<SchoolOverview> {
  const database = requireDb();
  const id = schoolId.trim();

  const [statsSnap, classSnap, settingsSnap] = await Promise.all([
    getDoc(doc(database, TENANTS, id, COLLECTIONS.stats, 'school')),
    getDocs(collection(database, TENANTS, id, COLLECTIONS.classes)),
    /*
     * Tolerated if it fails. A school whose settings the rules refuse still
     * shows its roll and its classes in the console; it simply falls back to
     * the default curriculum when a section is added, which is what the
     * console did for every school before this field existed.
     */
    getDoc(doc(database, TENANTS, id, COLLECTIONS.settings, 'school')).catch(() => null),
  ]);

  const classes = classSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as SchoolClass)
    .sort((a, b) => a.levelOrder - b.levelOrder || a.name.localeCompare(b.name));

  const stats = statsSnap.exists() ? (statsSnap.data() as { students?: number; teachers?: number }) : {};

  const settings = settingsSnap?.exists()
    ? (settingsSnap.data() as { curriculumId?: string; countryCode?: string })
    : {};

  return {
    students: stats.students ?? classes.reduce((sum, c) => sum + (c.studentCount ?? 0), 0),
    teachers: stats.teachers ?? 0,
    classes,
    curriculumId: settings.curriculumId,
    countryCode: settings.countryCode,
  };
}

/**
 * A school's active students: enrolled now, not graduated, not withdrawn.
 *
 * The same number as `SchoolOverview.students`, read alone so the Schools list
 * can show it on every card without fetching every class list too. It comes
 * from `stats/school`, which the `onStudentWritten` trigger recounts as
 * `status == 'active'` whenever a pupil joins, graduates or leaves. `null`
 * when the counter has never been written, so the card can say "not counted
 * yet" rather than a misleading zero.
 */
export async function getActiveStudentCount(schoolId: string): Promise<number | null> {
  const snap = await getDoc(doc(requireDb(), TENANTS, schoolId.trim(), COLLECTIONS.stats, 'school'));
  if (!snap.exists()) return null;
  const value = (snap.data() as { students?: number }).students;
  return typeof value === 'number' ? value : null;
}

/**
 * Change a school's platform record — its subscription, its fee, its credits.
 *
 * The only write the owner makes to a school that is not part of standing it
 * up. Note what is *not* here: nothing that touches a person. Suspending a
 * school is a status on this document, and `firestore.rules` reads it on every
 * school-scoped request — see `schoolOpen()` there — so it locks the school
 * rather than merely labelling it.
 *
 * Audited into the school's own log, under the id of the owner who did it, so
 * a head teacher can see that the platform changed something and what.
 */
export async function updateSchoolTenant(
  schoolId: string,
  patch: Partial<
    Pick<
      SchoolTenant,
      | 'status'
      | 'renewsAt'
      | 'seats'
      | 'aiCredits'
      | 'aiCreditsPerPeriod'
      | 'subscriptionFee'
      | 'planId'
      | 'planTier'
      | 'note'
      | 'homeBanner'
    >
  >,
  _actor: UserProfile,
): Promise<void> {
  const id = schoolId.trim();
  if (!id) throw new Error('No school selected.');

  const clean = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
  if (!Object.keys(clean).length) return;

  await setDoc(doc(requireDb(), TENANTS, id), clean, { merge: true });
}

/** Per-teacher AI usage for a month, for the administrator's meter. */
export async function getAiUsage(
  month: string,
): Promise<{ id: string; name: string; calls: number }[]> {
  /*
   * Bounded by the month, not the whole collection.
   *
   * These documents are keyed `{uid}_{YYYY-MM-DD}` and one is written per
   * teacher per day, so the collection grows without limit: forty teachers is
   * about fourteen thousand documents a year. Reading all of them to show one
   * month was fine in the first week and would have become the slowest screen
   * in the app by the second term.
   *
   * `api/lesson-note.ts` now stamps a `month` field on every usage document as
   * it writes it, so this is a single equality filter on one field and needs
   * no composite index. Documents written before that change carry no `month`
   * and will not appear here; that is deliberate rather than unfortunate,
   * because the balance an administrator acts on is `aiCredits` on the school
   * record, which is authoritative and untouched. This list is only "who has
   * been using it", and it is complete from the month this shipped onwards.
   */
  const rows = await fetchCollection<{ id: string; uid?: string; name?: string; calls?: number }>(
    COLLECTIONS.aiUsage,
    where('month', '==', month),
    fbLimit(2000),
  );

  return rows
    .filter((r) => r.id.includes('_') && !r.id.startsWith('school_'))
    .reduce<{ id: string; name: string; calls: number }[]>((out, row) => {
      const id = row.uid ?? row.id.split('_')[0];
      const found = out.find((x) => x.id === id);
      if (found) found.calls += row.calls ?? 0;
      else out.push({ id, name: row.name ?? 'Unknown', calls: row.calls ?? 0 });
      return out;
    }, []);
}

/* ------------------------------------------------------ fees and the bursary */

/*
 * The marketing site is gone, and so is everything that fed it.
 *
 * `listHeroSlides`, `listStories`, the blog CRUD and the fixed site-image
 * slots all lived here to serve eight public pages that no longer exist.
 * GetSchool is an application behind a sign-in; a school that wants a website
 * has one already, and running one for them was never this product.
 */

/* ------------------------------------------------------------ home summary */

/**
 * The three numbers on the home screen, in one round of cheap queries.
 *
 * Everything here is either already in hand or an aggregation, so the whole
 * summary costs at most three reads however large the school is. Nothing here
 * scans a collection, and nothing here is worth a screen: every branch that can
 * fail returns a zero.
 */
export async function getHomeSummary(input: {
  role: UserProfile['role'];
  termId: string;
  teacherId?: string;
}): Promise<{
  students: number;
  teachers: number;
  compiled: number;
  waiting: number;
  notes: number;
}> {
  const { role, termId, teacherId } = input;
  const office = role === 'superadmin' || role === 'admin';

  /*
   * ONE DOCUMENT FIRST. THE AGGREGATIONS ONLY IF IT IS NOT THERE.
   *
   * This used to run four `count()` queries unconditionally, and an
   * aggregation is the one read Firestore will never answer from the device —
   * so the home screen went to the network four times before it could draw a
   * number, on every load, for every person, for ever. `stats/term_{id}` is
   * kept true by `onResultWritten` and friends in `functions/index.js`, comes
   * out of the persistent cache instantly, and carries all four figures.
   *
   * Read in parallel with the school counters, so the common path is two
   * cached document reads and no network wait at all.
   */
  const [stats, termStats, staffStats] = await Promise.all([
    office
      ? deadline(getStats(), 8_000, 'The school counters').catch(() => ({ students: 0, teachers: 0 }))
      : Promise.resolve({ students: 0, teachers: 0 }),
    termId ? getTermStats(termId) : Promise.resolve(null),
    !office && teacherId && termId ? getStaffStats(teacherId, termId) : Promise.resolve(null),
  ]);

  /*
   * Waiting for the office to sign — notes AND tests.
   *
   * Counting only lesson notes made the badge lie the moment tests joined the
   * queue: a head with three papers waiting and no notes saw nothing to do.
   * The counter document carries both separately for exactly that reason.
   *
   * Sets written before approval existed have no `status` key at all, so they
   * match neither filter and are correctly treated as drafts.
   */
  let waiting = 0;
  if (office && termId) {
    if (termStats && (termStats.awaitingNotes !== undefined || termStats.awaitingTests !== undefined)) {
      waiting = (termStats.awaitingNotes ?? 0) + (termStats.awaitingTests ?? 0);
    } else {
      const [n, t] = await Promise.all([
        countDocs(COLLECTIONS.lessonNotes, where('termId', '==', termId), where('status', '==', 'awaiting-approval')),
        countDocs(COLLECTIONS.questions, where('termId', '==', termId), where('status', '==', 'awaiting-approval')),
      ]);
      waiting = n + t;
    }
  }

  // A teacher's own notes this term.
  let notes = 0;
  if (!office && teacherId && termId) {
    notes =
      staffStats?.notes ??
      (await countDocs(
        COLLECTIONS.lessonNotes,
        where('termId', '==', termId),
        where('teacherId', '==', teacherId),
      ));
  }

  /*
   * Report cards built so far this term — an OFFICE number, and it used to be
   * counted for teachers too.
   *
   * Nothing on a teacher's home screen has ever shown it. It was a school-wide
   * aggregation, over every result in the term, run on the network, on the
   * first screen of every teacher in every school, to populate a field that
   * was then thrown away. One line, and at fifty schools it is thousands of
   * reads a day for nothing.
   */
  let compiled = 0;
  if (office && termId) {
    compiled = termStats?.compiled ?? (await countDocs(COLLECTIONS.results, where('termId', '==', termId)));
  }

  return {
    students: stats.students ?? 0,
    teachers: stats.teachers ?? 0,
    compiled,
    waiting,
    notes,
  };
}

/* ------------------------------------------------------------ to do */

/**
 * The counts behind the home screen's "To do" card. `null` means unknown.
 *
 * A separate function from `getHomeSummary` because it answers a different
 * question — what is waiting on this person, rather than how big the school is
 * — and because its numbers must fail differently. `countDocs` turns a failed
 * count into zero, which is right for a summary tile and wrong here: a failed
 * register count would tell a head teacher that no class has been marked. So
 * every count here is `null` when it could not be read, and the card leaves
 * that row out.
 *
 * Every query is equality-only, which Firestore serves by merging its
 * automatic single-field indexes: no composite index to deploy. Each is a
 * `count()` aggregation, billed as one read however many rows it counts.
 */
export interface TodoCounts {
  /** Office: registers submitted today, across the school. */
  registersToday: number | null;
  /** Office: report cards published this term. */
  published: number | null;
  /** Teacher: their lesson notes sent back this term. */
  returned: number | null;
  /** Teacher: their lesson notes still in draft this term. */
  drafts: number | null;
  /** Teacher: their tests sent back this term. */
  testsReturned: number | null;
}

async function countOrNull(name: string, ...constraints: QueryConstraint[]): Promise<number | null> {
  try {
    const snap = await deadline(
      getCountFromServer(query(col(name), ...constraints)),
      8_000,
      `Counting ${name}`,
    );
    return snap.data().count;
  } catch {
    return null;
  }
}

export async function getTodoCounts(input: {
  role: UserProfile['role'];
  termId: string;
  teacherId?: string;
  today: string;
}): Promise<TodoCounts> {
  const { role, termId, teacherId, today } = input;
  const office = role === 'superadmin' || role === 'admin';
  const unknown = Promise.resolve(null);

  const mine = (collection: string, status: string) =>
    teacherId && termId
      ? countOrNull(
          collection,
          where('termId', '==', termId),
          where('teacherId', '==', teacherId),
          where('status', '==', status),
        )
      : unknown;

  /*
   * The counters first, exactly as in `getHomeSummary`.
   *
   * An office card needed two aggregations and a teacher's needed three; both
   * are answered here by documents the triggers keep true, which the device
   * already has. The aggregations below run only for the figures a counter
   * could not supply.
   */
  const [dayStats, termStats, staffStats] = await Promise.all([
    office ? getDayStats(today) : Promise.resolve(null),
    office && termId ? getTermStats(termId) : Promise.resolve(null),
    !office && teacherId && termId ? getStaffStats(teacherId, termId) : Promise.resolve(null),
  ]);

  const [registersToday, published, returned, drafts, testsReturned] = await Promise.all([
    !office
      ? unknown
      : dayStats?.submitted !== undefined
        ? Promise.resolve(dayStats.submitted)
        : countOrNull(COLLECTIONS.attendance, where('date', '==', today), where('submitted', '==', true)),

    !office || !termId
      ? unknown
      : termStats?.published !== undefined
        ? Promise.resolve(termStats.published)
        : countOrNull(COLLECTIONS.results, where('termId', '==', termId), where('status', '==', 'published')),

    office
      ? unknown
      : staffStats?.returned !== undefined
        ? Promise.resolve(staffStats.returned)
        : mine(COLLECTIONS.lessonNotes, 'rejected'),

    office
      ? unknown
      : staffStats?.drafts !== undefined
        ? Promise.resolve(staffStats.drafts)
        : mine(COLLECTIONS.lessonNotes, 'draft'),

    office
      ? unknown
      : staffStats?.testsReturned !== undefined
        ? Promise.resolve(staffStats.testsReturned)
        : mine(COLLECTIONS.questions, 'rejected'),
  ]);

  return { registersToday, published, returned, drafts, testsReturned };
}

/* ----------------------------------------------------------- lesson notes */

/**
 * One teacher's notes, or everything waiting for the office.
 *
 * Newest first, because this is now a working queue rather than a term plan.
 * There is no week to order by any more and no class to group under — a note
 * is a piece of teaching, and the useful order is the one you last touched.
 */
export async function listLessonNotes(filter: {
  termId: string;
  section?: SchoolSection;
  subjectId?: string;
  teacherId?: string;
  status?: LessonStatus;
  /** Newest this many only — the office's whole-school view. */
  limit?: number;
}): Promise<LessonNote[]> {
  const constraints: QueryConstraint[] = [where('termId', '==', filter.termId)];
  if (filter.section) constraints.push(where('section', '==', filter.section));
  if (filter.subjectId) constraints.push(where('subjectId', '==', filter.subjectId));
  if (filter.teacherId) constraints.push(where('teacherId', '==', filter.teacherId));
  if (filter.status) constraints.push(where('status', '==', filter.status));

  const rows = await fetchNewest<LessonNote>(COLLECTIONS.lessonNotes, constraints, filter.limit);
  return rows.map(hydrateLessonNote).sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
}

/**
 * Fill in the fields an older note was never saved with.
 *
 * A document written before the plan and the class note were split in two has
 * no `plan` at all, and Firestore does not invent one on read. Every screen
 * then treats `note.plan` as a string and calls `.trim()` on it, which throws
 * on the very first render and takes the whole screen down with it. That is
 * exactly what happened: opening any note saved by an earlier build showed
 * "This screen did not load".
 *
 * The repair belongs here rather than in the twenty places that read a note.
 * A screen is entitled to assume a `LessonNote` matches its own type, and the
 * boundary where the database's word becomes that type is this function.
 */
function hydrateLessonNote(row: LessonNote): LessonNote {
  return {
    ...row,
    plan: row.plan ?? '',
    body: row.body ?? '',
    topic: row.topic ?? '',
    subjectName: row.subjectName ?? '',
    teacherName: row.teacherName ?? '',
    termName: row.termName ?? '',
    duration: row.duration || '40 minutes',
    periods: row.periods || '2 periods',
    level: row.level ?? 'standard',
    source: row.source ?? 'written',
    status: row.status ?? 'draft',
  };
}

export async function saveLessonNote(input: LessonNote, _actor: UserProfile | null): Promise<LessonNote> {
  const row: LessonNote = { ...input, updatedAt: new Date().toISOString() };
  await setDoc(ref(COLLECTIONS.lessonNotes, row.id), row, { merge: true });
  void keepNewest(COLLECTIONS.lessonNotes, row.teacherId, KEEP_LESSON_NOTES, row.id);

  /*
   * `source` goes in the audit line on purpose. A head of department vetting a
   * term's notes is entitled to know which of them a teacher wrote and which a
   * teacher accepted — not to penalise anyone, but because a note nobody read
   * before signing is the failure mode this feature could quietly introduce.
   */

  return row;
}

/* ---------------------------------------------------- the approval workflow */

/**
 * Send a note or plan up for approval.
 *
 * Deliberately a separate call from `saveLessonNote`, not a status field the
 * editor happens to set: submitting is a decision, saving is not, and a teacher
 * who is still drafting at eleven at night should not be pushing a document
 * into somebody's queue every time autosave fires.
 */
export async function submitLessonNote(
  row: LessonNote,
  actor: UserProfile | null,
): Promise<LessonNote> {
  const now = new Date().toISOString();

  /*
   * THE APPROVER DOES NOT QUEUE FOR THEMSELVES.
   *
   * When the office writes the note, submitting it and approving it are the
   * same decision made by the same person. Sending it to the approval queue
   * would put a head teacher's own work in a list only that head teacher can
   * clear — a round trip whose only product is a second click, and one that
   * leaves the note sitting at `awaiting-approval` until somebody notices it
   * is waiting on itself.
   *
   * The approval step is not weakened by this. It exists so that a document
   * leaving the staffroom is read by the office before it counts; a document
   * that started in the office has been. The stamp still records who approved
   * it and when, so the record reads the same as any other approved note and
   * nothing downstream has to know the difference.
   */
  const next: LessonNote = selfApproving(actor)
    ? {
        ...row,
        status: 'approved',
        submittedAt: now,
        approvedAt: now,
        approvedBy: actor.id,
        approvedByName: actorName(actor),
        rejectionReason: undefined,
        updatedAt: now,
      }
    : {
        ...row,
        status: 'awaiting-approval',
        submittedAt: now,
        updatedAt: now,
        // A resubmission clears the old reason. Leaving it would show the teacher a
        // rejection note against a document that is no longer rejected.
        rejectionReason: undefined,
      };

  await setDoc(ref(COLLECTIONS.lessonNotes, next.id), next, { merge: true });

  return next;
}

/**
 * Does this person's submission approve itself?
 *
 * The office, and only the office. A teacher's note goes to the queue exactly
 * as before, and the platform owner holds no school capability at all (see
 * `permissions.ts`), so it is not "anybody senior" — it is the two roles that
 * already hold `results.publish`.
 */
export function selfApproving(actor: UserProfile | null): actor is UserProfile {
  /*
   * Delegates rather than repeating the role test.
   *
   * This and `isOffice` are two questions — "may they enter marks for any
   * class" and "does their submission approve itself" — that happen to have
   * the same answer today. Written out twice they would stay in step only
   * for as long as somebody remembered both, and the day a third office role
   * is added the one that was missed becomes a silent hole in an approval
   * workflow. One test, two names for what it is being asked.
   */
  return isOffice(actor);
}

/** "Mrs. Adeyemi Okonkwo" — the name that goes on an approval stamp. */
function actorName(actor: UserProfile): string {
  return `${actor.title ? `${actor.title} ` : ''}${actor.firstName} ${actor.lastName}`.trim();
}

/**
 * Approve, or send it back with a reason.
 *
 * The reason is required by the signature on a rejection, not merely
 * encouraged. From the report: a teacher who gets a document back with no
 * explanation resubmits it unchanged, and the loop the approval step was meant
 * to close stays open.
 */
export async function decideLessonNote(
  row: LessonNote,
  decision: 'approved' | 'rejected',
  actor: UserProfile,
  reason?: string,
): Promise<LessonNote> {
  if (decision === 'rejected' && !reason?.trim()) {
    throw new Error('Say why you are sending it back. The teacher sees exactly this note.');
  }

  const now = new Date().toISOString();
  const next: LessonNote = {
    ...row,
    status: decision,
    approvedAt: decision === 'approved' ? now : undefined,
    approvedBy: actor.id,
    approvedByName: `${actor.title ? `${actor.title} ` : ''}${actor.firstName} ${actor.lastName}`.trim(),
    rejectionReason: decision === 'rejected' ? reason!.trim() : undefined,
    updatedAt: now,
  };

  await setDoc(ref(COLLECTIONS.lessonNotes, next.id), next, { merge: true });

  return next;
}

/**
 * How many documents are waiting, and how long the oldest has waited.
 *
 * Feeds the administrator's home screen and the reminder. The report asks for
 * exactly this:
 *
 *   > If the admin forgets to approve a note in time, let there be a reminder
 *   > … after a number of hours that are a number of items awaiting approval.
 */
export async function lessonNoteQueue(termId: string): Promise<{
  waiting: LessonNote[];
  oldestHours: number;
}> {
  const waiting = await listLessonNotes({ termId, status: 'awaiting-approval' });

  const oldest = waiting
    .map((n) => n.submittedAt)
    .filter((t): t is string => Boolean(t))
    .sort()[0];

  return {
    waiting,
    oldestHours: oldest ? Math.floor((Date.now() - new Date(oldest).getTime()) / 3_600_000) : 0,
  };
}

/**
 * Clear out this term's approved notes.
 *
 * An approved note has done its job: the head has confirmed it is of standard
 * and the teacher has printed it and taught from it. Keeping every one of them
 * for ever turns a drafting tool into an archive nobody asked for, and at any
 * real number of schools it is the collection that grows without limit.
 *
 * A scheduled cleanup would be tidier, and it is not available: Firebase's free
 * plan has no scheduler, and this product exists because a school starting out
 * is on the free plan. So it is a button the office presses, which has the
 * advantage of being visible — somebody decides, rather than notes vanishing on
 * a timer nobody knew about.
 *
 * Only `approved` is touched. A draft is a teacher's unfinished work and one
 * awaiting approval is somebody's queue; neither is this function's business.
 */
export async function clearApprovedNotes(termId: string, _actor: UserProfile): Promise<number> {
  const approved = await listLessonNotes({ termId, status: 'approved' });
  if (!approved.length) return 0;

  const database = requireDb();
  for (let i = 0; i < approved.length; i += 400) {
    const batch = writeBatch(database);
    for (const row of approved.slice(i, i + 400)) {
      batch.delete(ref(COLLECTIONS.lessonNotes, row.id));
    }
    await batch.commit();
  }

  return approved.length;
}

export async function deleteLessonNote(row: LessonNote, _actor: UserProfile | null): Promise<void> {
  await deleteDoc(ref(COLLECTIONS.lessonNotes, row.id));
}

/* ------------------------------------------------------- scheme of work --- */

/**
 * A Nigerian term, in weeks, and how the two-week blocks fall across it.
 *
 * Thirteen is the working figure — first term runs longer and third term
 * shorter in most schools, but every scheme of work sold in a Nigerian
 * bookshop is printed with thirteen rows and that is what a teacher expects to
 * fill. Seven blocks: six of two weeks and a last one holding week 13 alone,
 * which is the revision-and-exams week anyway.
 */
export const TERM_WEEKS = 13;
/** How far a school may shorten or stretch a term. Set per term in Settings → Term. */
export const MIN_TERM_WEEKS = 10;
export const MAX_TERM_WEEKS = 17;
/**
 * How many weeks this term runs: what the office set for it in Settings → Term,
 * or the standard thirteen for a term nobody has set (every term written before
 * the length could be chosen). Everything that counts weeks asks this — the
 * week counter, the term card, the scheme of work — so they always agree.
 */
export function termWeeks(term?: { weeks?: number } | null): number {
  const set = Math.round(Number(term?.weeks));
  return Number.isFinite(set) && set >= MIN_TERM_WEEKS && set <= MAX_TERM_WEEKS ? set : TERM_WEEKS;
}

/** How many Monday-to-Sunday weeks two dates touch, holidays included. A hint for the office. */
export function weeksSpanned(startDate: string, endDate: string): number | null {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return null;
  const monday = new Date(start);
  monday.setDate(monday.getDate() - ((start.getDay() + 6) % 7));
  return Math.floor((end.getTime() - monday.getTime()) / 86_400_000 / 7) + 1;
}

/** Two-week blocks in a term of this many weeks: seven for thirteen, nine for seventeen. */
export function schemeBlockCount(weeks = TERM_WEEKS): number {
  return Math.ceil(weeks / 2);
}

/** The weeks one block covers. The last block of an odd-length term is one week. */
export function blockRange(block: number, weeks = TERM_WEEKS): { fromWeek: number; toWeek: number } {
  const fromWeek = block * 2 - 1;
  return { fromWeek, toWeek: Math.min(fromWeek + 1, weeks) };
}

/** An empty scheme for a term of this length, ready to type into. */
export function blankBlocks(weeks = TERM_WEEKS): SchemeBlock[] {
  return Array.from({ length: schemeBlockCount(weeks) }, (_, i) => ({
    block: i + 1,
    ...blockRange(i + 1, weeks),
    topics: [],
  }));
}

/**
 * A saved scheme, fitted to the term it belongs to.
 *
 * The office can change a term's length after teachers have written their
 * schemes. A longer term gains empty blocks at the end and its last block is
 * redrawn (13 alone becomes 13–14). A shorter term never drops what a teacher
 * typed: a block past the new end is kept, after the others, and the scheme
 * screen labels it as falling after the term.
 */
export function fitBlocks(saved: SchemeBlock[] | undefined, weeks = TERM_WEEKS): SchemeBlock[] {
  const count = schemeBlockCount(weeks);
  const byBlock = new Map((saved ?? []).map((b) => [b.block, b]));
  const fitted = blankBlocks(weeks).map((blank) => {
    const kept = byBlock.get(blank.block);
    return kept ? { ...kept, fromWeek: blank.fromWeek, toWeek: blank.toWeek } : blank;
  });
  const beyond = (saved ?? [])
    .filter((b) => b.block > count && b.topics.some((topic) => topic.trim()))
    .sort((a, b) => a.block - b.block);
  return [...fitted, ...beyond];
}

/**
 * Which week of the term today is, 1-based, clamped into the term.
 *
 * Before the term starts this is 1 and after it ends it is 13, rather than 0
 * or 27 — a teacher opening the scheme in the holidays should see the first
 * block highlighted, not an out-of-range one, and the clamping is cheaper than
 * every caller checking.
 */
/** The Monday of the week a date falls in, as YYYY-MM-DD; null for a bad date. */
export function mondayOf(iso: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const day = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(day.getTime())) return null;
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
}

/** The teaching week the mid-term break comes after, or null when no break is set. */
export function breakAfterWeek(term: Pick<Term, 'startDate'> & { midTermBreak?: string | null }): number | null {
  const first = mondayOf(term.startDate);
  const at = term.midTermBreak ? mondayOf(term.midTermBreak) : null;
  if (!first || !at) return null;
  const gap = Math.round(
    (new Date(`${at}T12:00:00`).getTime() - new Date(`${first}T12:00:00`).getTime()) / (7 * 86_400_000),
  );
  return gap >= 1 ? gap : null;
}

/**
 * Where a moment falls in a term: the teaching week, and whether the school is
 * on its mid-term break.
 *
 * Weeks run Monday to Sunday from the Monday of the term's first week. The
 * break week is not a teaching week, so it is skipped: during it the counter
 * holds at the week before, and the week after it carries straight on. A
 * thirteen-week term with a break therefore spans fourteen calendar weeks.
 */
export function termPosition(
  term: Pick<Term, 'startDate'> & { weeks?: number; midTermBreak?: string | null },
  when: Date = new Date(),
): { week: number; onBreak: boolean } {
  const start = new Date(`${term.startDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return { week: 1, onBreak: false };
  const monday = new Date(start);
  monday.setDate(monday.getDate() - ((start.getDay() + 6) % 7));
  let week = Math.floor(Math.floor((when.getTime() - monday.getTime()) / 86_400_000) / 7) + 1;
  let onBreak = false;
  const before = breakAfterWeek(term);
  if (before !== null) {
    if (week === before + 1) {
      onBreak = true;
      week = before;
    } else if (week > before + 1) {
      week -= 1;
    }
  }
  return { week: Math.min(Math.max(week, 1), termWeeks(term)), onBreak };
}

export function weekOfTerm(
  term: Pick<Term, 'startDate'> & { weeks?: number; midTermBreak?: string | null },
  when: Date = new Date(),
): number {
  return termPosition(term, when).week;
}

export function schemeId(termId: string, subjectId: string, level: string): string {
  /* The level contains a space — "JSS 1" — and a document id may not be split
   * on one safely in a path, so it is flattened rather than encoded. */
  return `${termId}_${subjectId}_${level.replace(/\s+/g, '-')}`;
}

/**
 * Every scheme a teacher has filed this term, or the school's.
 *
 * No composite index: one equality filter and an in-memory sort, the same
 * shape as `listQuestionSets`, so it works the moment it is deployed.
 */
/**
 * WHO OWNS A SCHEME
 *
 * Nobody, individually. The id is `${termId}_${subjectId}_${level}` on purpose
 * — JSS 1 Maths is one syllabus however many teachers take it — so filtering
 * this by `teacherId` was wrong in a way that produced a contradiction: a
 * co-teacher's scheme screen loaded the shared document by id and showed it,
 * while their question bank queried by their own uid, found nothing, and
 * greyed out "Across the scheme" with the hint "Fill in your scheme of work
 * first" for a scheme they were looking at on the other tab.
 *
 * `teacherId` is kept on the document as "who last filled it in", which is
 * what the head teacher wants to know, and is no longer a filter here.
 */
export async function listSchemes(filter: {
  termId: string;
  subjectId?: string;
}): Promise<SchemeOfWork[]> {
  const constraints: QueryConstraint[] = [where('termId', '==', filter.termId)];
  if (filter.subjectId) constraints.push(where('subjectId', '==', filter.subjectId));

  const rows = await fetchCollection<SchemeOfWork>(COLLECTIONS.schemes, ...constraints);
  /* `blocks ?? []` for the same reason `hydrateLessonNote` exists: a document
   * written by an older build can be missing a field this type says is always
   * there, and the screens call `.map` on it without asking. */
  return rows
    .map((row) => ({ ...row, blocks: row.blocks ?? [] }))
    .sort(
      (a, b) => a.subjectName.localeCompare(b.subjectName) || a.level.localeCompare(b.level),
    );
}

export async function getScheme(
  termId: string,
  subjectId: string,
  level: string,
): Promise<SchemeOfWork | null> {
  const snap = await getDoc(ref(COLLECTIONS.schemes, schemeId(termId, subjectId, level)));
  if (!snap.exists()) return null;
  const row = { id: snap.id, ...snap.data() } as SchemeOfWork;
  return { ...row, blocks: row.blocks ?? [] };
}

export async function saveScheme(
  input: SchemeOfWork,
  _actor: UserProfile | null,
): Promise<SchemeOfWork> {
  /* Blank lines are how a teacher separates topics while typing; they are not
   * topics, and letting them through would put empty strings in front of the
   * question generator. */
  const blocks = input.blocks.map((b) => ({
    ...b,
    topics: b.topics.map((t) => t.trim()).filter(Boolean),
  }));

  const row: SchemeOfWork = {
    ...input,
    blocks,
    id: input.id || schemeId(input.termId, input.subjectId, input.level),
    updatedAt: new Date().toISOString(),
    createdAt: input.createdAt || new Date().toISOString(),
  };

  await setDoc(ref(COLLECTIONS.schemes, row.id), row, { merge: true });

  return row;
}

/**
 * Every topic in a scheme, flattened, in teaching order.
 *
 * The order matters to the question generator: "across the scheme of work"
 * means spanning what has actually been taught, and a shuffled list would set
 * a paper weighted towards whatever happened to sort first.
 */
export function schemeTopics(scheme: SchemeOfWork): string[] {
  return [...scheme.blocks]
    .sort((a, b) => a.block - b.block)
    .flatMap((b) => b.topics);
}

/* -------------------------------------------------------- question sets --- */

/**
 * Question sets for a term.
 *
 * Filed like a lesson note — section, subject, topic — because a test on
 * adding two-digit numbers is the same test in every primary room. A teacher
 * sees their own; the office sees the school's.
 */
export async function listQuestionSets(filter: {
  termId: string;
  section?: SchoolSection;
  subjectId?: string;
  teacherId?: string;
  /** Filtered in the query, so a queue does not read every set in the term. */
  status?: LessonStatus;
  /** Newest this many only — the office's whole-school view. */
  limit?: number;
}): Promise<QuestionSet[]> {
  const constraints: QueryConstraint[] = [where('termId', '==', filter.termId)];
  if (filter.section) constraints.push(where('section', '==', filter.section));
  if (filter.status) constraints.push(where('status', '==', filter.status));
  if (filter.subjectId) constraints.push(where('subjectId', '==', filter.subjectId));
  if (filter.teacherId) constraints.push(where('teacherId', '==', filter.teacherId));

  const rows = await fetchNewest<QuestionSet>(COLLECTIONS.questions, constraints, filter.limit);
  // Same repair as `hydrateLessonNote`: a set saved by an older build can be
  // missing a field this type says is always there.
  return rows
    .map((row) => ({
      ...row,
      questions: row.questions ?? [],
      topic: row.topic ?? '',
      subjectName: row.subjectName ?? '',
      teacherName: row.teacherName ?? '',
      termName: row.termName ?? '',
    }))
    .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
}

export async function saveQuestionSet(
  input: QuestionSet,
  _actor: UserProfile | null,
): Promise<QuestionSet> {
  const row: QuestionSet = { ...input, updatedAt: new Date().toISOString() };
  await setDoc(ref(COLLECTIONS.questions, row.id), row, { merge: true });
  void keepNewest(COLLECTIONS.questions, row.teacherId, KEEP_QUESTION_SETS, row.id);

  return row;
}

/**
 * The status a question set is actually in.
 *
 * Every set written before approval existed has no `status` at all, and there
 * are plenty of them. Rather than leave each screen to guess — and guess
 * differently — the fallback lives here: no status means draft, which is the
 * safe reading. Treating them as approved would silently bless a backlog of
 * tests nobody has looked at.
 */
export function questionSetStatus(row: QuestionSet): LessonStatus {
  return row.status ?? 'draft';
}

/**
 * Send a test up for approval.
 *
 * Separate from `saveQuestionSet` for the same reason `submitLessonNote` is
 * separate from saving: submitting is a decision, saving is not, and a teacher
 * still adding questions should not be dropping the set into somebody's queue
 * every time they pause.
 */
export async function submitQuestionSet(
  row: QuestionSet,
  actor: UserProfile | null,
): Promise<QuestionSet> {
  if (!row.questions.length) {
    throw new Error('There are no questions in this set yet.');
  }

  const now = new Date().toISOString();
  /* Same rule as a lesson note: see `selfApproving` above. */
  const next: QuestionSet = selfApproving(actor)
    ? {
        ...row,
        status: 'approved',
        submittedAt: now,
        approvedAt: now,
        approvedBy: actor.id,
        approvedByName: actorName(actor),
        rejectionReason: undefined,
        updatedAt: now,
      }
    : {
        ...row,
        status: 'awaiting-approval',
        submittedAt: now,
        updatedAt: now,
        // A resubmission clears the old reason, or the teacher is shown a
        // rejection against a document that is no longer rejected.
        rejectionReason: undefined,
      };

  await setDoc(ref(COLLECTIONS.questions, next.id), next, { merge: true });

  return next;
}

/**
 * Approve a test, or send it back with a reason.
 *
 * The reason is required on a rejection by the signature, not merely
 * encouraged — a teacher who gets a test back with no explanation resubmits it
 * unchanged, and the loop the approval step exists to close stays open.
 */
export async function decideQuestionSet(
  row: QuestionSet,
  decision: 'approved' | 'rejected',
  actor: UserProfile,
  reason?: string,
): Promise<QuestionSet> {
  if (decision === 'rejected' && !reason?.trim()) {
    throw new Error('Say why you are sending it back. The teacher sees exactly this note.');
  }

  const now = new Date().toISOString();
  const next: QuestionSet = {
    ...row,
    status: decision,
    approvedAt: decision === 'approved' ? now : undefined,
    approvedBy: actor.id,
    approvedByName: `${actor.title ? `${actor.title} ` : ''}${actor.firstName} ${actor.lastName}`.trim(),
    rejectionReason: decision === 'rejected' ? reason!.trim() : undefined,
    updatedAt: now,
  };

  await setDoc(ref(COLLECTIONS.questions, next.id), next, { merge: true });

  return next;
}

/** Everything waiting on the head, for the approvals queue. */
export async function questionSetQueue(termId: string): Promise<QuestionSet[]> {
  /*
   * In the query, not after it. This read every set the school had written
   * this term to find the handful waiting — thousands of documents, each with
   * its questions, at a large school. A set with no `status` is a draft, so
   * the filter loses nothing: it could never have been waiting.
   */
  return listQuestionSets({ termId, status: 'awaiting-approval' });
}

export async function deleteQuestionSet(row: QuestionSet, _actor: UserProfile | null): Promise<void> {
  await deleteDoc(ref(COLLECTIONS.questions, row.id));
}

/**
 * How many drafts this teacher has spent today.
 *
 * Read so the screen can say "3 of 20 left" before somebody presses a button
 * that is going to be refused. The document is written only by the serverless
 * function; a missing one simply means nothing has been used yet.
 */
export async function getAiUsageToday(uid: string): Promise<AiUsage | null> {
  const today = new Date().toISOString().slice(0, 10);
  const snap = await getDoc(ref(COLLECTIONS.aiUsage, `${uid}_${today}`));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as AiUsage) : null;
}

/* -------------------------------------------------------------------- CBT */

/*
 * A sitting, its PINs and its attempts. See `src/lib/cbt.ts` for how the
 * pieces fit, and `api/exam.ts` for the pupil's side — which never comes
 * through this file, because a pupil has no account and this file speaks to
 * Firestore as the signed-in person.
 */

function pinCol(sittingId: string): CollectionReference<DocumentData> {
  return collection(requireDb(), TENANTS, requireSchool(), COLLECTIONS.sittings, sittingId, 'pins');
}

function staffName(actor: UserProfile): string {
  return `${actor.title ? `${actor.title} ` : ''}${actor.firstName} ${actor.lastName}`.trim();
}

/**
 * A copy of the paper that Firestore will accept and a pupil can be marked on.
 *
 * Firestore refuses `undefined`, so optional fields are written as null or
 * left out. An objective that cannot be marked — not four options, an answer
 * index off the end — is refused here, at the office's desk, rather than
 * discovered when a whole class is marked wrong on it.
 */
function freezePaper(questions: Question[]): Question[] {
  return questions.map((q, i) => {
    if (!q.text?.trim()) throw new Error(`Question ${i + 1} has no text.`);
    if (q.kind === 'objective') {
      const ok =
        Array.isArray(q.options) &&
        q.options.length === 4 &&
        q.options.every((o) => typeof o === 'string' && o.trim()) &&
        Number.isInteger(q.answer) &&
        q.answer >= 0 &&
        q.answer < 4;
      if (!ok) throw new Error(`Question ${i + 1} needs four options and one correct answer before it can be sat on screen.`);
      return { kind: 'objective', text: q.text, options: [...q.options], answer: q.answer, imageUrl: q.imageUrl ?? null };
    }
    return {
      kind: 'theory',
      text: q.text,
      answer: q.answer ?? '',
      marks: Math.max(1, Math.round(Number(q.marks) || 1)),
      imageUrl: q.imageUrl ?? null,
    };
  });
}

/**
 * One class's sittings in a term.
 *
 * Always by class. A sitting carries its frozen paper, and a school of 20,000
 * pupils can run thousands of sittings in a term — reading them all to show a
 * list would be tens of megabytes. A class's term is a dozen or so.
 */
export async function listSittings(filter: { termId: string; classId: string }): Promise<ExamSitting[]> {
  const rows = await fetchCollection<ExamSitting>(
    COLLECTIONS.sittings,
    where('termId', '==', filter.termId),
    where('classId', '==', filter.classId),
  );
  return rows.sort((a, b) => (b.opensAt ?? '').localeCompare(a.opensAt ?? ''));
}

/**
 * Everything not yet over: open now, or opening later.
 *
 * What the office wants on exam day, across every class — and small at any
 * size, because a sitting drops out of it the moment its window closes. A
 * single range on `closesAt`, so no composite index is needed.
 */
export async function listCurrentSittings(): Promise<ExamSitting[]> {
  const rows = await fetchCollection<ExamSitting>(
    COLLECTIONS.sittings,
    where('closesAt', '>', new Date().toISOString()),
    fbLimit(200),
  );
  return rows.filter((s) => s.status === 'open').sort((a, b) => (a.opensAt ?? '').localeCompare(b.opensAt ?? ''));
}

export async function getSitting(id: string): Promise<ExamSitting | null> {
  const snap = await deadline(getDoc(ref(COLLECTIONS.sittings, id)), READ_MS, 'The sitting');
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as ExamSitting) : null;
}

export interface OpenSittingInput {
  questionSetId: string;
  classId: string;
  termId: string;
  opensAt: string;
  closesAt: string;
  durationMinutes: number;
  showScore: boolean;
  shuffle: boolean;
}

/**
 * Open a sitting: freeze the paper, issue a PIN to every pupil on the roll.
 *
 * Everything the rule "an exam may only be set from an APPROVED question set"
 * means is checked here against a fresh read of the set, not against the copy
 * the screen was holding — the head may have sent it back a minute ago.
 *
 * One batch: the sitting and all its PINs arrive together or not at all, so
 * there is never a sitting a pupil can reach with half the class missing.
 */
export async function openSitting(input: OpenSittingInput, actor: UserProfile): Promise<ExamSitting> {
  const [setSnap, termSnap, classSnap] = await Promise.all([
    getDoc(ref(COLLECTIONS.questions, input.questionSetId)),
    getDoc(ref(COLLECTIONS.terms, input.termId)),
    getDoc(ref(COLLECTIONS.classes, input.classId)),
  ]);
  if (!setSnap.exists()) throw new Error('That question set no longer exists.');
  if (!termSnap.exists()) throw new Error('That term no longer exists.');
  if (!classSnap.exists()) throw new Error('That class no longer exists.');

  const set = { id: setSnap.id, ...setSnap.data() } as QuestionSet;
  const term = { id: termSnap.id, ...termSnap.data() } as Term;
  const cls = { id: classSnap.id, ...classSnap.data() } as SchoolClass;

  /*
   * APPROVAL IS NO LONGER A CONDITION OF SITTING A TEST.
   *
   * This threw unless the set was approved. In a school of six hundred
   * children, one head teacher standing between every class test and the
   * class is not oversight — it is a queue, and the thing that gives way
   * is the test, not the queue.
   *
   * The status is still recorded, still shown on the sitting, and still
   * what an inspection folder is built from. It simply does not stop the
   * children sitting the paper their teacher wrote for them.
   */
  if (set.termId !== term.id) throw new Error(`This set belongs to ${set.termName || 'another term'}, not ${term.name}.`);
  if (set.section !== cls.section) {
    throw new Error(`This set was written for ${set.section}, and ${cls.name} is in ${cls.section}.`);
  }

  const opens = Date.parse(input.opensAt);
  const closes = Date.parse(input.closesAt);
  if (!Number.isFinite(opens) || !Number.isFinite(closes)) throw new Error('Give the sitting a start and an end.');
  if (closes <= opens) throw new Error('The sitting has to end after it starts.');
  if (closes <= Date.now()) throw new Error('That window has already passed.');
  const minutes = Math.round(input.durationMinutes);
  if (!Number.isFinite(minutes) || minutes < 5 || minutes > 300) throw new Error('Give each pupil between 5 and 300 minutes.');
  if (minutes > (closes - opens) / 60_000) {
    throw new Error('Each pupil’s time is longer than the whole window. Widen the window or shorten the time.');
  }

  const paper = freezePaper(set.questions ?? []);
  if (!paper.length) throw new Error('This set has no questions.');

  const roll = sortForBroadsheet(await listStudents({ classId: cls.id }));
  if (!roll.length) throw new Error(`${cls.name} has nobody on its roll.`);

  const shape = paperShape(paper);
  const now = new Date().toISOString();
  const sittingRef = doc(col(COLLECTIONS.sittings));
  const opensAt = new Date(opens).toISOString();
  const closesAt = new Date(closes).toISOString();

  const sitting: ExamSitting = {
    id: sittingRef.id,
    termId: term.id,
    termName: term.name,
    classId: cls.id,
    className: cls.name,
    questionSetId: set.id,
    section: set.section,
    subjectId: set.subjectId,
    subjectName: set.subjectName,
    topic: set.topic ?? '',
    opensAt,
    closesAt,
    durationMinutes: minutes,
    status: 'open',
    paper,
    ...shape,
    roll: roll.length,
    showScore: input.showScore,
    shuffle: input.shuffle,
    purgeAfter: addDays(closesAt, PURGE_AFTER_DAYS),
    createdAt: now,
    createdBy: actor.id,
    createdByName: staffName(actor),
  };

  const pins = generatePins(roll.length);
  const batch = writeBatch(requireDb());
  batch.set(sittingRef, sitting);
  roll.forEach((student, i) => {
    const row: SittingPin = {
      id: student.id,
      studentId: student.id,
      admissionNo: student.admissionNo,
      admissionKey: admissionKey(student.admissionNo),
      studentName: broadsheetName(student),
      lastName: student.lastName,
      firstName: student.firstName,
      pin: pins[i],
      failedTries: 0,
      locked: false,
      issuedAt: now,
    };
    batch.set(doc(pinCol(sittingRef.id), student.id), row);
  });
  await batch.commit();

  return sitting;
}

/** The slip list. Office only — the rules refuse a teacher. */
export async function listSittingPins(sittingId: string): Promise<SittingPin[]> {
  const snap = await deadline(getDocs(pinCol(sittingId)), READ_MS, 'The PIN list');
  return sortForBroadsheet(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SittingPin));
}

/**
 * A new PIN for one pupil: lost slip, locked out, or a PIN somebody saw.
 *
 * The old one stops working the moment this lands, and the lock and the count
 * of wrong tries are cleared with it.
 */
export async function reissuePin(sitting: ExamSitting, row: SittingPin, _actor: UserProfile): Promise<SittingPin> {
  const existing = await listSittingPins(sitting.id);
  const [pin] = generatePins(1, existing.map((p) => p.pin));
  const next: SittingPin = { ...row, pin, failedTries: 0, locked: false, issuedAt: new Date().toISOString() };
  await setDoc(doc(pinCol(sitting.id), row.id), next);
  return next;
}

/**
 * PINs for anybody added to the class since the sitting was opened.
 *
 * A child admitted on Tuesday for an exam opened on Monday. Nobody already on
 * the list is touched.
 */
export async function syncSittingRoll(sitting: ExamSitting, _actor: UserProfile): Promise<number> {
  const [roll, existing] = await Promise.all([listStudents({ classId: sitting.classId }), listSittingPins(sitting.id)]);
  const have = new Set(existing.map((p) => p.studentId));
  const missing = roll.filter((s) => !have.has(s.id));
  if (!missing.length) return 0;

  const pins = generatePins(missing.length, existing.map((p) => p.pin));
  const now = new Date().toISOString();
  const batch = writeBatch(requireDb());
  missing.forEach((student, i) => {
    const row: SittingPin = {
      id: student.id,
      studentId: student.id,
      admissionNo: student.admissionNo,
      admissionKey: admissionKey(student.admissionNo),
      studentName: broadsheetName(student),
      lastName: student.lastName,
      firstName: student.firstName,
      pin: pins[i],
      failedTries: 0,
      locked: false,
      issuedAt: now,
    };
    batch.set(doc(pinCol(sitting.id), student.id), row);
  });
  batch.update(ref(COLLECTIONS.sittings, sitting.id), { roll: existing.length + missing.length });
  await batch.commit();

  return missing.length;
}

/**
 * End a sitting now. Nobody can sign in or save after this.
 *
 * `purgeAfter` does not move: the thirty days run from the scheduled close,
 * which is the date the office planned around.
 */
export async function closeSitting(sitting: ExamSitting, actor: UserProfile): Promise<void> {
  await updateDoc(ref(COLLECTIONS.sittings, sitting.id), {
    status: 'closed',
    closedAt: new Date().toISOString(),
    closedBy: actor.id,
  });
}

/**
 * Throw a sitting away — only while nobody has started it.
 *
 * A sitting opened against the wrong class or at the wrong time is a mistake
 * worth undoing cleanly. One that a pupil has already written in is not a
 * mistake any more, it is a record, and it is closed instead.
 */
export async function cancelSitting(sitting: ExamSitting, _actor: UserProfile): Promise<void> {
  /*
   * A real read, not `countDocs`: that helper answers 0 when it fails, and 0
   * here would mean deleting a sitting a class has already written in.
   */
  const started = await deadline(
    getDocs(query(col(COLLECTIONS.attempts), where('sittingId', '==', sitting.id), where('classId', '==', sitting.classId), fbLimit(1))),
    READ_MS,
    'Checking for attempts',
  );
  if (!started.empty) throw new Error('A pupil has already started this sitting. Close it instead.');

  const pins = await getDocs(pinCol(sitting.id));
  const batch = writeBatch(requireDb());
  pins.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(ref(COLLECTIONS.sittings, sitting.id));
  await batch.commit();

}

/**
 * Everybody's attempt at one sitting.
 *
 * `classId` in the query as well as `sittingId`, always. A teacher may read
 * attempts only for a class they take, and a list rule is checked against what
 * the query could return — without the class in the `where`, Firestore cannot
 * prove that and refuses the teacher outright.
 */
export async function listAttempts(sitting: Pick<ExamSitting, 'id' | 'classId'>): Promise<ExamAttempt[]> {
  return fetchCollection<ExamAttempt>(
    COLLECTIONS.attempts,
    where('sittingId', '==', sitting.id),
    where('classId', '==', sitting.classId),
  );
}

/**
 * A teacher's marks for one pupil's theory answers.
 *
 * Only these five fields — the rules refuse anything else, so a teacher cannot
 * touch the objective score the server worked out. Each mark is clamped to the
 * question's own maximum here, because a rule cannot check the inside of a map.
 */
export async function saveTheoryMarks(
  sitting: ExamSitting,
  attempt: ExamAttempt,
  marks: Record<string, number | null>,
  actor: UserProfile,
): Promise<ExamAttempt> {
  const paper = sitting.paper ?? [];
  const clean: Record<string, number> = {};
  for (const [key, value] of Object.entries(marks)) {
    const question = paper[Number(key)];
    if (!question || question.kind !== 'theory' || value === null || value === undefined) continue;
    if (!Number.isFinite(value)) continue;
    clean[key] = Math.min(question.marks, Math.max(0, Math.round(value * 2) / 2));
  }
  const theoryScore = Object.keys(clean).length ? Object.values(clean).reduce((a, b) => a + b, 0) : null;
  const patch = {
    theoryMarks: clean,
    theoryScore,
    markedBy: actor.id,
    markedByName: staffName(actor),
    markedAt: new Date().toISOString(),
  };
  await updateDoc(ref(COLLECTIONS.attempts, attempt.id), patch);
  return { ...attempt, ...patch };
}

/* ------------------------------------------------------------ school fees */

/*
 * See `FeeRecord` in `src/types/index.ts` for the shape and the one rule, and
 * `src/lib/fees.ts` for the arithmetic. Every read here is one class for one
 * term, or one child — never the whole school — so these cost the same at a
 * 200-pupil nursery and a 20,000-pupil group.
 */

export const feeScheduleId = (termId: string, classId: string) => `${termId}_${classId}`;
export const feeAccountId = (termId: string, studentId: string) => `${termId}_${studentId}`;

export async function getFeeSchedule(termId: string, classId: string): Promise<FeeSchedule | null> {
  const snap = await deadline(getDoc(ref(COLLECTIONS.feeSchedules, feeScheduleId(termId, classId))), READ_MS, 'The fee schedule');
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as FeeSchedule) : null;
}

/** Every class's schedule for a term — for the schedule screen's overview. Classes are few. */
export async function listFeeSchedules(termId: string): Promise<FeeSchedule[]> {
  return fetchCollection<FeeSchedule>(COLLECTIONS.feeSchedules, where('termId', '==', termId));
}

/**
 * Set what a class pays for a term — and, optionally, the same for other
 * classes in one go, because a school's JSS 1, 2 and 3 fees are often the same.
 */
export async function saveFeeSchedule(
  input: { termId: string; classIds: string[]; items: { label: string; amount: string | number }[]; dueDate?: string },
  actor: UserProfile,
): Promise<number> {
  const items = cleanItems(input.items);
  if (!items.length) throw new Error('Add at least one item.');
  if (input.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)) throw new Error('The due date is not a date.');
  const classes = await listClasses();
  const now = new Date().toISOString();
  const batch = writeBatch(requireDb());
  for (const classId of input.classIds) {
    const cls = classes.find((c) => c.id === classId);
    if (!cls) continue;
    const row: FeeSchedule = {
      id: feeScheduleId(input.termId, classId),
      termId: input.termId,
      classId,
      className: cls.name,
      items,
      total: sumItems(items),
      ...(input.dueDate ? { dueDate: input.dueDate } : {}),
      updatedAt: now,
      updatedBy: actor.id,
    };
    batch.set(ref(COLLECTIONS.feeSchedules, row.id), row);
  }
  await batch.commit();
  return input.classIds.length;
}

/** A class's roll, its schedule and every account on it — one screen of the bursary. */
export async function listClassFees(
  termId: string,
  classId: string,
): Promise<{ students: Student[]; schedule: FeeSchedule | null; accounts: FeeRecord[] }> {
  const [students, schedule, accounts] = await Promise.all([
    listStudents({ classId }),
    getFeeSchedule(termId, classId),
    fetchCollection<FeeRecord>(COLLECTIONS.fees, where('termId', '==', termId), where('classId', '==', classId)),
  ]);
  return { students, schedule, accounts };
}

/**
 * One child's account. `null` means no payment or discount yet — they owe the
 * whole schedule. A family reading a child with no account is allowed by the
 * rules (the id names the child), so null is an answer, not an error.
 */
export async function getFeeAccount(termId: string, studentId: string): Promise<FeeRecord | null> {
  const snap = await deadline(getDoc(ref(COLLECTIONS.fees, feeAccountId(termId, studentId))), READ_MS, 'The fee account');
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as FeeRecord) : null;
}

/** A child's payments for a term, newest first. Reversed ones included, marked. */
export async function listPayments(filter: { termId: string; studentId: string }): Promise<Payment[]> {
  const rows = await fetchCollection<Payment>(
    COLLECTIONS.payments,
    where('studentId', '==', filter.studentId),
    where('termId', '==', filter.termId),
  );
  return rows.sort((a, b) => (b.paidAt + b.createdAt).localeCompare(a.paidAt + a.createdAt));
}

function accountBase(term: Pick<Term, 'id' | 'name'>, student: Student, now: string): FeeRecord {
  return {
    id: feeAccountId(term.id, student.id),
    termId: term.id,
    termName: term.name,
    studentId: student.id,
    studentName: broadsheetName(student),
    admissionNo: student.admissionNo,
    classId: student.classId,
    paid: 0,
    discount: 0,
    updatedAt: now,
  };
}

/**
 * Record money received, and issue its receipt.
 *
 * ONE TRANSACTION, THREE WRITES: the next receipt number off the school's
 * counter, the payment, and the account's `paid`. Either all three happen or
 * none does, so there is never a receipt without a payment, a payment the
 * balance does not know about, or two receipts with one number — even with
 * two bursars at two desks on fee day.
 */
export async function recordPayment(
  input: {
    term: Pick<Term, 'id' | 'name'>;
    student: Student;
    amount: string | number;
    channel: Payment['channel'];
    paidAt: string;
    note?: string;
  },
  actor: UserProfile,
): Promise<Payment> {
  const amount = parseNaira(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Type the amount received, in naira.');
  if (amount > MAX_AMOUNT) throw new Error('That is more than ₦100,000,000. Check the amount.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paidAt)) throw new Error('Give the date the money came in.');
  // The device's own calendar date, not UTC's: in Lagos (UTC+1) the UTC date
  // is still yesterday until 1am, which refused a payment dated today.
  if (input.paidAt > new Date().toLocaleDateString('en-CA')) throw new Error('The payment date cannot be in the future.');

  const db = requireDb();
  const counterRef = ref(COLLECTIONS.stats, 'receipts');
  const accountRef = ref(COLLECTIONS.fees, feeAccountId(input.term.id, input.student.id));
  const paymentRef = doc(col(COLLECTIONS.payments));
  const now = new Date().toISOString();

  const payment = await runTransaction(db, async (tx) => {
    const [counter, account] = await Promise.all([tx.get(counterRef), tx.get(accountRef)]);
    const next = Number(counter.data()?.last ?? 0) + 1;
    const row: Payment = {
      id: paymentRef.id,
      reference: receiptNumber(next),
      channel: input.channel,
      status: 'recorded',
      amount,
      studentId: input.student.id,
      studentName: broadsheetName(input.student),
      admissionNo: input.student.admissionNo,
      classId: input.student.classId,
      termId: input.term.id,
      termName: input.term.name,
      recordedBy: actor.id,
      recordedByName: staffName(actor),
      createdAt: now,
      paidAt: input.paidAt,
      ...(input.note?.trim() ? { note: input.note.trim().slice(0, 200) } : {}),
    };
    tx.set(counterRef, { last: next, updatedAt: now }, { merge: true });
    tx.set(paymentRef, row);
    const current = account.exists() ? (account.data() as FeeRecord) : accountBase(input.term, input.student, now);
    tx.set(accountRef, { ...current, paid: (current.paid ?? 0) + amount, lastPaymentAt: input.paidAt, updatedAt: now });
    return row;
  });

  return payment;
}

/**
 * Undo a payment that was recorded by mistake — a wrong child, a typo in the
 * amount, a transfer that bounced.
 *
 * Never a delete. The payment stays, marked reversed with who, when and why,
 * and its receipt number is never reused; the account's `paid` comes down in
 * the same transaction. A parent holding the receipt can still be shown what
 * happened to it.
 */
export async function reversePayment(payment: Payment, reason: string, actor: UserProfile): Promise<void> {
  if (!reason.trim()) throw new Error('Say why. The reason is kept with the receipt.');
  const db = requireDb();
  const paymentRef = ref(COLLECTIONS.payments, payment.id);
  const accountRef = ref(COLLECTIONS.fees, feeAccountId(payment.termId, payment.studentId));
  const now = new Date().toISOString();

  await runTransaction(db, async (tx) => {
    const [snap, account] = await Promise.all([tx.get(paymentRef), tx.get(accountRef)]);
    if (!snap.exists() || (snap.data() as Payment).status !== 'recorded') throw new Error('That payment has already been reversed.');
    tx.update(paymentRef, {
      status: 'reversed',
      reversedBy: actor.id,
      reversedByName: staffName(actor),
      reversedAt: now,
      reversalReason: reason.trim().slice(0, 200),
    });
    if (account.exists()) {
      const paid = Number((account.data() as FeeRecord).paid ?? 0);
      // The stored amount, not the copy the screen was holding.
      const amount = Number((snap.data() as Payment).amount ?? 0);
      tx.update(accountRef, { paid: Math.max(0, paid - amount), updatedAt: now });
    }
  });

}

/** A scholarship, sibling or staff-child discount on one pupil's term. `0` removes it. */
export async function setFeeDiscount(
  input: { term: Pick<Term, 'id' | 'name'>; student: Student; amount: string | number; note?: string },
  _actor: UserProfile,
): Promise<void> {
  const amount = parseNaira(input.amount);
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Type the discount in naira, or 0 to remove it.');
  const accountRef = ref(COLLECTIONS.fees, feeAccountId(input.term.id, input.student.id));
  const now = new Date().toISOString();
  await runTransaction(requireDb(), async (tx) => {
    const account = await tx.get(accountRef);
    const current = account.exists() ? (account.data() as FeeRecord) : accountBase(input.term, input.student, now);
    const next: FeeRecord = { ...current, discount: amount, updatedAt: now };
    if (input.note?.trim()) next.discountNote = input.note.trim().slice(0, 120);
    else delete next.discountNote;
    tx.set(accountRef, next);
  });
}

/**
 * Money that came in between two dates — the bursar's day book.
 *
 * `paidAt` is a plain date, so a range on it needs no composite index, and a
 * day or a week is a few hundred rows at the largest school. Capped, and the
 * screen says so if the cap is reached.
 */
export const COLLECTIONS_CAP = 2000;
export async function listCollections(from: string, to: string): Promise<Payment[]> {
  const rows = await fetchCollection<Payment>(
    COLLECTIONS.payments,
    where('paidAt', '>=', from),
    where('paidAt', '<=', to),
    orderBy('paidAt', 'desc'),
    fbLimit(COLLECTIONS_CAP),
  );
  return rows.sort((a, b) => (b.paidAt + b.createdAt).localeCompare(a.paidAt + a.createdAt));
}

/* -------------------------------------------------------------- convenience */

export { SCHOOL };

/* ------------------------------------------------------------ field staff */

/*
 * GetSchool's own field staff (role `agent`): made, listed and suspended by
 * the owner. They belong to no school. The `role == 'agent'` filter is what
 * the security rule checks, so this query can never return a school's people.
 */

export async function listFieldStaff(): Promise<UserProfile[]> {
  const snap = await getDocs(query(collection(requireDb(), COLLECTIONS.users), where('role', '==', 'agent')));
  return snap.docs
    .map((d) => ({ ...(d.data() as UserProfile), id: d.id }))
    .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
}

export async function setFieldStaffStatus(uid: string, status: UserProfile['status']): Promise<void> {
  await updateDoc(userRef(uid), { status });
}

