/**
 * Why can nobody sign in?
 *
 *   node scripts/doctor.mjs                     # check every account
 *   node scripts/doctor.mjs you@school.ng       # check one
 *
 * Signing in fails in five different ways in this codebase and four of them
 * produce the same shrug on screen. This reads the project with the service
 * account and says which one it actually is, in the order the app checks them:
 *
 *   1. Firebase Auth has no account with that email.
 *   2. The account exists but there is no `users/{uid}` document.
 *      -> AuthContext signs it straight back out.
 *   3. The document exists but carries no `schoolId`, and the role is not
 *      `owner`.
 *      -> "This account is not attached to a school yet." A project set up
 *         before the multi-tenant rebuild always hits this, because the old
 *         setup script never wrote the field. The other common cause is an
 *         account that should be `owner` — the platform account, which creates
 *         schools and deliberately belongs to none — but was made `superadmin`,
 *         which is a school's own most senior account and does need one.
 *   4. The `schoolId` names a school that was never created, or whose
 *      `settings/school` document is missing.
 *      -> Signs in, then every screen throws or shows "Your School".
 *   5. The role is missing or misspelled (`super_admin` matches nothing).
 *
 * It writes nothing. Run it as often as you like.
 */

import { readFile } from 'node:fs/promises';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

/*
 * `owner` was missing from this list, so the platform account — the one that
 * creates schools — was reported as "role is 'owner', which matches nothing".
 * It is a real role: see `Role` in `src/types/index.ts`.
 */
const ROLES = ['owner', 'superadmin', 'admin', 'teacher', 'pg'];

/*
 * `parent` and `student` were merged into `pg`. The app translates them as it
 * reads a profile and the rules answer to all three, so an account still
 * carrying one is not broken — it is waiting for the conversion on the
 * Accounts screen. Reported separately below rather than as a fault.
 */
const LEGACY_ROLES = ['parent', 'student'];
const ALL_ROLES = [...ROLES, ...LEGACY_ROLES];

const ok = (m) => console.log(`  \x1b[32m✓\x1b[0m  ${m}`);
const bad = (m) => console.log(`  \x1b[31m✗\x1b[0m  ${m}`);
const warn = (m) => console.log(`  \x1b[33m!\x1b[0m  ${m}`);
const fix = (m) => console.log(`     \x1b[36m→ ${m}\x1b[0m`);

/* ------------------------------------------------------------ credentials */

let raw;
try {
  raw = await readFile(new URL('../service-account.json', import.meta.url), 'utf8');
} catch {
  bad('service-account.json is not in the project root.');
  fix('Firebase Console → ⚙ Project settings → Service accounts → Generate new private key.');
  process.exit(1);
}

const sa = JSON.parse(raw);
initializeApp({ credential: cert(sa) });
const db = getFirestore();
const auth = getAuth();

console.log(`\n  Project: ${sa.project_id}\n`);

/* ----------------------------------------------------------- the schools */

const schools = await db.collection('schools').get();
if (schools.empty) {
  /*
   * Not fatal any more.
   *
   * This used to exit here, which meant the one account that can fix an empty
   * project — the owner, whose whole job is creating the first school — could
   * never be checked, on precisely the project where you most need to know
   * whether it can sign in.
   */
  warn('There are no schools yet. `schools/{schoolId}` is empty.');
  fix('Sign in as the owner and create one from the Schools screen, or: npm run setup -- --school <id>');
  console.log('');
} else {
  ok(`${schools.size} school(s): ${schools.docs.map((d) => d.id).join(', ')}`);
}

const settingsOk = new Set();
for (const school of schools.docs) {
  const settings = await db.doc(`schools/${school.id}/settings/school`).get();
  if (settings.exists) {
    settingsOk.add(school.id);
    const name = settings.data()?.name;
    if (name && name !== 'Your School') ok(`  ${school.id} → settings/school says "${name}"`);
    else warn(`  ${school.id} → settings/school exists but has no real name (screens will show "Your School")`);
  } else {
    bad(`  ${school.id} → settings/school is MISSING. Signing in will work, then screens break.`);
    fix(`npm run setup -- --school ${school.id}`);
  }
}

/* ------------------------------------------------------------- the users */

const wanted = process.argv[2]?.trim().toLowerCase();
console.log('');

const profiles = await db.collection('users').get();
if (profiles.empty) {
  bad('The root `users` collection is EMPTY — no account can sign in.');
  fix('npm run setup -- --school <id> --admin you@school.ng');
  console.log('');
  process.exit(1);
}

let broken = 0;
let checked = 0;

