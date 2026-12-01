/**
 * One place that knows a role used to be spelled differently.
 *
 * WHY THIS FILE EXISTS
 *
 * `parent` and `student` were collapsed into one role, `pg`. The union in
 * `types/index.ts` no longer contains them, and TypeScript is happy about that
 * because TypeScript only sees the code. Firestore is not TypeScript. Every
 * family account created before the change still has `role: 'parent'` or
 * `role: 'student'` written into `users/{uid}`, and will until somebody runs
 * the conversion.
 *
 * If nothing translated, the moment this deploys every one of those people
 * signs in to a role the router has no route for, the capability table has no
 * row for, and `ROLE_LABEL[role]` renders as `undefined`. Which is to say: the
 * app would appear to have deleted its own parents.
 *
 * So the rule is: **a role string coming out of the database is untrusted
 * until it has been through `normaliseRole`.** There is exactly one place that
 * happens — `AuthContext`, as the profile is read — and everything downstream
 * gets the clean value. This file is small on purpose; it is a translation
 * table, not a policy.
 *
 * DELETING THIS
 *
 * When the last school has run the conversion, `normaliseRole` can be reduced
 * to a cast and `LEGACY_FAMILY_ROLES` deleted. The compiler will then walk you
 * through every remaining caller. Nothing else in the app hard-codes the old
 * strings, which is the whole reason they are gathered here.
 */

import { LEGACY_FAMILY_ROLES, ROLES, type Role, type UserProfile } from '@/types';

const LEGACY = new Set<string>(LEGACY_FAMILY_ROLES);
const KNOWN = new Set<string>(ROLES);

/**
 * A role string from anywhere — a Firestore document, a URL, an old invite —
 * turned into one this build understands.
 *
 * Unknown strings become `pg`, not `null`. A profile with a mangled role is a
 * bug, and the safe failure is the account that can see the least: `pg` sees
 * its own children and nothing else, and the security rules will refuse it
 * anything more regardless of what the client believes. Failing to `admin`
 * because a field was mistyped is how a data error becomes a breach.
 */
export function normaliseRole(raw: unknown): Role {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (KNOWN.has(value)) return value as Role;
  if (LEGACY.has(value)) return 'pg';
  return 'pg';
}

/** True for a stored role string that the conversion still has to rewrite. */
export function isLegacyFamilyRole(raw: unknown): boolean {
  return typeof raw === 'string' && LEGACY.has(raw.trim().toLowerCase());
}

/**
 * Is this stored role string a family account — exactly, with no guessing?
 *
 * Deliberately not `normaliseRole(raw) === 'pg'`. That function answers `pg`
 * for anything it does not recognise, which is the right default when the
 * question is "what may this person see" and precisely the wrong one when the
 * question is "is this account the family I am looking for". A profile with a
 * mistyped role must not have somebody's child attached to it.
 */
export function isFamilyRole(raw: unknown): boolean {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return value === 'pg' || LEGACY.has(value);
}

/**
 * Every child this account may see, whichever shape its profile is in.
 *
 * A converted parent has `childIds`. An unconverted student login has a single
 * `studentId` and no `childIds` at all. Both are families and both want the
 * same screen, so nothing above this line should have to know which it is
 * holding.
 *
 * Deduplicated because the conversion writes `childIds` and leaves `studentId`
 * in place — deliberately, so that a half-finished conversion is still a
 * working account — which means a converted student login legitimately has the
 * same id in both fields for a while.
 */
export function childrenOf(user: Pick<UserProfile, 'childIds' | 'studentId'> | null | undefined): string[] {
  if (!user) return [];
  const ids = [...(user.childIds ?? [])];
  if (user.studentId && !ids.includes(user.studentId)) ids.push(user.studentId);
  return ids;
}

/** The same question for classes, for the register and the assignment list. */
export function classesOf(user: Pick<UserProfile, 'classIds' | 'classId'> | null | undefined): string[] {
  if (!user) return [];
  const ids = [...(user.classIds ?? [])];
  if (user.classId && !ids.includes(user.classId)) ids.push(user.classId);
  return ids;
}

