/**
 * Cloud Functions for GetSchool.
 *
 * The work a browser cannot be trusted with or cannot do at all:
 *
 *   · keeping derived counts true — roll sizes, school totals, and the class
 *     ids the security rules read off a parent's profile;
 *   · deleting CBT attempts thirty days after their sitting closes, keeping
 *     one summary row (`purgeExamAttempts`, nightly).
 *
 * There is no payment gateway here on purpose. The school subscribes to
 * GetSchool and families pay nothing to read a result, so no money and no card
 * details ever pass through this system.
 *
 * Deploy:
 *   cd functions && npm install
 *   firebase deploy --only functions
 */

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

initializeApp();
const db = getFirestore();

/*
 * Every document lives under one school.
 *
 * `schools/{schoolId}/…` — see `src/lib/tenant.ts` for why the data is shaped
 * as a subtree rather than root collections with a `schoolId` field. These two
 * helpers are the server-side equivalent of the client's `col()` and `ref()`,
 * and for the same reason: a path built without a school id is not an
 * under-scoped path, it is an invalid one.
 */
const sdoc = (schoolId, path) => db.doc(`schools/${schoolId}/${path}`);
const scol = (schoolId, name) => db.collection(`schools/${schoolId}/${name}`);

const { searchPatch, prepareSchool } = require('./familySearch');

/* ------------------------------------------ keeping derived data in step */

/**
 * Everything that has to stay true about a student, kept true by the server.
 *
 * Three separate jobs, all triggered by the same write because they all depend
 * on it:
 *
 *   1. **Class roll counts.** `count()` is an aggregation query — it bills as
 *      one read regardless of class size, so this is cheap even at 10,000
 *      pupils.
 *   2. **School totals.** The dashboard used to work out "how many students"
 *      by fetching every student. It now reads one document, updated here.
 *   3. **Family membership on profiles.** `students.parentIds` is the source
 *      of truth, but the security rules have to answer "is this your child"
 *      and "may you read this class's register" without walking the roll — so
 *      `childIds` and `classIds` are cached on each guardian's profile and
 *      rebuilt here, from the child's side, whenever a child is written.
 */
