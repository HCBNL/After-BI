/**
 * The gate that stops an unfinished report card reaching a parent.
 *
 *   npm run check:readiness
 *
 * Every case here is one that produced a wrong card before the gate existed:
 * a blank psychomotor table, a whitespace remark, a half-rated child, a
 * compiled card with no marks on it. The published-card case is the one that
 * is easy to get backwards — a term already out must not reopen as
 * "not ready" and block the next publish.
 */
import { resultReadiness, readinessTodo } from '../src/lib/readiness.ts';
import { AFFECTIVE_TRAITS, PSYCHOMOTOR_SKILLS } from '../src/lib/grading.ts';

let fails = 0;
const ok = (label: string, pass: boolean, extra = '') => {
  if (!pass) fails++;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${label}${extra ? ' — ' + extra : ''}`);
};

const full = <T extends readonly string[]>(traits: T) =>
  Object.fromEntries(traits.map((t) => [t, 4])) as Record<string, number>;

const card = (name: string, o: Partial<any> = {}): any => ({
  id: `r-${name}`, studentName: name, status: 'draft',
  subjects: [{ subjectName: 'Maths', total: 70 }],
  teacherRemark: 'A steady term.',
  psychomotor: full(PSYCHOMOTOR_SKILLS),
  affective: full(AFFECTIVE_TRAITS),
  ...o,
});

ok('a complete class is ready', resultReadiness([card('Ada'), card('Bola')]).ready);
ok('an empty class is not ready', !resultReadiness([]).ready);
ok('  …and says why', resultReadiness([]).summary.includes('compiled'), resultReadiness([]).summary);

const noRemark = resultReadiness([card('Ada', { teacherRemark: '' }), card('Bola')]);
ok('a missing remark blocks', !noRemark.ready);
ok('  …names the child', noRemark.gaps[0].names.includes('Ada'), noRemark.gaps[0].label);

const blank = resultReadiness([card('Ada', { teacherRemark: '   ' })]);
ok('whitespace is not a remark', !blank.ready);

const half = resultReadiness([card('Ada', { psychomotor: { Handwriting: 4 } })]);
ok('a half-filled psychomotor table blocks', !half.ready, half.gaps.map((g) => g.kind).join(','));

const zero = resultReadiness([card('Ada', { psychomotor: { ...full(PSYCHOMOTOR_SKILLS), Handwriting: 0 } })]);
ok('a zero rating counts as unrated', !zero.ready);

const noMarks = resultReadiness([card('Ada', { subjects: [] })]);
ok('a card with no marks blocks', !noMarks.ready);
ok('  …and is reported first', noMarks.gaps[0].kind === 'unmarked', noMarks.gaps[0].kind);

const many = resultReadiness(Array.from({ length: 11 }, (_, i) => card(`Pupil ${i}`, { teacherRemark: '' })));
ok('many children are counted, not all listed', many.gaps[0].count === 11 && many.gaps[0].names.length === 6,
   `${many.gaps[0].count} counted, ${many.gaps[0].names.length} named`);
ok('  …and the label pluralises', many.gaps[0].label.startsWith('11 children'), many.gaps[0].label);

const one = resultReadiness([card('Ada', { teacherRemark: '' })]);
ok('one child reads as singular', one.gaps[0].label.startsWith('One child'), one.gaps[0].label);

/* Published cards are history: a term already out must not reopen as "not ready". */
const published = resultReadiness([
  card('Ada', { status: 'published', teacherRemark: '' }),
  card('Bola'),
]);
ok('published cards are excluded from the check', published.ready, published.summary);

const allPublished = resultReadiness([card('Ada', { status: 'published' })]);
ok('a fully published class still reports on itself', allPublished.ready, allPublished.summary);

ok('the teacher todo names the work', readinessTodo(noRemark) === 'The remarks are not finished.',
   String(readinessTodo(noRemark)));
ok('  …and both halves when both are missing',
   readinessTodo(resultReadiness([card('A', { teacherRemark: '', psychomotor: {} })])) ===
     'The remarks and the ratings are not finished.');
ok('a ready class has no todo', readinessTodo(resultReadiness([card('Ada')])) === null);

console.log(fails === 0 ? '\nall checks passed' : `\n${fails} failed`);
process.exit(fails ? 1 : 0);
