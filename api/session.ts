/**
 * GET /api/session: run once each time the app opens.
 *
 * Confirms the account exists and is active, keeps the person's claims in
 * step with their profile, and reports how old their password is.
 *
 * It also catches a password changed outside FounderBell. The "forgot
 * password" email and the Firebase console both change a password without our
 * rules, and both end every session as they do. A session end that FounderBell
 * did not cause therefore means the password was changed elsewhere, and the
 * person is asked to choose one that meets the rules before they can work.
 *
 * The first super admin is the account whose email matches OWNER_EMAIL. They
 * create their own login in the Firebase console, sign in once, and are given
 * the role here.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { passwordAge } from '../src/shared/password.js';
import { buildClaims } from '../src/shared/claims.js';
import { searchName } from '../src/shared/text.js';
import { ROLES } from '../src/types/index.js';
import { adminAuth, adminDb } from './_lib/admin.js';
import { caller, endpoint, Problem } from './_lib/http.js';
import { assignEmployeeCode, auditNow, profile, secret, syncClaims } from './_lib/records.js';

/** Seconds of slack between our revoke and Firebase's own record of it. */
const SLACK_MS = 120_000;

export default endpoint(['GET', 'POST'], async (req) => {
  const who = await caller(req);
  const db = adminDb();
  let person = await profile(who.uid);

  const owner = (process.env.OWNER_EMAIL ?? '').trim().toLowerCase();
  const isOwner = Boolean(owner) && who.email.toLowerCase() === owner;

  /*
   * A profile typed by hand in the Firebase console (a role spelt "superadmin",
   * no branches, no active flag) would lock its owner out. For the owner, put
   * it right, keeping the names they typed. Anyone else's must be fixed by a
   * super admin on the Staff page.
   */
  if (person && !(ROLES as readonly string[]).includes(person.role)) {
    if (!isOwner) throw new Problem(403, 'Your account is not set up correctly. Ask your administrator to open it on the Staff page and save it again.', 'bad_profile');
    const firstName = (person.firstName || who.email.split('@')[0]).trim();
    const lastName = (person.lastName ?? '').trim();
    person = {
      ...person,
      email: who.email,
      firstName,
      lastName,
      role: 'super_admin',
      branchIds: [],
      searchName: searchName(firstName, lastName),
      active: true,
      claimsVersion: (person.claimsVersion ?? 0) + 1,
    };
    const { id: _id, createdAt: _c, ...repaired } = person;
    await db.collection('users').doc(who.uid).set(repaired, { merge: true });
    const existing = await db.collection('secrets').doc(who.uid).get();
    if (!existing.exists) await db.collection('secrets').doc(who.uid).set({ pwAt: 0, history: [], serverRevokeAt: Date.now() });
    await auditNow({ actorId: who.uid, actorName: who.email, action: 'owner_repaired', target: `users/${who.uid}` });
  }
  if (person) {
    /* A role from the first build is moved to the role it became, once, for everyone. */
    const stored0 = (await db.collection('users').doc(who.uid).get()).data() ?? {};
    if (stored0.role !== person.role && (ROLES as readonly string[]).includes(person.role)) {
      person = { ...person, claimsVersion: (person.claimsVersion ?? 0) + 1 };
      await db.collection('users').doc(who.uid).set({ role: person.role, claimsVersion: person.claimsVersion }, { merge: true });
      await auditNow({ actorId: who.uid, actorName: who.email, action: 'role_renamed', target: `users/${who.uid}`, detail: `${String(stored0.role)} is now ${person.role}` });
    }
    /* Save the fields profile() fills in, so the Staff page and the database rules see them too. */
    const stored = (await db.collection('users').doc(who.uid).get()).data() ?? {};
    const missing: Record<string, unknown> = {};
    if (typeof stored.active !== 'boolean') missing.active = person.active;
    if (!Array.isArray(stored.branchIds)) missing.branchIds = person.branchIds;
    if (Object.keys(missing).length) await db.collection('users').doc(who.uid).set(missing, { merge: true });
    /* Everyone gets a staff number the first time they sign in after this build. */
    if (!stored.employeeCode) {
      const code = await assignEmployeeCode(who.uid).catch(() => undefined);
      if (code) person = { ...person, employeeCode: code };
    }
  }

  if (!person) {
    if (!isOwner) {
      throw new Problem(403, 'This sign-in has no FounderBell account. Ask your administrator to create one.', 'no_account');
    }
    const [first, ...rest] = (who.token.name ?? who.email.split('@')[0]).split(' ');
    const now = new Date().toISOString();
    person = {
      id: who.uid,
      email: who.email,
      firstName: first || 'Owner',
      lastName: rest.join(' '),
      role: 'super_admin',
      branchIds: [],
      searchName: searchName(first || 'Owner', rest.join(' ')),
      active: true,
      claimsVersion: 1,
      createdAt: now,
    };
    const { id: _id, ...doc } = person;
    await db.collection('users').doc(who.uid).set({ ...doc, createdAt: FieldValue.serverTimestamp() });
    await db.collection('secrets').doc(who.uid).set({ pwAt: 0, history: [], serverRevokeAt: Date.now() }, { merge: true });
    await auditNow({ actorId: who.uid, actorName: who.email, action: 'owner_created', target: `users/${who.uid}` });
    const code = await assignEmployeeCode(who.uid).catch(() => undefined);
    if (code) person = { ...person, employeeCode: code };
  }

  if (!person.active) throw new Problem(403, 'Your account has been suspended. Speak to your administrator.', 'suspended');

  const record = await adminAuth().getUser(who.uid);
  const s = await secret(who.uid);
  let pwAt = s.pwAt;

  const revokedAt = record.tokensValidAfterTime ? new Date(record.tokensValidAfterTime).getTime() : 0;
  if (pwAt > 0 && revokedAt > s.serverRevokeAt + SLACK_MS && revokedAt > pwAt * 1000 + SLACK_MS) {
    pwAt = 0;
    await db.collection('secrets').doc(who.uid).set({ pwAt: 0 }, { merge: true });
    await auditNow({
      actorId: who.uid,
      actorName: `${person.firstName} ${person.lastName}`.trim(),
      action: 'password_changed_outside',
      target: `users/${who.uid}`,
      detail: 'Password was changed outside FounderBell; a compliant password is now required.',
    });
  }

  const expected = buildClaims({
    role: person.role,
    branchIds: person.branchIds,
    companyId: person.companyId,
    departmentId: person.departmentId,
    passwordChangedAtSeconds: pwAt,
    version: person.claimsVersion ?? 0,
  });
  const current = who.claims;
  const stale =
    !current ||
    current.r !== expected.r ||
    current.pw !== expected.pw ||
    current.v !== expected.v ||
    (current.co ?? '') !== (expected.co ?? '') ||
    (current.dp ?? '') !== (expected.dp ?? '') ||
    (current.br ?? []).join('|') !== (expected.br ?? []).join('|');
  if (stale) await syncClaims(person, pwAt);

  await db.collection('users').doc(who.uid).update({ lastSeenAt: FieldValue.serverTimestamp() }).catch(() => undefined);

  const age = passwordAge(pwAt);
  return {
    profile: person,
    password: { changedAt: pwAt ? new Date(pwAt * 1000).toISOString() : null, ...age },
    /* The app must fetch a fresh token before its next database call. */
    refresh: stale,
  };
});
