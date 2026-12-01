/**
 * Collection names, and nothing else.
 *
 * WHY THESE ARE NOT IN `firebase.ts` ANY MORE
 *
 * They are strings. They were declared next to the client that uses them,
 * which reads well until you notice that importing one string pulled in the
 * whole Firebase SDK behind it: `firebase.ts` starts the app, the auth client
 * and the Firestore client at module scope, so anything that touched
 * `COLLECTIONS` was holding all of it.
 *
 * `AuthContext` is the file that made this matter. It needs the name of the
 * `users` collection before it has decided whether to load a database at all,
 * and while that name lived behind the SDK there was no way to defer the SDK.
 *
 * `firebase.ts` re-exports this, so every other caller is unchanged.
 *
 * Every one of these is a subcollection of `schools/{schoolId}` — see
 * `src/lib/tenant.ts` — with the single exception of `users`, which is a root
 * collection because the signed-in uid is all we have before the profile that
 * names the school has been read.
 */
export const COLLECTIONS = {
  users: 'users',
  students: 'students',
  guardians: 'guardians',
  documents: 'documents',
  classes: 'classes',
  subjects: 'subjects',
  sessions: 'sessions',
  terms: 'terms',
  scores: 'scores',
  results: 'results',
  attendance: 'attendance',
  lessonNotes: 'lessonNotes',
  questions: 'questions',
  schemes: 'schemes',
  aiUsage: 'aiUsage',
  /* CBT. `pins` is a subcollection of each sitting; see `ExamSitting`. */
  sittings: 'sittings',
  attempts: 'attempts',
  fees: 'fees',
  feeSchedules: 'feeSchedules',
  payments: 'payments',
  settings: 'settings',
  stats: 'stats',
  /* Root, not per-school: a school enquiring about GetSchool has no tenant yet. */
  productEnquiries: 'productEnquiries',
  locks: 'locks',
} as const;
