/**
 * A note saved last term must open this term.
 *
 * This exists because of a real failure in production. A lesson note written
 * before the plan and the class note were split in two has no `plan` field.
 * Firestore returns the document as it was written, the screen trusts its own
 * type and calls `note.plan.trim()`, and the teacher gets "This screen did not
 * load" on a note they wrote themselves.
 *
 * Nothing about that is caught by the type checker, because the type is a
 * promise about what the database holds and the database never made it. So the
 * promise is kept at the read boundary instead, and this checks that it is.
 *
 * The rule these cases encode: every field a screen calls a string method on
 * must come back as a string, whatever the document was missing.
 */

import { readFileSync } from 'node:fs';

const RED = '[31m';
const GREEN = '[32m';
const DIM = '[2m';
const OFF = '[0m';

let failed = 0;

function check(name, ok, detail = '') {
  if (ok) {
    console.log(`  ${GREEN}ok${OFF}    ${name}`);
  } else {
    failed += 1;
    console.log(`  ${RED}FAIL${OFF}  ${name}`);
    if (detail) console.log(`        ${DIM}${detail}${OFF}`);
  }
}

/*
 * Read the source rather than import it.
 *
 * `db.ts` pulls in the whole Firebase SDK, which cannot be loaded outside a
 * browser, so the hydrator is lifted out of the file as text and run on its
 * own. That keeps this script dependency-free and runnable in CI.
 */
const source = readFileSync(new URL('../src/lib/db.ts', import.meta.url), 'utf8');

const match = source.match(/function hydrateLessonNote\(row: LessonNote\): LessonNote \{([\s\S]*?)\n\}/);
if (!match) {
  console.log(`  ${RED}FAIL${OFF}  hydrateLessonNote is missing from src/lib/db.ts`);
  process.exit(1);
}

// Strip the type annotation so the body is plain JavaScript.
const hydrate = new Function('row', match[1].replace(/: LessonNote/g, ''));

/* ------------------------------------------------------------------ cases */

console.log('\n  lesson notes read back from the database\n');

// The exact shape that broke: a pre-split note, body only.
const old = hydrate({
  id: 'ln-old',
  termId: 't1',
  section: 'Primary',
  subjectId: 's1',
  body: '## Behavioural Objectives\n\nSomething.',
  teacherId: 'u1',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

check('a note with no plan gets an empty plan', old.plan === '', `plan was ${JSON.stringify(old.plan)}`);
check('its body survives untouched', old.body.startsWith('## Behavioural'));
check('a missing level defaults to standard', old.level === 'standard');
check('a missing source defaults to written', old.source === 'written');
check('a missing status defaults to draft', old.status === 'draft');
check('a missing duration gets a real one', typeof old.duration === 'string' && old.duration.length > 0);
check('a missing periods gets a real one', typeof old.periods === 'string' && old.periods.length > 0);

// The empty document, which is what a half-written save leaves behind.
const bare = hydrate({ id: 'ln-bare' });
const STRINGS = ['plan', 'body', 'topic', 'subjectName', 'teacherName', 'termName', 'duration', 'periods'];
for (const field of STRINGS) {
  check(
    `${field} is a string even on an empty document`,
    typeof bare[field] === 'string',
    `got ${typeof bare[field]}`,
  );
}

// The thing the screen actually does. This is the line that threw.
let threw = null;
try {
  void (bare.plan.trim() && !bare.body.trim());
  void bare.topic.trim();
} catch (error) {
  threw = error;
}
check('the screen can call .trim() on every one of them', threw === null, threw?.message ?? '');

// A complete note must come back exactly as it went in.
const full = {
  id: 'ln-new',
  termId: 't1',
  termName: 'First Term',
  section: 'Junior Secondary',
  subjectId: 's2',
  subjectName: 'Basic Science',
  topic: 'Bonding',
  duration: '45 minutes',
  periods: '3 periods',
  level: 'professional',
  plan: 'the plan',
  body: 'the note',
  status: 'approved',
  source: 'ai-drafted',
  teacherId: 'u1',
  teacherName: 'Mr Eze',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};
const kept = hydrate(full);
check(
  'a complete note is returned unchanged',
  Object.keys(full).every((key) => kept[key] === full[key]),
  Object.keys(full).filter((key) => kept[key] !== full[key]).join(', '),
);

/* ----------------------------------------------------------------- report */

if (failed) {
  console.log(`\n  ${RED}${failed} check${failed === 1 ? '' : 's'} failed${OFF}\n`);
  process.exit(1);
}
console.log(`\n  ${GREEN}all checks passed${OFF}\n`);
