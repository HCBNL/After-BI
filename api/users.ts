/**
 * POST /api/users: staff accounts. IT keeps them, when the owner allows it
 * (Settings, What IT may change); the owner (super admin) adds, changes and
 * suspends IT accounts only, so the business is never locked out.
 *
 *   create         a new account with a temporary password
 *   update         role, branches, company, department, manager and details
 *   setActive      suspend or restore; suspending ends every session at once
 *   resetPassword  a new temporary password
 *   delete         the super admin only: the account gone for good (see wipeAccount)
 *
 * A temporary password works only to sign in once: the owner must replace it
 * with their own before they can do anything else.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { isGroupWide, isRole, MAX_BRANCHES } from '../src/shared/claims.js';
import { passwordProblems, RULE_LABEL } from '../src/shared/password.js';
import { nameKeys, personName, searchName } from '../src/shared/text.js';
import { roleOf, type UserProfile } from '../src/types/index.js';
import { adminAuth, adminDb } from './_lib/admin.js';
import { endpoint, ids, optionalText, Problem, readBody, text, worker } from './_lib/http.js';
import { hashPassword } from './_lib/hash.js';
import { assignEmployeeCode, auditNow, nameOf, profile, reindexPeople, revokeSessions, syncClaims } from './_lib/records.js';

function temporary(password: unknown, email: string): string {
  const value = typeof password === 'string' ? password : '';
  const problems = passwordProblems(value, email);
  if (problems.length) {
    throw new Problem(400, `The temporary password needs: ${problems.map((p) => RULE_LABEL[p].toLowerCase()).join(', ')}.`);
  }
  return value;
}

async function checkStructure(input: { companyId?: string; branchIds: string[]; departmentId?: string; managerId?: string }) {
  const db = adminDb();
  if (input.companyId && !(await db.collection('companies').doc(input.companyId).get()).exists) {
    throw new Problem(400, 'That company does not exist.');
  }
  for (const id of input.branchIds) {
    if (!(await db.collection('branches').doc(id).get()).exists) throw new Problem(400, 'One of the branches does not exist.');
  }
  if (input.departmentId && !(await db.collection('departments').doc(input.departmentId).get()).exists) {
    throw new Problem(400, 'That department does not exist.');
  }
  if (input.managerId && !(await db.collection('users').doc(input.managerId).get()).exists) {
    throw new Problem(400, 'That manager does not exist.');
  }
}

/**
 * May this caller touch accounts holding these roles? IT, with staff accounts
 * switched on, any account but a super admin's; the owner, IT accounts only.
 */
async function mayManage(who: { uid: string; claims: { r: string } }, roles: (string | undefined)[]) {
  if (who.claims.r === 'super_admin') {
    /* With no IT person yet, the super admin keeps every account. */
    if (!(await staffed()).includes('it')) return;
    if (!roles.every((r) => r === 'it')) throw new Problem(403, 'IT keeps staff accounts. The super admin adds, changes or suspends IT accounts only.');
    return;
  }
  const access = (await adminDb().collection('itAccess').doc('main').get()).data() as { powers?: Record<string, boolean> } | undefined;
  if (access?.powers?.people === false) throw new Problem(403, 'The owner has not given IT staff accounts. Ask the super admin to turn it on in Settings.');
  if (roles.includes('super_admin')) throw new Problem(403, 'Only the owner’s own account can be a super admin. IT cannot add or change it.');
}

/**
 * A renamed person is renamed wherever their name was kept for quick reading:
 * the names on their direct chats (the chat list shows those), their payroll
 * record and their sign-in name. Messages already sent keep the name they
 * were sent under, as a record.
 */
async function renameEverywhere(uid: string, name: string, actorName: string) {
  const db = adminDb();
  const chats = await db.collection('conversations').where('memberIds', 'array-contains', uid).get();
  for (let i = 0; i < chats.docs.length; i += 400) {
    const batch = db.batch();
    for (const d of chats.docs.slice(i, i + 400)) {
      const names = d.data().memberNames as Record<string, string> | undefined;
      if (names && uid in names) batch.update(d.ref, { [`memberNames.${uid}`]: name });
    }
    await batch.commit();
  }
  const hr = db.collection('hrProfiles').doc(uid);
  if ((await hr.get().catch(() => null))?.exists) await hr.update({ name, updatedAt: new Date().toISOString(), updatedByName: actorName }).catch(() => undefined);
  await adminAuth().updateUser(uid, { displayName: name }).catch(() => undefined);
}

