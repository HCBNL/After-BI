/**
 * The CBT deletion rule — the reason CBT can live in the main app.
 *
 * An attempt per pupil per sitting is the fastest-growing thing CBT could
 * store. Kept for ever, it would outgrow every other collection within a few
 * exam seasons and hold marks nobody reads twice: the marks that matter were
 * typed onto the broadsheet by a teacher. So every attempt carries
 * `purgeAfter` (the sitting's `closesAt` + 30 days), and once that passes:
 *
 *   · every attempt for the sitting is deleted;
 *   · every PIN for it is deleted;
 *   · the frozen copy of the paper, and `purgeAfter`, are removed from the
 *     sitting;
 *   · one small `summary` is left on the sitting — class, subject, date,
 *     how many sat, highest, lowest, average — and its status becomes
 *     `purged`.
 *
 * Storage is then bounded by one exam season rather than by years.
 *
 * ORDER MATTERS, AND IT IS SUMMARY FIRST
 *
 * The summary is written before anything is deleted, and a rerun reuses a
 * summary that is already there rather than recomputing it. So if the job
 * dies half way through deleting, the next night finishes the deletion and
 * the figures still describe the whole class — not the handful of attempts
 * that happened to survive.
 */

const { FieldValue } = require('firebase-admin/firestore');

const CHUNK = 400;

async function deleteRefs(db, refs) {
  for (let i = 0; i < refs.length; i += CHUNK) {
    const batch = db.batch();
    for (const ref of refs.slice(i, i + CHUNK)) batch.delete(ref);
    await batch.commit();
  }
  return refs.length;
}

/** Objectives plus any theory a teacher marked. The same sum the score sheet prints. */
function attemptTotal(attempt) {
  const theory = Object.values(attempt.theoryMarks || {}).reduce((sum, mark) => sum + (Number(mark) || 0), 0);
  return (Number(attempt.score) || 0) + theory;
}

function summarise(sitting, attempts, now) {
  const totals = attempts.map(attemptTotal);
  const round = (n) => Math.round(n * 10) / 10;
  return {
    className: sitting.className || '',
    subjectName: sitting.subjectName || '',
    date: String(sitting.opensAt || '').slice(0, 10),
    sat: attempts.length,
    roll: Number(sitting.roll) || 0,
    highest: totals.length ? Math.max(...totals) : null,
    lowest: totals.length ? Math.min(...totals) : null,
    average: totals.length ? round(totals.reduce((a, b) => a + b, 0) / totals.length) : null,
    outOf: (Number(sitting.objectiveMarks) || 0) + (Number(sitting.theoryMarks) || 0),
    purgedAt: now.toISOString(),
  };
}

async function purgeSitting(db, schoolId, snap, now) {
  const sitting = snap.data();
  const attempts = await db.collection(`schools/${schoolId}/attempts`).where('sittingId', '==', snap.id).get();

  const summary = sitting.summary || summarise(sitting, attempts.docs.map((d) => d.data()), now);
  if (!sitting.summary) await snap.ref.update({ summary });

  const pins = await snap.ref.collection('pins').get();
  const removed = await deleteRefs(db, [...attempts.docs.map((d) => d.ref), ...pins.docs.map((d) => d.ref)]);

  /*
   * `purgeAfter` goes too, in the same write as the status. A document
   * without the field never matches the nightly `purgeAfter <= now` query, so
   * archived sittings stop being read every night for the rest of time — and
   * no composite index is needed to skip them.
   */
  await snap.ref.update({ status: 'purged', paper: FieldValue.delete(), purgeAfter: FieldValue.delete() });
  return removed;
}

/**
 * Everything due, in every school.
 *
 * Per school rather than a collection-group query: a collection-group query
 * on `purgeAfter` needs an index exemption somebody has to remember to deploy,
 * and the number of schools is small enough that walking them costs nothing.
 */
async function purgeDue(db, now = new Date()) {
  const cutoff = now.toISOString();
  const report = { sittings: 0, deleted: 0, strays: 0 };
  const schools = await db.collection('schools').select().get();

  for (const school of schools.docs) {
    const due = await db.collection(`schools/${school.id}/sittings`).where('purgeAfter', '<=', cutoff).get();
    for (const snap of due.docs) {
      if (snap.data().status === 'purged') continue;
      try {
        report.deleted += await purgeSitting(db, school.id, snap, now);
        report.sittings += 1;
      } catch (error) {
        // One bad sitting must not stop every other school's purge; tomorrow retries it.
        console.error('[purge] sitting', school.id, snap.id, error);
      }
    }

    // Attempts whose sitting was deleted by hand still carry their own date.
    const strays = await db.collection(`schools/${school.id}/attempts`).where('purgeAfter', '<=', cutoff).limit(CHUNK).get();
    report.strays += await deleteRefs(db, strays.docs.map((d) => d.ref));
  }

  return report;
}

module.exports = { purgeDue };
