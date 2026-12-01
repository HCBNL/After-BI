/**
 * Who is allowed to do what.
 *
 * Two rules shape everything here.
 *
 * 1. **Nothing is frozen by workflow — only by a lock.** Submitting a score
 *    sheet does not freeze it. Publishing a result does not freeze it. A
 *    teacher who spots a mistake in week nine can go back and fix week three.
 *    The only thing that stops a record moving is a super administrator
 *    deciding it is final, and only a super administrator can undo that.
 *
 * 2. **You always own your own details.** A parent can correct their phone
 *    number at midnight without asking anyone. Locks apply to academic records,
 *    not to a person's own contact information.
 *
 * Capabilities are checked with `can()`, never by testing `role === 'admin'`
 * in a component. Add a capability here and the whole app agrees about it.
 */

import type { Editability, RecordLock, Role, UserProfile } from '@/types';

/* --------------------------------------------------------- capabilities -- */

export type Capability =
  // academic records
  | 'scores.view'
  | 'scores.edit'
  | 'scores.submit'
  | 'scores.retract'
  | 'results.view'
  | 'results.compile'
  | 'results.publish'
  | 'results.unpublish'
  | 'results.editRemarks'
  /**
   * A teacher's own sentence on their own class's report cards.
   *
   * Separate from `results.editRemarks`, which is the head's. The two remarks
   * are two signatures and the whole point of having both is that one person
   * cannot write them both — so the capability that grants one must not grant
   * the other. `firestore.rules` enforces the same split against the stored
   * document, field by field.
   */
  | 'results.editTeacherRemark'

  // people
  | 'students.view'
  | 'students.create'
  | 'students.edit'
  | 'students.delete'
  | 'staff.view'
  | 'staff.create'
  | 'staff.edit'
  | 'users.manageRoles'
  | 'users.suspend'

  // school
  | 'classes.edit'
  | 'subjects.edit'
  | 'settings.edit'

  // the two super-admin-only powers
  | 'records.lock'
  | 'records.unlock'

  // self
  | 'profile.editOwn'
  | 'children.editOwn';

/*
 * A teacher enters marks and writes lesson notes. That is the whole job.
 *
 * There is no form teacher any more. Compiling a class's report cards used to
 * belong to whoever held that title, which meant a school had to appoint one
 * per class, remember to re-appoint every September, and wait on a person who
 * may not be in that day. The app already does the arithmetic; the head
 * teacher reads the result and approves it. So compiling and remarks moved to
 * the office, where the approval was always going to happen anyway.
 */
const TEACHER: Capability[] = [
  'scores.view', 'scores.edit', 'scores.submit', 'scores.retract',
  'results.view', 'results.editTeacherRemark',
  'students.view', 'staff.view',
  'profile.editOwn',
];

const ADMIN: Capability[] = [
  ...TEACHER,
  'results.compile', 'results.editRemarks', 'results.publish', 'results.unpublish',
  'students.create', 'students.edit',
  'staff.create', 'staff.edit', 'users.suspend',
  'classes.edit', 'subjects.edit', 'settings.edit',
];

const SUPERADMIN: Capability[] = [
  ...ADMIN,
  'students.delete',
  'users.manageRoles',
  'records.lock',
  'records.unlock',
];

/*
 * The owner holds no school capability at all, and that is the point.
 *
 * It is tempting to give the platform account everything — it is the most
 * powerful login there is. But capabilities here are all school-scoped, and the
 * owner has no school: every `can()` in the app runs on a screen that reads one
 * tenant's children, marks or fees. An owner who could pass those checks would
 * be one forgotten guard away from reading a school's records without anybody
 * at that school ever granting it. Creating schools is not a capability; it is
 * a separate portal, guarded by the role itself.
 */
const OWNER: Capability[] = [];

/**
 * A family signs in to look, and to correct the two or three things about
 * their own child that only they know.
 *
 * This used to be two lists — a parent's and a smaller student's — and the
 * difference between them never earned its keep. Neither can submit anything:
 * marking happens on paper and teachers record it afterwards, so there is no
 * write in the portal beyond a photograph, a phone number and a blood group.
 * `students.view` and `staff.view` are not the directories they sound like;
 * the security rules refuse a family every child but their own and every
 * member of staff but a teacher, so what they actually buy is the child's own
 * record and the name of the person teaching them.
 */
