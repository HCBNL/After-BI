/**
 * Creating somebody else's login, from inside the app.
 *
 * The obvious way to do this is a Cloud Function with the Admin SDK. That needs
 * the Blaze plan, and a school setting up for the first time is on Spark — so
 * the office would be stuck typing accounts into the Firebase console, one
 * field at a time, for every teacher and every parent. That is not a product.
 *
 * So it happens here instead, using a trick that is standard and safe:
 *
 *   `createUserWithEmailAndPassword` signs in as whoever it just created. On
 *   the app's normal Auth instance that would kick the administrator out of
 *   their own session halfway through onboarding a class. A *second* Firebase
 *   app, with its own Auth instance and its own in-memory session, has no such
 *   effect — the new account is created, the secondary instance signs it out
 *   again, and the administrator never notices.
 *
 * What this cannot do, and does not need to:
 *
 *   • Set custom claims. Nothing in this codebase reads them — `firestore.rules`
 *     resolves every role from `users/{uid}.role`, which is written here.
 *   • Hide the password from the person creating it. That is correct: a school
 *     office hands out an initial password on paper and the person changes it.
 *     There is no email-verification round trip a Nigerian parent with an
 *     unreliable inbox has to complete before they can see a result.
 *
 * The account and its profile document are written as one operation from the
 * caller's point of view. If the profile write fails, the auth account is left
 * behind — `createAccount` says so plainly rather than pretending, because a
 * half-made account is exactly the thing that produces "it took my password and
 * did nothing" a fortnight later.
 */

import { familySearchFields } from './familySearch';
import { initializeApp, deleteApp, type FirebaseApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut, updateProfile } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { COLLECTIONS, firebaseApp, requireDb } from './firebase';
import { requireSchool } from './tenant';
import type { Role, UserProfile } from '@/types';

/** Readable over the phone: no l/1/I, no O/0. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

/**
 * A password the office can read down a phone line without spelling it twice.
 *
 * Ten characters from a 55-character alphabet is about 58 bits — far beyond
 * anything guessable, and short enough to write on an admission slip.
 */
export function suggestPassword(length = 10): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
}

export interface NewAccount {
  email: string;
  password: string;
  role: Role;
  /**
   * Which school this account belongs to.
   *
   * Omitted by every screen inside a school — it defaults to the signed-in
   * administrator's own tenant, and an administrator can never create staff
   * anywhere else. The platform owner is the one caller that passes it, because
   * an owner has no school of their own: creating a school's first super
   * administrator is exactly the case where the target tenant is not the
   * caller's. `firestore.rules` checks the same thing again, independently.
   */
  schoolId?: string;
  firstName: string;
  lastName: string;
  title?: string;
  phone?: string;

  /** teacher */
  staffId?: string;
  qualification?: string;
  department?: string;
  subjectIds?: string[];
  levels?: string[];
  teachingClassIds?: string[];

  /** pg — the children this family account may see, and their classes */
  childIds?: string[];
  classIds?: string[];
  occupation?: string;
  address?: string;

  /**
   * The single-child fields the old `student` role used.
   *
   * Nothing passes these any more — a family account holds its children in
   * `childIds` however many there are — but the shape is left in place because
   * `createAccount` spreads whatever it is given, and a caller that still sets
   * them produces a working account rather than a silent omission.
   */
  studentId?: string;
  classId?: string;

  /** Field staff (`agent`) only: shown on their ID card and business card. */
  position?: string;
  location?: string;
}

export interface AccountResult {
  uid: string;
  profile: UserProfile;
}

/** Firebase's own wording, turned into something an administrator can act on. */
function readableAuthError(error: unknown): Error {
  const code = (error as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/email-already-in-use':
      return new Error('That email address already has an account. Search for it under Teachers or Students.');
    case 'auth/invalid-email':
      return new Error('That email address does not look right.');
    case 'auth/weak-password':
      return new Error('That password is too short. Use at least six characters.');
    case 'auth/operation-not-allowed':
      return new Error(
        'Email and password sign-in is switched off. Turn it on in Firebase console → Authentication → Sign-in method.',
      );
    case 'auth/network-request-failed':
      return new Error('No connection. Check the network and try again.');
    default:
      return new Error(error instanceof Error ? error.message : 'Could not create that account.');
  }
}

/**
 * Create one login and its profile.
 *
 * Returns the new uid. The caller stays signed in as themselves throughout.
 */