for (const snap of profiles.docs) {
  const p = snap.data();
  const email = (p.email ?? '').toLowerCase();
  if (wanted && email !== wanted) continue;
  checked += 1;

  const label = `${email || '(no email on profile)'} [${snap.id.slice(0, 8)}…]`;
  const faults = [];

  /* does Firebase Auth still have this uid? */
  let authUser = null;
  try {
    authUser = await auth.getUser(snap.id);
  } catch {
    faults.push(['no Firebase Auth account with this uid — the profile is an orphan', `delete users/${snap.id}, or recreate the account with this exact uid`]);
  }

  if (authUser?.disabled) faults.push(['the Auth account is DISABLED', 'Firebase Console → Authentication → ⋮ → Enable account']);

  if (authUser && email && authUser.email?.toLowerCase() !== email) {
    faults.push([`profile email (${email}) ≠ Auth email (${authUser.email})`, 'make them match; the app looks the profile up by uid but people type the Auth email']);
  }

  if (!p.role) faults.push(['no `role` field', `set role to one of ${ROLES.join(', ')}`]);
  else if (LEGACY_ROLES.includes(p.role)) {
    warn(`role is "${p.role}" — the old spelling of "pg". It signs in and works; convert it on Onboarding when convenient.`);
  } else if (!ALL_ROLES.includes(p.role)) {
    faults.push([`role is "${p.role}", which matches nothing`, `use exactly one of ${ROLES.join(', ')} — note superadmin has no underscore`]);
  }

  /*
   * The owner belongs to no school, and that is the design rather than a gap.
   *
   * `owner` is the platform account: it creates schools and hands each one its
   * first super administrator, and `AuthContext.hasTenant()` exempts it from
   * the `schoolId` requirement for exactly that reason. Reporting a missing
   * `schoolId` on it sent people off to attach the platform account to one
   * school — which is the opposite of what that account is for, and would give
   * it a tenant every school-scoped rule would then honour.
   *
   * A `superadmin` with no school is the real and common fault, and it is
   * usually a role that should have been `owner`. Both fixes are offered.
   */
  if (p.role === 'owner') {
    if (p.schoolId) {
      faults.push([
        `role is "owner" but it carries schoolId "${p.schoolId}"`,
        'remove the schoolId. The platform account belongs to no school — it creates them. A school\'s most senior account is "superadmin".',
      ]);
    }
  } else if (!p.schoolId) {
    faults.push([
      'no `schoolId`',
      `if this is a person at a school, set schoolId to "${schools.docs[0]?.id ?? '<a school id>'}". If this is YOUR platform account — the one that creates schools — set role to "owner" instead and leave schoolId off.`,
    ]);
  } else if (!schools.docs.some((d) => d.id === p.schoolId)) {
    faults.push([`schoolId "${p.schoolId}" does not exist`, `use one of: ${schools.docs.map((d) => d.id).join(', ')}`]);
  } else if (!settingsOk.has(p.schoolId)) {
    faults.push([`school "${p.schoolId}" has no settings/school`, `npm run setup -- --school ${p.schoolId}`]);
  }

  if (p.status === 'suspended') faults.push(['status is "suspended"', 'set status to "active"']);

  if (faults.length) {
    broken += 1;
    bad(`${label} — ${p.role ?? 'no role'}`);
    for (const [what, how] of faults) {
      console.log(`       · ${what}`);
      fix(how);
    }
  } else if (p.role === 'owner') {
    ok(`${label} — owner, the platform account (no school, by design) — can sign in`);
  } else {
    ok(`${label} — ${p.role}, school ${p.schoolId} — can sign in`);
  }
}

if (wanted && checked === 0) {
  bad(`No users/{uid} document carries the email ${wanted}.`);
  try {
    const inAuth = await auth.getUserByEmail(wanted);
    console.log('');
    warn(`Firebase Auth DOES have that account (uid ${inAuth.uid}) — the profile is what is missing.`);
    fix('This is fault 2: the app signs it straight back out. Create the document:');
    console.log(`\n     users/${inAuth.uid}`);
    console.log(
      `     ${JSON.stringify({ role: 'superadmin', schoolId: schools.docs[0].id, email: wanted, firstName: 'Your', lastName: 'Name', status: 'active' }, null, 2).replace(/\n/g, '\n     ')}\n`,
    );
  } catch {
    warn('Firebase Auth does not have that email either. That is fault 1 — the account was never created.');
    fix(`npm run setup -- --school ${schools.docs[0].id} --admin ${wanted}`);
  }
}

console.log(
  broken === 0 && checked > 0
    ? `\n  \x1b[32m${checked} account(s) checked, all can sign in.\x1b[0m\n`
    : `\n  \x1b[31m${broken} of ${checked} account(s) cannot sign in — see above.\x1b[0m\n`,
);