const FAMILY: Capability[] = [
  'results.view', 'students.view', 'staff.view',
  'profile.editOwn', 'children.editOwn',
];

export const CAPABILITIES: Record<Role, Capability[]> = {
  owner: OWNER,
  superadmin: SUPERADMIN,
  admin: ADMIN,
  teacher: TEACHER,
  pg: FAMILY,
  /* Field staff see only their demo dashboard, which is sample content. */
  agent: ['profile.editOwn'],
};

/** The single question every guard in the app asks. */
export function can(user: UserProfile | null | undefined, capability: Capability): boolean {
  if (!user || user.status === 'suspended') return false;
  return CAPABILITIES[user.role].includes(capability);
}

export function isSuperAdmin(user: UserProfile | null | undefined): boolean {
  return user?.role === 'superadmin';
}

/* ------------------------------------------------------------- lock keys -- */

export const lockKey = {
  termScores: (termId: string) => `term-scores:${termId}`,
  classScores: (termId: string, classId: string) => `class-scores:${termId}_${classId}`,
  termResults: (termId: string) => `term-results:${termId}`,
  session: (sessionId: string) => `session:${sessionId}`,
  student: (studentId: string) => `student:${studentId}`,
};

/** The locks that could stop a score sheet being edited, most specific first. */
export function scoreLockKeys(termId: string, classId: string): string[] {
  return [lockKey.classScores(termId, classId), lockKey.termScores(termId)];
}

/* ---------------------------------------------------------- editability -- */

const OPEN: Editability = { editable: true, reason: 'You can edit this.', lockedPermanently: false };

function lockedBy(lock: RecordLock, whoCanUnlock: string): Editability {
  return {
    editable: false,
    reason: `Locked by ${lock.lockedByName}. ${whoCanUnlock}`,
    lockedPermanently: true,
    lock,
  };
}

/**
 * Can this person edit a score sheet right now?
 *
 * Note what is deliberately NOT a blocker: `submitted`, and the term's
 * `resultsPublished` flag. Both are workflow states a teacher may reverse.
 */
export function scoreEditability(
  user: UserProfile | null,
  locks: RecordLock[],
  context: { termId: string; classId: string; teacherId?: string },
): Editability {
  if (!can(user, 'scores.edit')) {
    return { editable: false, reason: 'Your account cannot edit scores.', lockedPermanently: false };
  }

  const relevant = scoreLockKeys(context.termId, context.classId);
  const active = locks.find((lock) => lock.locked && relevant.includes(lock.id));

  if (active) {
    return lockedBy(
      active,
      isSuperAdmin(user)
        ? 'you can unlock it from Records & Locks.'
        : 'ask a super administrator to reopen it.',
    );
  }

  // A teacher may only touch their own allocation; admins may touch anything.
  if (user!.role === 'teacher' && context.teacherId && context.teacherId !== user!.id) {
    return {
      editable: false,
      reason: 'This subject is allocated to another teacher.',
      lockedPermanently: false,
    };
  }

  return OPEN;
}

/**
 * A student record. A parent may edit the pastoral half of their own child's
 * record — address, phone, allergies, blood group — but never the academic
 * half: class, admission number, stream.
 */
/**
 * What a parent may change on the child record itself.
 *
 * Contact details are no longer here — they live in `guardians/{studentId}`,
 * which teachers cannot read at all. What is left is the medical half, which a
 * teacher does need in front of them.
 */
export const PARENT_EDITABLE_STUDENT_FIELDS = [
  'bloodGroup',
  'genotype',
  'allergies',
  'photoURL',
] as const;

/*
 * `ROLE_HOME` was here, and it was a second copy of `HOME_FOR_ROLE` in
 * `AuthContext`. Nothing imported it, so for as long as it existed the app had
 * two answers to "where does this person land" and only one of them was ever
 * right. Removed rather than fixed.
 */