export async function createAccount(input: NewAccount): Promise<AccountResult> {
  if (!firebaseApp) {
    throw new Error('This site is not connected to a database yet, so accounts cannot be created.');
  }

  const email = input.email.trim().toLowerCase();
  const displayName = `${input.firstName.trim()} ${input.lastName.trim()}`.trim();

  // A throwaway app so the new sign-in lands somewhere that is not this tab's
  // session. The name has to be unique per call — two overlapping calls would
  // otherwise collide on the same app instance.
  let secondary: FirebaseApp | null = null;
  let uid: string;

  try {
    /*
     * A name that cannot collide. `Date.now()` did: two accounts created in
     * the same millisecond — which is exactly what admitting siblings in a
     * loop does — hit "Firebase App named 'account-maker-…' already exists".
     */
    const tag = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    secondary = initializeApp(firebaseApp.options, `account-maker-${tag}`);
    const secondaryAuth = getAuth(secondary);

    const credential = await createUserWithEmailAndPassword(secondaryAuth, email, input.password);
    uid = credential.user.uid;

    // Cosmetic, but it is what shows in the Firebase console's user list, and
    // an office looking for "Mrs Adeyemi" should not have to match uids.
    await updateProfile(credential.user, { displayName }).catch(() => {});
    await signOut(secondaryAuth).catch(() => {});
  } catch (error) {
    throw readableAuthError(error);
  } finally {
    if (secondary) await deleteApp(secondary).catch(() => {});
  }

  /*
   * The profile document is what actually grants the role. An auth account with
   * no profile cannot sign in — `AuthContext` signs it straight back out — so
   * if this write fails the account exists but is inert, and the message says
   * exactly that instead of a generic failure.
   */
  /*
   * The school the new account belongs to.
   *
   * This was missing, and it made every account created here unable to sign in:
   * `AuthContext.signIn` refuses a profile with no `schoolId` — correctly, since
   * `db.ts` resolves every read through `requireSchool()` and there would be
   * nothing for it to resolve. The account was created, the office wrote the
   * password down, and the teacher was told her password was wrong.
   *
   * It comes from the signed-in administrator's own tenant, never from the
   * form. An administrator can only ever create staff in their own school, and
   * the security rules check the same thing independently.
   */
  /* Field staff belong to no school, and the rules refuse a schoolId on them. */
  const agent = input.role === 'agent';
  const schoolId = agent ? undefined : (input.schoolId ?? requireSchool());

  const profile: UserProfile = {
    id: uid,
    role: input.role,
    ...(schoolId ? { schoolId } : {}),
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    email,
    status: 'active',
    createdAt: new Date().toISOString(),
    ...(input.title ? { title: input.title.trim() } : {}),
    ...(input.phone ? { phone: input.phone.trim() } : {}),

    ...(input.staffId ? { staffId: input.staffId.trim() } : {}),
    ...(input.qualification ? { qualification: input.qualification.trim() } : {}),
    ...(input.department ? { department: input.department.trim() } : {}),
    ...(input.subjectIds?.length ? { subjectIds: input.subjectIds } : {}),
    ...(input.levels?.length ? { levels: input.levels } : {}),
    ...(input.teachingClassIds?.length ? { teachingClassIds: input.teachingClassIds } : {}),

    ...(input.childIds?.length ? { childIds: input.childIds } : {}),
    ...(input.classIds?.length ? { classIds: input.classIds } : {}),
    ...(input.occupation ? { occupation: input.occupation.trim() } : {}),
    ...(input.address ? { address: input.address.trim() } : {}),

    ...(input.studentId ? { studentId: input.studentId } : {}),
    ...(input.classId ? { classId: input.classId } : {}),
    ...(input.position ? { position: input.position.trim() } : {}),
    ...(input.location ? { location: input.location.trim() } : {}),
  };

  /* Findable from the first second, rather than after the trigger runs. See `familySearch.ts`. */
  const searchable =
    input.role === 'pg' ? familySearchFields({ firstName: profile.firstName, lastName: profile.lastName, phone: input.phone }) : null;

  try {
    await setDoc(doc(requireDb(), COLLECTIONS.users, uid), searchable ? { ...profile, ...searchable } : profile);
  } catch (error) {
    throw new Error(
      `The login was created but its profile could not be saved, so it cannot sign in yet. ` +
        `Delete ${email} in Firebase console → Authentication and try again. ` +
        `(${error instanceof Error ? error.message : 'unknown error'})`,
    );
  }

  return { uid, profile };
}
