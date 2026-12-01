#!/usr/bin/env node
/**
 * The curriculum data, checked for the mistakes that are invisible on screen.
 *
 *   npm run check:curricula
 *
 * WHAT GOES WRONG IN A FILE LIKE THIS
 *
 * Not "is Ghana's curriculum correct", which no script can answer. Seven
 * things that are silent, each of which turns into a broken school:
 *
 *   1. A country pointing at a curriculum id that does not exist — the
 *      school is created on Nigeria's ladder and nobody is told.
 *   2. Two subjects sharing a code. The document id is `sub-<code>`, so the
 *      second one overwrites the first and a subject vanishes.
 *   3. Two year groups whose names slugify to the same class id, for the
 *      same reason.
 *   4. A subject taught in no section, which is seeded into nothing.
 *   5. A section with no year groups in it, so a school that ticks it gets
 *      an empty section it cannot put a child in.
 *   6. A stream name the app does not know, which silently filters to zero
 *      subjects on the senior-secondary picker.
 *   7. A missing country. All 54 African Union members, or the picker is
 *      telling somebody the product is not for them.
 */

import { COUNTRIES } from '../src/lib/curricula/countries.ts';
import { CURRICULA, DEFAULT_CURRICULUM_ID } from '../src/lib/curricula/presets.ts';

let failures = 0;
const check = (name, ok, detail) => {
  if (ok) console.log(`  \x1b[32mok\x1b[0m    ${name}`);
  else {
    failures += 1;
    console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `\n          ${detail}` : ''}`);
  }
};

const SECTIONS = ['Toddler', 'Nursery', 'Grade', 'Junior', 'Secondary'];
const STREAMS = ['Science', 'Arts', 'Commercial'];
const CATEGORIES = ['Core', 'Elective', 'Vocational', 'Non-Academic'];

/* The same slug the seeder uses. Keep in step with `slugify` in seedSchool. */
const slugify = (text) =>
  text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const ids = new Set(CURRICULA.map((c) => c.id));

console.log('\n  countries\n');
check(`all 54 African Union members are listed`, COUNTRIES.length === 54, `${COUNTRIES.length} listed`);

const dupCountry = COUNTRIES.map((c) => c.code).filter((c, i, a) => a.indexOf(c) !== i);
check('no country code appears twice', dupCountry.length === 0, dupCountry.join(', '));

const orphans = COUNTRIES.filter((c) => c.curricula.some((id) => !ids.has(id)));
check(
  'every country points at a curriculum that exists',
  orphans.length === 0,
  orphans.map((c) => `${c.name} → ${c.curricula.join(', ')}`).join('; '),
);

check(
  'every country has at least one curriculum and a French name',
  COUNTRIES.every((c) => c.curricula.length > 0 && c.frenchName.trim().length > 0),
);

check('the default curriculum exists', ids.has(DEFAULT_CURRICULUM_ID), DEFAULT_CURRICULUM_ID);

const unused = CURRICULA.filter((c) => !COUNTRIES.some((country) => country.curricula.includes(c.id)));
check('no curriculum is unreachable from any country', unused.length === 0, unused.map((c) => c.id).join(', '));

console.log('\n  curricula\n');

for (const c of CURRICULA) {
  const label = `${c.id.padEnd(13)}`;

  const codes = c.subjects.map((s) => s.code);
  const dupCode = codes.filter((x, i, a) => a.indexOf(x) !== i);
  check(`${label} no subject code is used twice`, dupCode.length === 0, dupCode.join(', '));

  const slugs = c.classes.map((x) => slugify(x.level));
  const dupSlug = slugs.filter((x, i, a) => a.indexOf(x) !== i);
  check(`${label} no two year groups share a class id`, dupSlug.length === 0, dupSlug.join(', '));

  const empty = c.subjects.filter((s) => s.sections.length === 0);
  check(`${label} every subject is taught somewhere`, empty.length === 0, empty.map((s) => s.name).join(', '));

  const badSection = c.subjects.flatMap((s) => s.sections.filter((x) => !SECTIONS.includes(x)));
  const badClass = c.classes.filter((x) => !SECTIONS.includes(x.section));
  check(
    `${label} every section name is one of the five`,
    badSection.length === 0 && badClass.length === 0,
    [...badSection, ...badClass.map((x) => x.section)].join(', '),
  );

  const badStream = c.subjects.flatMap((s) => (s.streams ?? []).filter((x) => !STREAMS.includes(x)));
  check(`${label} every stream is one the app knows`, badStream.length === 0, [...new Set(badStream)].join(', '));

  const badCategory = c.subjects.filter((s) => !CATEGORIES.includes(s.category));
  check(`${label} every category is valid`, badCategory.length === 0, badCategory.map((s) => s.name).join(', '));

  /*
   * A section with classes must have subjects, and the reverse. Either on
   * its own produces a school that cannot be used: year groups with nothing
   * to teach, or subjects with nowhere to teach them.
   */
  const classSections = new Set(c.classes.map((x) => x.section));
  const subjectSections = new Set(c.subjects.flatMap((s) => s.sections));
  const noSubjects = [...classSections].filter((s) => !subjectSections.has(s));
  const noClasses = [...subjectSections].filter((s) => !classSections.has(s));
  check(`${label} every section with year groups has subjects`, noSubjects.length === 0, noSubjects.join(', '));
  check(`${label} every section with subjects has year groups`, noClasses.length === 0, noClasses.join(', '));

  /* Secondary needs at least one subject per stream, or the picker is empty. */
  if (classSections.has('Secondary')) {
    const senior = c.subjects.filter((s) => s.sections.includes('Secondary'));
    const missing = STREAMS.filter(
      (stream) => !senior.some((s) => !s.streams || s.streams.includes(stream)),
    );
    check(`${label} every senior stream has subjects`, missing.length === 0, missing.join(', '));
  }

  check(`${label} is named and has a basis`, Boolean(c.name) && ['national', 'regional'].includes(c.basis));
}

console.log('\n  coverage\n');
const national = CURRICULA.filter((c) => c.basis === 'national');
const covered = COUNTRIES.filter((c) => national.some((n) => c.curricula.includes(n.id)));
console.log(`  ${national.length} national curricula, covering ${covered.length} of ${COUNTRIES.length} countries`);
console.log(`  ${COUNTRIES.length - covered.length} on a regional template, labelled as such in the interface`);

console.log(failures === 0 ? '\n  \x1b[32mall checks passed\x1b[0m\n' : `\n  \x1b[31m${failures} failed\x1b[0m\n`);
process.exit(failures === 0 ? 0 : 1);
