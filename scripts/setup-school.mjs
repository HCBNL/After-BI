#!/usr/bin/env node
/**
 * Writes the school's skeleton into an empty Firestore project.
 *
 * Structure only — the class list, the subject list and
 * the settings document. No students, no staff, no marks, no scratch cards.
 * Everything it writes comes from `school-setup.json`, which is yours to edit;
 * this file contains no school data of its own.
 *
 * It exists because there is no screen in the app for creating a class or a
 * term yet, and hand-typing forty class documents into the Firebase console is
 * not a reasonable ask. Everything else you create from inside the app.
 *
 *   npm run setup -- --dry-run    print what it would write
 *   npm run setup                 write it
 *   npm run setup -- --admin you@school.ng
 *                                 also create your super administrator
 *
 * Needs `service-account.json` in the project root:
 *   Firebase console → Project settings → Service accounts → Generate new key
 *
 * Safe to re-run. Every write is a merge on a fixed document id, so correcting
 * a date here and running it again corrects the record rather than adding a
 * second one. Nothing is ever deleted.
 */

import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const flag = (name) => {
  const inline = argv.find((a) => a.startsWith(`--${name}=`));
  if (inline) return inline.slice(name.length + 3);
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : undefined;
};

/* ------------------------------------------------------------------ input */

const configPath = resolve(root, 'school-setup.json');
if (!existsSync(configPath)) {
  console.error('\n  school-setup.json is missing from the project root.\n');
  process.exit(1);
}

const config = JSON.parse(readFileSync(configPath, 'utf8'));

const keyPath = resolve(root, 'service-account.json');
if (!dryRun && !existsSync(keyPath)) {
  console.error('\n  Missing service-account.json in the project root.');
  console.error('  Firebase console → Project settings → Service accounts → Generate new private key');
  console.error('  Save the downloaded file as service-account.json. It is gitignored.\n');
  process.exit(1);
}

let db = null;
let auth = null;
let projectId = '(dry run)';

if (!dryRun) {
  const serviceAccount = JSON.parse(readFileSync(keyPath, 'utf8'));
  projectId = serviceAccount.project_id;
  initializeApp({ credential: cert(serviceAccount) });
  db = getFirestore();
  auth = getAuth();
}

/* ---------------------------------------------------------------- writing */

/*
 * Every path this script writes lives under one school.
 *
 * GetSchool serves many schools from one Firebase project, and the data is
 * shaped as `schools/{schoolId}/…` rather than root collections with a
 * `schoolId` field — see `src/lib/tenant.ts` for why. `put` prefixes that for
 * you, so nothing in `build()` has to remember.
 */
const ARMS = ['A', 'B', 'C', 'D'];

/*
 * Declared before they are used, which is the whole fix.
 *
 * `SCHOOL_ID` used to be initialised above these two, and `const` bindings are
 * in the temporal dead zone until their declaration runs — so `npm run setup`
 * with no `--school` died on `ReferenceError: Cannot access 'slugOf' before
 * initialization` before it printed a single line. Passing `--school`
 * short-circuited the `??` and hid it, which is why the failure looked
 * intermittent: the command the script itself prints at the end is the one
 * that works, and the one in the README is the one that crashes.
 */
const slug = (text) => text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const slugOf = (text) => (text ? slug(text) : null);

const SCHOOL_ID = flag('school') ?? slugOf(config.settings?.name ?? '') ?? 'school';

const ops = [];
const put = (path, data) => ops.push({ path: `schools/${SCHOOL_ID}/${path}`, data });
/** For the tenant record itself, which sits outside the subtree. */
const putRoot = (path, data) => ops.push({ path, data });

/* ------------------------------------------------------------------- main */