/**
 * Everything that is the person, gone: their sign-in, profile, password
 * history, photo, payroll profile and salary account, spending access, chat
 * read marks, notifications, and their direct chats (both sides, messages
 * included). They leave every group chat; what they said there stays, under
 * the name they said it with.
 *
 * Business records stay on purpose: expenses, approvals, attendance, payslips,
 * payroll runs, stock and ledger entries and the audit log. Deleting those
 * would break the books and the month ends already closed; they keep the
 * person's name as written at the time.
 *
 * Also used to clear a sign-in left behind when a profile was deleted by hand
 * in the Firebase console, so the same email can be used again.
 */
async function wipeAccount(uid: string): Promise<{ chats: number }> {
  const db = adminDb();
  await adminAuth()
    .deleteUser(uid)
    .catch((e: { code?: string }) => {
      if (e.code !== 'auth/user-not-found') throw e;
    });

  const own = ['users', 'secrets', 'avatars', 'hrProfiles', 'salaryAccounts', 'spendAccess', 'inbox'];
  await Promise.all(own.map((c) => db.collection(c).doc(uid).delete().catch(() => undefined)));

  const notes = await db.collection('notifications').where('userId', '==', uid).get();
  for (let i = 0; i < notes.docs.length; i += 400) {
    const batch = db.batch();
    notes.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }

  let chats = 0;
  const convs = await db.collection('conversations').where('memberIds', 'array-contains', uid).get();
  for (const c of convs.docs) {
    if (c.data().kind === 'direct') {
      await db.recursiveDelete(c.ref);
      chats += 1;
    } else {
      /* Out of the group; if they were its last admin, the longest standing member takes over. */
      const d = c.data() as { memberIds: string[]; createdBy: string; adminIds?: string[] };
      const memberIds = d.memberIds.filter((x) => x !== uid);
      const kept = (d.adminIds ?? [d.createdBy]).filter((x) => x !== uid && memberIds.includes(x));
      await c.ref
        .update({
          memberIds,
          [`memberNames.${uid}`]: FieldValue.delete(),
          adminIds: kept.length || !memberIds.length ? kept : [memberIds[0]],
        })
        .catch(() => undefined);
      await c.ref.collection('reads').doc(uid).delete().catch(() => undefined);
    }
  }
  return { chats };
}

/** The roles at least one active person holds. */
async function staffed(): Promise<string[]> {
  const snap = await adminDb().collection('users').select('role', 'active').get();
  return [...new Set(snap.docs.filter((d) => d.data().active !== false).map((d) => roleOf(d.data().role) ?? ''))].filter(Boolean).sort();
}

/**
 * group/staffing: who holds which role, read by the security rules so the
 * super admin covers only the roles nobody holds. Written after every change
 * to an account.
 */
async function recordStaffing() {
  await adminDb().collection('group').doc('staffing').set({ held: await staffed(), updatedAt: new Date().toISOString() });
}

function roleAndBranches(body: Record<string, unknown>) {
  if (!isRole(body.role)) throw new Problem(400, 'Choose a role.');
  const role = body.role;
  const branchIds = isGroupWide(role) ? [] : ids(body.branchIds ?? [], 'Branches', MAX_BRANCHES);
  if (!isGroupWide(role) && branchIds.length === 0) throw new Problem(400, 'Choose at least one branch for this role.');
  return { role, branchIds };
}

async function tellHr(title: string, body: string): Promise<void> {
  const db = adminDb();
  const hr = await db.collection('users').where('role', '==', 'hr').where('active', '==', true).limit(20).get();
  const batch = db.batch();
  hr.docs.forEach((d) => batch.set(db.collection('notifications').doc(), { userId: d.id, title, body, link: '/app/payroll', at: new Date().toISOString(), read: false }));
  if (!hr.empty) await batch.commit();
}

