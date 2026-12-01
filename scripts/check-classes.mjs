#!/usr/bin/env node
/**
 * The class alias, checked without a browser or a Firestore.
 *
 *   npm run check:classes
 *
 * A school may call Grade 5 "Diamond". That is a display name and nothing
 * else, and the whole feature rests on one rule that no type checker can
 * enforce: the canonical level never moves. A teacher's allocation is stored
 * as level strings, a scheme of work is keyed by one, promotion walks
 * `levelOrder`, and the grading scale is chosen from `section`. If an alias
 * ever leaks into any of those, a nine year old gets marked on the WAEC scale
 * and a term's schemes of work stop matching their subjects, silently.
 *
 * So this checks the labelling helpers, and then greps the source for the two
 * ways the rule gets broken by accident.
 *
 * Node strips the types itself, so there is nothing to build and no test
 * framework to install.
 */

import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  classLabel,
  classFullLabel,
  classLabelFor,
  aliasProblem,
} from '../src/lib/classLabel.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let failures = 0;

function check(name, condition, detail) {
  if (condition) {
    console.log(`  \x1b[32mok\x1b[0m    ${name}`);
  } else {
    failures += 1;
    console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `\n          ${detail}` : ''}`);
  }
}

/* ------------------------------------------------------------- the labels */

const grade5 = { level: 'Grade 5', name: 'Grade 5', alias: 'Diamond', section: 'Grade' };
const grade6 = { level: 'Grade 6', name: 'Grade 6', section: 'Grade' };
const spaced = { level: 'JSS 1', name: 'JSS 1', alias: '   ' };
const same = { level: 'SS 2', name: 'SS 2', alias: 'SS 2' };

check('an alias is what the school sees', classLabel(grade5) === 'Diamond', classLabel(grade5));
check('no alias means the year group', classLabel(grade6) === 'Grade 6', classLabel(grade6));
check('a blank alias is not an alias', classLabel(spaced) === 'JSS 1', classLabel(spaced));
check('an alias equal to the level is not shown twice', classFullLabel(same) === 'SS 2', classFullLabel(same));
check('nothing at all does not throw', classLabel(null) === '' && classLabel(undefined) === '');

check(
  'a document that leaves the building carries both',
  classFullLabel(grade5) === 'Diamond (Grade 5)',
  classFullLabel(grade5),
);
check('and only one when there is only one', classFullLabel(grade6) === 'Grade 6');

/* --------------------------------------------------- the frozen copies */

const roll = [grade5, grade6];

check(
  'a stored className is translated at the moment it is shown',
  classLabelFor('Grade 5', roll) === 'Diamond',
  classLabelFor('Grade 5', roll),
);
check(
  'matching ignores case, because two places wrote the string',
  classLabelFor('grade 5', roll) === 'Diamond',
);
check(
  'a class that has since been retired still reads sensibly',
  classLabelFor('SS 3', roll) === 'SS 3',
);
check('an empty className is empty, not "undefined"', classLabelFor('', roll) === '');
check('no class list at all falls back to the stored string', classLabelFor('Grade 5', undefined) === 'Grade 5');
check(
  'the full form works off a stored string too',
  classLabelFor('Grade 5', roll, { full: true }) === 'Diamond (Grade 5)',
);

/* ------------------------------------------------------------ the rules */

check('an ordinary nickname is allowed', aliasProblem('Ruby', grade6, roll) === '');
check('clearing it is allowed', aliasProblem('', grade6, roll) === '');
check('an essay is refused', aliasProblem('D'.repeat(25), grade6, roll) !== '');
check(
  'a nickname that is another year group is refused',
  aliasProblem('Grade 5', grade6, roll) !== '',
  'two classes answering to one name is how a register ends up in the wrong room',
);
check(
  "a nickname that is another class's nickname is refused",
  aliasProblem('diamond', grade6, roll) !== '',
);
check('a class may keep its own alias', aliasProblem('Diamond', grade5, roll) === '');

/* ------------------------------------------- the rule, checked in source */

async function sources(dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await sources(path, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(path);
  }
  return out;
}

const files = await sources(join(root, 'src'));
const read = await Promise.all(files.map(async (f) => [f, await readFile(f, 'utf8')]));

/*
 * FAULT ONE: writing the alias into a record.
 *
 * `student.className` and `result.className` are frozen copies of the
 * canonical level. Writing a nickname into either means a school that renames
 * a class next term has rewritten last term's report cards, and it means the
 * grading-scale test below can be broken by a word somebody typed into a text
 * box.
 */
const written = read.filter(([, text]) =>
  /className:\s*(classLabel|cls\.alias|.*\.alias)\b/.test(text),
);
check(
  'no screen writes an alias into a stored className',
  written.length === 0,
  written.map(([f]) => f.replace(root, '')).join(', '),
);

/*
 * FAULT TWO: deciding something behavioural from the text of a class name.
 *
 * The grading scale, the subject list, the report-card layout. `section` is
 * the field that says which part of the school this is. A regular expression
 * over a name is a decision a nickname can flip.
 *
 * The two report-card paths are the known exceptions and are allowed: they
 * read `result.className`, which is canonical by construction, and they have
 * no `section` to read. They are listed by name so a THIRD one cannot appear
 * without this failing.
 */
const ALLOWED = ['src/components/ReportCardView.tsx', 'src/lib/reportCard.ts'];
const behavioural = read
  .filter(([, text]) => /\/[^/\n]*(Nursery|Primary|Toddler)[^/\n]*\/\s*\.test\(/.test(text))
  .map(([f]) => f.replace(`${root}/`, ''))
  .filter((f) => !ALLOWED.includes(f));

check(
  'nothing new decides a grading scale by reading a class name',
  behavioural.length === 0,
  `${behavioural.join(', ')} — read \`section\` instead, the way db.ts does`,
);

/*
 * FAULT THREE, AS IT NOW STANDS: no report-card path picks a scale at all.
 *
 * This check used to REQUIRE the two report-card files to contain
 * `/Toddler|Nursery|Primary|Grade/`, because they matched only "Primary" for a
 * while and printed the WAEC key on every primary pupil's card.
 *
 * That fix has been superseded by a better one. Matching the class name was
 * always a guess — it was wrong for any school naming its classes "Basic 4" —
 * and the school now states its scale per section in Settings. So the
 * requirement is inverted: these files must NOT decide a scale from a name
 * either, and must go through `scaleForClass`, which reads the school's own
 * choice.
 *
 * Keeping the old assertion would demand the return of the guess it was written
 * to patch.
 */
for (const file of ALLOWED) {
  const text = read.find(([f]) => f.endsWith(file))?.[1] ?? '';
  check(
    `${file} reads the school's grading policy, not the class name`,
    /scaleForClass\(/.test(text),
    'use scaleForClass(settings, klass) so the school\'s own setting decides',
  );
  check(
    `${file} no longer guesses a scale from the class name`,
    !/\/[^/\n]*(Nursery|Primary|Toddler)[^/\n]*\/\s*\.test\(/.test(text),
    'the school states its scale in Settings; a name match overrides that silently',
  );
}

/* ------------------------------------------------------------------ done */

console.log(failures ? `\n  ${failures} failed\n` : '\n  \x1b[32mall checks passed\x1b[0m\n');
process.exit(failures ? 1 : 0);
