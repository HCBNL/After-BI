/**
 * POST /api/password: change your own password.
 *
 * Works with an expired password, because that is exactly when it is needed.
 * Checks the current password with Firebase, enforces the rules (12 or more
 * characters, capital and small letters, a number and a symbol), refuses the
 * last five passwords, then ends every other session.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { HISTORY, passwordProblems, RULE_LABEL } from '../src/shared/password.js';
import { adminAuth, adminDb } from './_lib/admin.js';
import { caller, endpoint, Problem, readBody } from './_lib/http.js';
import { hashPassword, matchesHash, usedBefore } from './_lib/hash.js';
import { auditNow, profile, revokeSessions, secret, syncClaims } from './_lib/records.js';

async function currentPasswordIsRight(email: string, password: string): Promise<boolean> {
  const key = process.env.VITE_FIREBASE_API_KEY;
  if (!key) throw new Problem(503, 'The server is missing VITE_FIREBASE_API_KEY.');
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: false }),
  });
  if (res.ok) return true;
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  if ((body.error?.message ?? '').startsWith('TOO_MANY_ATTEMPTS')) {
    throw new Problem(429, 'Too many attempts. Wait a few minutes and try again.');
  }
  return false;
}

export default endpoint(['POST'], async (req) => {
  const who = await caller(req);
  const body = await readBody(req);
  const current = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const next = typeof body.newPassword === 'string' ? body.newPassword : '';

  const person = await profile(who.uid);
  if (!person || !person.active) throw new Problem(403, 'Your account is not active.');
  if (!current) throw new Problem(400, 'Enter your current password.');

  const problems = passwordProblems(next, person.email);
  if (problems.length) {
    throw new Problem(400, `The new password needs: ${problems.map((p) => RULE_LABEL[p].toLowerCase()).join(', ')}.`, 'weak');
  }
  if (next === current) throw new Problem(400, 'Choose a password different from your current one.', 'same');
  if (!(await currentPasswordIsRight(person.email, current))) {
    throw new Problem(400, 'Your current password is not right.', 'wrong_current');
  }

  const s = await secret(who.uid);
  if (await usedBefore(next, s.history)) {
    throw new Problem(400, `You used that password recently. Choose one you have not used in your last ${HISTORY}.`, 'reused');
  }

  await adminAuth().updateUser(who.uid, { password: next });
  await revokeSessions(who.uid);

  const pwAt = Math.floor(Date.now() / 1000);
  /* Keep the current one too, so going back to it is refused. */
  const history = [await hashPassword(next)];
  for (const old of s.history) if (history.length < HISTORY && !(await matchesHash(next, old))) history.push(old);

  await adminDb().collection('secrets').doc(who.uid).set({ pwAt, history }, { merge: true });
  await adminDb().collection('users').doc(who.uid).update({ passwordChangedAt: FieldValue.serverTimestamp() });
  await syncClaims(person, pwAt);
  await auditNow({
    actorId: who.uid,
    actorName: `${person.firstName} ${person.lastName}`.trim(),
    action: 'password_changed',
    target: `users/${who.uid}`,
  });
  return { ok: true, changedAt: new Date(pwAt * 1000).toISOString() };
});