export default endpoint(['POST'], async (req) => {
  const admin = await worker(req, ['super_admin', 'it']);
  const body = await readBody(req);
  const db = adminDb();
  const actorName = await nameOf(admin.uid);

  switch (body.action) {
    case 'create': {
      const email = text(body.email, 'Email', { max: 200 }).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Problem(400, 'That email address does not look right.');
      const firstName = text(body.firstName, 'First name', { max: 60 });
      const lastName = text(body.lastName, 'Last name', { max: 60 });
      const { role, branchIds } = roleAndBranches(body);
      await mayManage(admin, [role]);
      const companyId = optionalText(body.companyId, 100);
      const departmentId = optionalText(body.departmentId, 100);
      const managerId = optionalText(body.managerId, 100);
      await checkStructure({ companyId, branchIds, departmentId, managerId });
      const password = temporary(body.tempPassword, email);

      /*
       * A sign-in with this email but no profile is a leftover (a profile
       * deleted by hand in the console). It is cleared first, so the email can
       * be used again. A sign-in that still has a profile is a real account.
       */
      const left = await adminAuth().getUserByEmail(email).catch(() => null);
      if (left) {
        if ((await db.collection('users').doc(left.uid).get()).exists) {
          throw new Problem(409, 'An account with that email already exists. To use the email again, delete that account first.');
        }
        await wipeAccount(left.uid);
        await auditNow({ actorId: admin.uid, actorName, action: 'user_deleted', target: `users/${left.uid}`, detail: `${email}, leftover sign-in cleared` });
      }

      let uid: string;
      try {
        uid = (await adminAuth().createUser({ email, password, displayName: `${firstName} ${lastName}` })).uid;
      } catch (e) {
        if ((e as { code?: string }).code === 'auth/email-already-exists') {
          throw new Problem(409, 'An account with that email already exists.');
        }
        throw e;
      }

      const doc: Omit<UserProfile, 'id' | 'createdAt'> = {
        email,
        firstName,
        lastName,
        title: optionalText(body.title, 20),
        role,
        companyId,
        branchIds,
        departmentId,
        managerId,
        position: optionalText(body.position, 80),
        phone: optionalText(body.phone, 30),
        searchName: searchName(firstName, lastName),
        nameKeys: nameKeys({ firstName, lastName, email }),
        active: true,
        claimsVersion: 1,
        createdBy: admin.uid,
      };
      await db.collection('users').doc(uid).set({ ...doc, createdAt: FieldValue.serverTimestamp() });
      await db.collection('secrets').doc(uid).set({ pwAt: 0, history: [await hashPassword(password)], serverRevokeAt: Date.now() });
      await syncClaims({ ...doc, id: uid, createdAt: '' }, 0);
      await assignEmployeeCode(uid).catch(() => undefined);
      await auditNow({ actorId: admin.uid, actorName, action: 'user_created', target: `users/${uid}`, detail: `${firstName} ${lastName}, ${role}` });
      /* HR is told at once, so the new person gets a salary and attendance sites before payroll. */
      await tellHr(`${firstName} ${lastName} joined`, `Set their salary, start date and sites in Payroll, Salaries, and enter their salary account under Salary accounts.`).catch(() => undefined);
      await recordStaffing();
      return { uid };
    }

    case 'update': {
      const uid = text(body.uid, 'Account');
      const before = await profile(uid);
      if (!before) throw new Problem(404, 'That account does not exist.');
      const { role, branchIds } = roleAndBranches(body);
      if (uid === admin.uid && role !== before.role) throw new Problem(400, 'You cannot change your own role.');
      await mayManage(admin, uid === admin.uid ? [] : [before.role, role]);
      const companyId = optionalText(body.companyId, 100);
      const departmentId = optionalText(body.departmentId, 100);
      const managerId = optionalText(body.managerId, 100);
      if (managerId === uid) throw new Problem(400, 'A person cannot be their own manager.');
      await checkStructure({ companyId, branchIds, departmentId, managerId });

      const firstName = text(body.firstName, 'First name', { max: 60 });
      const lastName = text(body.lastName, 'Last name', { max: 60 });
      /* A person's name is theirs: only the owner changes it, so nobody can quietly become someone else. */
      if ((firstName !== before.firstName || lastName !== before.lastName) && admin.claims.r !== 'super_admin') {
        throw new Problem(403, 'Only the super admin changes a person’s name.');
      }
      const access = role !== before.role || branchIds.join('|') !== before.branchIds.join('|') ||
        (companyId ?? '') !== (before.companyId ?? '') || (departmentId ?? '') !== (before.departmentId ?? '');
      const patch = {
        firstName,
        lastName,
        title: optionalText(body.title, 20) ?? FieldValue.delete(),
        role,
        branchIds,
        companyId: companyId ?? FieldValue.delete(),
        departmentId: departmentId ?? FieldValue.delete(),
        managerId: managerId ?? FieldValue.delete(),
        position: optionalText(body.position, 80) ?? FieldValue.delete(),
        phone: optionalText(body.phone, 30) ?? FieldValue.delete(),
        searchName: searchName(firstName, lastName),
        nameKeys: nameKeys({ firstName, lastName, email: before.email, employeeCode: before.employeeCode }),
        claimsVersion: (before.claimsVersion ?? 0) + (access ? 1 : 0),
      };
      await db.collection('users').doc(uid).update(patch);
      /* Every save refreshes the names kept elsewhere, which also mends any left stale by an earlier rename. */
      await renameEverywhere(uid, `${firstName} ${lastName}`, actorName);
      if (access) {
        const after = await profile(uid);
        const pwAt = Number((await db.collection('secrets').doc(uid).get()).data()?.pwAt ?? 0);
        if (after) await syncClaims(after, pwAt);
        /* Access taken away must stop now, not when a token next expires. */
        await revokeSessions(uid);
      }
      await auditNow({
        actorId: admin.uid,
        actorName,
        action: access ? 'user_access_changed' : 'user_updated',
        target: `users/${uid}`,
        detail: access ? `${before.role} to ${role}; branches ${before.branchIds.length} to ${branchIds.length}` : undefined,
      });
      await recordStaffing();
      return { ok: true };
    }

    /* The owner renames anyone, IT accounts and staff alike; nothing else changes. */
    case 'rename': {
      if (admin.claims.r !== 'super_admin') throw new Problem(403, 'Only the super admin changes a person’s name.');
      const uid = text(body.uid, 'Account');
      const before = await profile(uid);
      if (!before) throw new Problem(404, 'That account does not exist.');
      const firstName = text(body.firstName, 'First name', { max: 60 });
      const lastName = text(body.lastName, 'Last name', { max: 60 });
      await db.collection('users').doc(uid).update({
        firstName,
        lastName,
        searchName: searchName(firstName, lastName),
        nameKeys: nameKeys({ firstName, lastName, email: before.email, employeeCode: before.employeeCode }),
      });
      await renameEverywhere(uid, `${firstName} ${lastName}`, actorName);
      await auditNow({ actorId: admin.uid, actorName, action: 'user_renamed', target: `users/${uid}`, detail: `${personName(before)} to ${firstName} ${lastName}` });
      return { ok: true };
    }

    case 'setActive': {
      const uid = text(body.uid, 'Account');
      const active = body.active === true;
      if (uid === admin.uid && !active) throw new Problem(400, 'You cannot suspend your own account.');
      const person = await profile(uid);
      if (!person) throw new Problem(404, 'That account does not exist.');
      await mayManage(admin, [person.role]);
      await adminAuth().updateUser(uid, { disabled: !active });
      await db.collection('users').doc(uid).update({ active, claimsVersion: (person.claimsVersion ?? 0) + 1 });
      const pwAt = Number((await db.collection('secrets').doc(uid).get()).data()?.pwAt ?? 0);
      await syncClaims({ ...person, active, claimsVersion: (person.claimsVersion ?? 0) + 1 }, pwAt);
      await revokeSessions(uid);
      /* Suspended staff leave payroll and attendance; restored staff come back. */
      const hr = db.collection('hrProfiles').doc(uid);
      if ((await hr.get().catch(() => null))?.exists) {
        await hr.update({ active, updatedAt: new Date().toISOString(), updatedByName: actorName }).catch(() => undefined);
      }
      await auditNow({ actorId: admin.uid, actorName, action: active ? 'user_restored' : 'user_suspended', target: `users/${uid}`, detail: personName(person) });
      await recordStaffing();
      return { ok: true };
    }

    /*
     * The owner's last resort: the account gone for good, not suspended.
     * The super admin only, never their own account or another super admin,
     * and only with the person's email typed back as the confirmation.
     */
    case 'delete': {
      if (admin.claims.r !== 'super_admin') throw new Problem(403, 'Only the super admin deletes accounts. Suspend it instead.');
      const uid = text(body.uid, 'Account');
      if (uid === admin.uid) throw new Problem(400, 'You cannot delete your own account.');
      const person = await profile(uid);
      if (!person) throw new Problem(404, 'That account does not exist.');
      if (person.role === 'super_admin') throw new Problem(400, 'A super admin account cannot be deleted.');
      const typed = text(body.confirm, 'Confirmation', { max: 200 }).trim().toLowerCase();
      if (typed !== person.email.toLowerCase()) throw new Problem(400, 'Type the person’s email exactly to confirm.');
      const { chats } = await wipeAccount(uid);
      await auditNow({ actorId: admin.uid, actorName, action: 'user_deleted', target: `users/${uid}`, detail: `${personName(person)}, ${person.email}, ${chats} direct chats removed` });
      await recordStaffing();
      return { ok: true };
    }

    case 'reindex': {
      await mayManage(admin, admin.claims.r === 'it' ? [] : ['staff']);
      const changed = await reindexPeople();
      await recordStaffing();
      return { changed };
    }

    case 'resetPassword': {
      const uid = text(body.uid, 'Account');
      const person = await profile(uid);
      if (!person) throw new Problem(404, 'That account does not exist.');
      await mayManage(admin, [person.role]);
      const password = temporary(body.tempPassword, person.email);
      await adminAuth().updateUser(uid, { password });
      await revokeSessions(uid);
      await db.collection('secrets').doc(uid).set({ pwAt: 0 }, { merge: true });
      await syncClaims(person, 0);
      await auditNow({ actorId: admin.uid, actorName, action: 'user_password_reset', target: `users/${uid}`, detail: personName(person) });
      return { ok: true };
    }

    default:
      throw new Problem(400, 'Unknown action.');
  }
});
