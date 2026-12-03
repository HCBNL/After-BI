/**
 * POST /api/users: staff accounts, for super admins only.
 *
 *   create         a new account with a temporary password
 *   update         role, branches, company, department, manager and details
 *   setActive      suspend or restore; suspending ends every session at once
 *   resetPassword  a new temporary password
 *
 * A temporary password works only to sign in once: the owner must replace it
 * with their own before they can do anything else.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { isGroupWide, isRole, MAX_BRANCHES } from '../src/shared/claims.js';
import { passwordProblems, RULE_LABEL } from '../src/shared/password.js';
import { nameKeys, personName, searchName } from '../src/shared/text.js';
import type { UserProfile } from '../src/types/index.js';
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
  const admin = await worker(req, ['super_admin']);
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
      const companyId = optionalText(body.companyId, 100);
      const departmentId = optionalText(body.departmentId, 100);
      const managerId = optionalText(body.managerId, 100);
      await checkStructure({ companyId, branchIds, departmentId, managerId });
      const password = temporary(body.tempPassword, email);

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
      await tellHr(`${firstName} ${lastName} joined`, `Set their monthly salary, start date and attendance sites in Payroll, Salaries.`).catch(() => undefined);
      return { uid };
    }

    case 'update': {
      const uid = text(body.uid, 'Account');
      const before = await profile(uid);
      if (!before) throw new Problem(404, 'That account does not exist.');
      const { role, branchIds } = roleAndBranches(body);
      if (uid === admin.uid && role !== 'super_admin') throw new Problem(400, 'You cannot remove your own super admin role.');
      const companyId = optionalText(body.companyId, 100);
      const departmentId = optionalText(body.departmentId, 100);
      const managerId = optionalText(body.managerId, 100);
      if (managerId === uid) throw new Problem(400, 'A person cannot be their own manager.');
      await checkStructure({ companyId, branchIds, departmentId, managerId });

      const firstName = text(body.firstName, 'First name', { max: 60 });
      const lastName = text(body.lastName, 'Last name', { max: 60 });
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
      return { ok: true };
    }

    case 'setActive': {
      const uid = text(body.uid, 'Account');
      const active = body.active === true;
      if (uid === admin.uid && !active) throw new Problem(400, 'You cannot suspend your own account.');
      const person = await profile(uid);
      if (!person) throw new Problem(404, 'That account does not exist.');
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
      return { ok: true };
    }

    case 'reindex': {
      return { changed: await reindexPeople() };
    }

    case 'resetPassword': {
      const uid = text(body.uid, 'Account');
      const person = await profile(uid);
      if (!person) throw new Problem(404, 'That account does not exist.');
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