exports.onStudentWritten = onDocumentWritten(
  { document: 'schools/{schoolId}/students/{studentId}', region: 'europe-west1' },
  async (event) => {
    const { schoolId, studentId } = event.params;
    const before = event.data?.before.data();
    const after = event.data?.after.data();

    /* ------------------------------------------------ 1. class roll counts */

    const touchedClasses = new Set([before?.classId, after?.classId].filter(Boolean));
    for (const classId of touchedClasses) {
      const count = await scol(schoolId, 'students')
        .where('classId', '==', classId)
        .where('status', '==', 'active')
        .count()
        .get();
      await sdoc(schoolId, `classes/${classId}`).set(
        { studentCount: count.data().count },
        { merge: true },
      );
    }

    /* ---------------------------------------------------- 2. school totals */

    // Only recount when the total could actually have moved: an edit to a
    // phone number should not trigger a school-wide aggregation.
    const joinedOrLeft = !before || !after || before.status !== after.status;
    if (joinedOrLeft) {
      const active = await scol(schoolId, 'students').where('status', '==', 'active').count().get();
      await sdoc(schoolId, 'stats/school').set(
        { students: active.data().count, updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
    }

    if (!after) return;

    /* ------------------------------------------ 3. class ids on profiles */

    // The student's own login.
    const studentLogins = await db
      .collection('users')
      .where('schoolId', '==', schoolId)
      .where('studentId', '==', studentId)
      .get();
    for (const login of studentLogins.docs) {
      if (login.data().classId !== after.classId) {
        await login.ref.set({ classId: after.classId }, { merge: true });
      }
    }

    /*
     * Each guardian's lists, rebuilt from the children actually linked to them.
     *
     * `childIds` is rebuilt here as well as `classIds`, and it matters more:
     * `firestore.rules` answers "is this your child" from `childIds`, and
     * `listMyChildren()` reads a parent's children by those ids rather than
     * querying the roll, because only staff may enumerate `students`. It was
     * written once by `AdminAccounts` when the family was first linked and
     * never again, so a child linked to an existing parent afterwards — or one
     * unlinked — left the two lists disagreeing, and the parent either could
     * not see a child of theirs or still had a stale one.
     *
     * `students.parentIds` stays the single source of truth: a parent cannot
     * grant themselves a child by editing their own profile, because the rules
     * refuse any self-write to `childIds` and this is rebuilt from the child's
     * side regardless.
     *
     * Both parents named on the write are considered — the one who was removed
     * as well as the one who was added — or an unlink would never reach the
     * profile it removed a child from.
     */
    const touchedParents = new Set([...(before?.parentIds ?? []), ...(after.parentIds ?? [])]);
    for (const parentId of touchedParents) {
      const children = await scol(schoolId, 'students')
        .where('parentIds', 'array-contains', parentId)
        .get();

      await db.doc(`users/${parentId}`).set(
        {
          childIds: children.docs.map((d) => d.id),
          classIds: [...new Set(children.docs.map((d) => d.data().classId).filter(Boolean))],
        },
        { merge: true },
      );
    }
  },
);

/**
 * Staff counts, for the same reason as student counts.
 */
exports.onUserWritten = onDocumentWritten(
  { document: 'users/{userId}', region: 'europe-west1' },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();

    /*
     * A family account stays findable by name and number — see
     * `functions/familySearch.js`. Writing the fields fires this trigger
     * again, and that second run finds them already right and writes nothing.
     */
    const patch = searchPatch(after);
    if (patch) await event.data.after.ref.update(patch).catch(() => {});

    const wasStaff = ['superadmin', 'admin', 'teacher'].includes(before?.role);
    const isStaff = ['superadmin', 'admin', 'teacher'].includes(after?.role);
    if (wasStaff === isStaff && before?.status === after?.status) return;

    /*
     * `users` is a root collection, so this one count has to be filtered by
     * school by hand — and the stat it writes belongs to that school's subtree.
     * A deleted profile has no `after`, so fall back to `before`.
     */
    const schoolId = after?.schoolId ?? before?.schoolId;
    if (!schoolId) return;

    const teachers = await db
      .collection('users')
      .where('schoolId', '==', schoolId)
      .where('role', '==', 'teacher')
      .where('status', '==', 'active')
      .count()
      .get();

    await sdoc(schoolId, 'stats/school').set(
      { teachers: teachers.data().count, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
  },
);

/* ============================================================== counters */

/**
 * THE HOME SCREEN'S NUMBERS, KEPT TRUE BY THE SERVER.
 *
 * WHY THIS EXISTS, AND WHY IT IS THE MOST IMPORTANT THING IN THIS FILE
 *
 * The home screen is the one screen every single person opens first, and it
 * was the most expensive screen in the product. An administrator's cost six
 * `count()` aggregations; a teacher's cost five plus one document read per
 * class they take. That is ten network round trips before the first number
 * appears.
 *
 * And — this is the part that makes it a design fault rather than a tuning
 * problem — `getCountFromServer` CANNOT BE SERVED FROM THE OFFLINE CACHE.
 * Every other read in this app gets faster on a second visit because Firestore
 * has it on the device; an aggregation goes to the network every single time,
 * for ever, on every load, for every person. At fifty schools with five
 * hundred families each, that is the single largest source of "the site is
 * always loading", and no amount of caching on the client can touch it,
 * because there is nothing to cache.
 *
 * So the counts are maintained here instead, as ordinary documents, by the
 * same trigger pattern `onStudentWritten` already uses for the class rolls.
 * The home screen then reads one or two documents — which the persistent cache
 * DOES answer, instantly, and revalidates in the background.
 *
 * DELTAS, NOT RECOUNTS
 *
 * Each trigger works out what changed and increments by that, rather than
 * recounting the collection. Recounting would be simpler to read and would
 * cost two aggregations per write — which on a `compileResults` run that
 * writes forty report cards in a batch is eighty reads to maintain a number
 * nobody is looking at yet. A delta is one write and no reads.
 *
 * THE CLIENT STILL FALLS BACK
 *
 * `getHomeSummary` in `src/lib/db.ts` reads these documents and, if one is not
 * there, runs the old aggregations exactly as before. So a project whose
 * functions have not been deployed yet is slow, not wrong, and it heals itself
 * the first time anything is written. Nothing here is load-bearing for
 * correctness.
 */

/** +1, -1 or 0 for a boolean condition crossing a write. */
const delta = (before, after) => (after ? 1 : 0) - (before ? 1 : 0);

/** Apply a set of increments to a stats document, dropping the no-ops. */
async function bump(schoolId, path, changes) {
  const patch = {};
  for (const [field, value] of Object.entries(changes)) {
    if (value !== 0) patch[field] = FieldValue.increment(value);
  }
  if (!Object.keys(patch).length) return;
  patch.updatedAt = new Date().toISOString();
  await sdoc(schoolId, path).set(patch, { merge: true }).catch(() => {});
}

/**
 * Report cards compiled and published, per term.
 *
 * Replaces two aggregations on every administrator's home screen.
 */
exports.onResultWritten = onDocumentWritten(
  { document: 'schools/{schoolId}/results/{resultId}', region: 'europe-west1' },
  async (event) => {
    const { schoolId } = event.params;
    const before = event.data?.before.data();
    const after = event.data?.after.data();

    /* A term id can change only by a document being replaced wholesale, which
       nothing does — but if it ever did, the old term must lose its count. */
    const termBefore = before?.termId;
    const termAfter = after?.termId;

    if (termBefore && termBefore !== termAfter) {
      await bump(schoolId, `stats/term_${termBefore}`, {
        compiled: -1,
        published: before?.status === 'published' ? -1 : 0,
      });
    }

    if (!termAfter) return;
    const sameTerm = termBefore === termAfter;
    await bump(schoolId, `stats/term_${termAfter}`, {
      compiled: delta(sameTerm && Boolean(before), Boolean(after)),
      published: delta(
        sameTerm && before?.status === 'published',
        after?.status === 'published',
      ),
    });
  },
);

/**
 * Lesson notes: what the office is waiting to sign, and what each teacher has
 * in hand.
 *
 * Two documents rather than one, because they answer two questions asked by
 * two different people. The office's is per term; the teacher's is per teacher
 * per term, which is what makes a staffroom of twenty teachers cost each of
 * them one read rather than all of them reading the same growing document.
 */
exports.onLessonNoteWritten = onDocumentWritten(
  { document: 'schools/{schoolId}/lessonNotes/{noteId}', region: 'europe-west1' },
  async (event) => {
    const { schoolId } = event.params;
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    const termId = after?.termId ?? before?.termId;
    if (!termId) return;

    /* Only count the "before" side when it belonged to this same term. */
    const was = before?.termId === termId ? before : undefined;
    const now = after?.termId === termId ? after : undefined;

    await bump(schoolId, `stats/term_${termId}`, {
      awaitingNotes: delta(
        was?.status === 'awaiting-approval',
        now?.status === 'awaiting-approval',
      ),
    });

    const uid = now?.teacherId ?? was?.teacherId;
    if (!uid) return;

    /* A note reassigned to another teacher moves both counters. */
    if (was?.teacherId && now?.teacherId && was.teacherId !== now.teacherId) {
      await bump(schoolId, `stats/staff_${was.teacherId}_${termId}`, {
        notes: -1,
        drafts: was.status === 'draft' ? -1 : 0,
        returned: was.status === 'rejected' ? -1 : 0,
      });
      await bump(schoolId, `stats/staff_${now.teacherId}_${termId}`, {
        notes: 1,
        drafts: now.status === 'draft' ? 1 : 0,
        returned: now.status === 'rejected' ? 1 : 0,
      });
      return;
    }

    await bump(schoolId, `stats/staff_${uid}_${termId}`, {
      notes: delta(Boolean(was), Boolean(now)),
      drafts: delta(was?.status === 'draft', now?.status === 'draft'),
      returned: delta(was?.status === 'rejected', now?.status === 'rejected'),
    });
  },
);

/** Test papers — the same two questions, the same two documents. */
exports.onQuestionSetWritten = onDocumentWritten(
  { document: 'schools/{schoolId}/questions/{setId}', region: 'europe-west1' },
  async (event) => {
    const { schoolId } = event.params;
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    const termId = after?.termId ?? before?.termId;
    if (!termId) return;

    const was = before?.termId === termId ? before : undefined;
    const now = after?.termId === termId ? after : undefined;

    await bump(schoolId, `stats/term_${termId}`, {
      awaitingTests: delta(
        was?.status === 'awaiting-approval',
        now?.status === 'awaiting-approval',
      ),
    });

    const uid = now?.teacherId ?? was?.teacherId;
    if (!uid) return;
    await bump(schoolId, `stats/staff_${uid}_${termId}`, {
      testsReturned: delta(was?.status === 'rejected', now?.status === 'rejected'),
    });
  },
);

/**
 * Which classes have had their register marked today.
 *
 * This one replaces a read per class rather than an aggregation, and it is the
 * teacher's biggest win: the home screen asked "is this class's register in?"
 * once per class they take, by document id, every morning — and by document id
 * on today's date is the one read the offline cache can never have.
 *
 * The class ids are kept as a map rather than a count, because the question
 * the teacher's card asks is "which of MINE is outstanding", not "how many are
 * in". `submitted` is the count the office's card wants, from the same read.
 *
 * Deliberately per day. It is written a few dozen times each morning and never
 * touched again, so the collection grows by one small document per school day
 * and nothing ever queries across it.
 */
exports.onRegisterWritten = onDocumentWritten(
  { document: 'schools/{schoolId}/attendance/{dayId}', region: 'europe-west1' },
  async (event) => {
    const { schoolId } = event.params;
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    const date = after?.date ?? before?.date;
    const classId = after?.classId ?? before?.classId;
    if (!date || !classId) return;

    const wasIn = before?.submitted === true;
    const isIn = after?.submitted === true;
    if (wasIn === isIn) return;

    await sdoc(schoolId, `stats/day_${date}`)
      .set(
        {
          date,
          submitted: FieldValue.increment(isIn ? 1 : -1),
          /* A map of class id to true. `FieldValue.delete()` inside a merge
             removes the key entirely, so an unsubmitted register leaves no
             trace rather than a `false` the client has to know to ignore. */
          classes: { [classId]: isIn ? true : FieldValue.delete() },
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      )
      .catch(() => {});
  },
);

/* ------------------------------------------------------------------- CBT */

/**
 * The nightly CBT purge — see `functions/purge.js` for the rule and why.
 *
 * 02:30 Lagos time, when no school is sitting anything. Needs Cloud Scheduler,
 * which comes with the Blaze plan this project's other functions already
 * require; the first deploy creates the job.
 */
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { purgeDue } = require('./purge');

exports.purgeExamAttempts = onSchedule(
  {
    schedule: 'every day 02:30',
    timeZone: 'Africa/Lagos',
    region: 'europe-west1',
    timeoutSeconds: 540,
    memory: '512MiB',
    retryCount: 1,
  },
  async () => {
    const report = await purgeDue(db, new Date());
    console.log('[purge] done', JSON.stringify(report));
  },
);

/* ------------------------------------------------------- family search */

/**
 * Fill in the family search fields on every account in the caller's school.
 *
 * Called once, from the Families screen, by an administrator. After that the
 * `onUserWritten` trigger keeps them right. Safe to run again: accounts that
 * already carry the right fields are not written.
 */
exports.prepareFamilySearch = onCall(
  { region: 'europe-west1', timeoutSeconds: 540, memory: '512MiB' },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Please sign in first.');
    const profile = (await db.doc(`users/${uid}`).get()).data();
    if (!profile || profile.status !== 'active' || !['admin', 'superadmin'].includes(profile.role) || !profile.schoolId) {
      throw new HttpsError('permission-denied', 'Only the school office can do this.');
    }
    const { FieldPath } = require('firebase-admin/firestore');
    return prepareSchool(db, profile.schoolId, { FieldPath });
  },
);