function build() {
  const { classes, subjects, settings } = config;

  /*
   * NO SESSION AND NO TERMS.
   *
   * They used to be read from `school-setup.json`, which meant the dates typed
   * into that file were compiled into every school it ever created, and the
   * first term was flagged current regardless of today's date. The school's
   * own office sets its calendar in the app, in Settings → Term. See the note
   * at the top of `src/lib/seedSchool.ts`.
   */

  /* classes ---------------------------------------------------------- */
  classes.forEach((entry, order) => {
    const armCount = Math.min(entry.arms ?? 1, ARMS.length);
    for (let i = 0; i < armCount; i++) {
      const arm = ARMS[i];
      const id = `cls-${slug(entry.level)}-${arm.toLowerCase()}`;
      put(`classes/${id}`, {
        id,
        level: entry.level,
        arm,
        name: `${entry.level}${arm}`,
        section: entry.section,
        // Ordering across the whole school, so a class list reads Nursery
        // first and SSS 3 last without anyone sorting strings.
        levelOrder: order + 1,
        capacity: entry.capacity ?? 30,
        studentCount: 0,
      });
    }
  });

  /* subjects --------------------------------------------------------- */
  for (const subject of subjects) {
    const id = `sub-${subject.code.toLowerCase()}`;
    put(`subjects/${id}`, {
      id,
      name: subject.name,
      code: subject.code,
      category: subject.category,
      sections: subject.sections,
      ...(subject.streams ? { streams: subject.streams } : {}),
    });
  }

  /* settings and counters -------------------------------------------- */
  put('settings/school', { ...settings, logoURL: settings.logoURL ?? '' });

  /*
   * The public card — the one document in a school's subtree that an
   * unauthenticated visitor may read, and what lets `/apply?school=…` say
   * which school's form it is. Kept in step by `saveSettings()` afterwards.
   */
  put('settings/public', {
    name: settings.name,
    shortName: settings.shortName ?? settings.name,
    ...(settings.motto ? { motto: settings.motto } : {}),
    logoURL: settings.logoURL ?? '',
  });

  put('stats/school', { students: 0, teachers: 0, updatedAt: new Date().toISOString() });

  /* the tenant record ------------------------------------------------- */
  /*
   * Deliberately thin: what the platform needs to know about this school
   * before anybody signs in. Everything else about it — crest, colours, term
   * dates — is in `settings/school` above, inside its own subtree.
   */
  putRoot(`schools/${SCHOOL_ID}`, {
    id: SCHOOL_ID,
    name: settings.name,
    slug: SCHOOL_ID,
    status: 'trial',
    createdAt: new Date().toISOString(),
    aiCredits: 200,
    aiCreditsPerPeriod: 200,
  });
}

async function flush() {
  for (let i = 0; i < ops.length; i += 400) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + 400)) batch.set(db.doc(op.path), op.data, { merge: true });
    await batch.commit();
  }
}

/* --------------------------------------------------------------- the admin */

function newPassword() {
  // Readable over the phone: no l/1/O/0.
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  return [...randomBytes(14)].map((b) => alphabet[b % alphabet.length]).join('');
}

async function createAdmin(email) {
  const password = flag('password') ?? newPassword();
  const [handle] = email.split('@');

  let uid;
  let created = false;
  try {
    uid = (await auth.getUserByEmail(email)).uid;
    await auth.updateUser(uid, { password });
  } catch {
    uid = (await auth.createUser({ email, password, emailVerified: true })).uid;
    created = true;
  }

  // A custom claim lets a rule check seniority without reading the profile.
  await auth.setCustomUserClaims(uid, { role: 'superadmin' });

  /*
   * `schoolId` is what turns an authenticated uid into a person at a school.
   * `AuthContext` refuses to sign in a profile without it, and every rule in
   * `firestore.rules` is gated on it, so an account created without one is an
   * account that cannot do anything.
   */
  await db.doc(`users/${uid}`).set(
    {
      id: uid,
      schoolId: SCHOOL_ID,
      role: 'superadmin',
      firstName: handle.split(/[._-]/)[0].replace(/^./, (c) => c.toUpperCase()),
      lastName: 'Administrator',
      email,
      status: 'active',
      createdAt: new Date().toISOString(),
    },
    { merge: true },
  );

  console.log(`\n  Super administrator ${created ? 'created' : 'password reset'}:\n`);
  console.log(`      ${email}`);
  console.log(`      ${password}\n`);
  console.log('  Sign in and change that password. Nothing inside the app can create a');
  console.log('  second super administrator, so do not lose it.\n');
}

/* ------------------------------------------------------------------- run */

build();

const tally = ops.reduce((acc, op) => {
  const collection = op.path.split('/')[0];
  acc[collection] = (acc[collection] ?? 0) + 1;
  return acc;
}, {});

console.log(`\n  ${config.settings.name} → ${projectId}\n`);
for (const [collection, count] of Object.entries(tally).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(count).padStart(5)}  ${collection}`);
}
console.log(`  ${'─'.repeat(5)}`);
console.log(`  ${String(ops.length).padStart(5)}  documents\n`);

if (dryRun) {
  console.log('  Dry run — nothing was written.\n');
  process.exit(0);
}

await flush();
console.log('  Written.\n');

const admin = flag('admin');
if (admin) {
  await createAdmin(admin);
} else {
  console.log('  Next, give yourself an account:\n');
  console.log('      npm run setup -- --school my-school --admin you@yourschool.ng\n');
  console.log('  Or create it by hand: Firebase → Authentication → Add user, then a');
  console.log('  users/{uid} document with { role: "superadmin", firstName, lastName,');
  console.log('  email, status: "active" }. The role field is what the rules read —');
  console.log('  an account without one cannot get past the login screen.\n');
}

process.exit(0);
