/**
 * The question validator, exercised against the ways a model gets it wrong.
 *
 * This mirrors the filter in `api/lesson-note.ts`. It matters more than it
 * looks: a question with three options, or an answer index of 7, renders
 * perfectly well on screen and then marks every pupil wrong on a paper that
 * has already been photocopied. The teacher reads the questions; they should
 * not have to check the shape.
 *
 *   npm run check:questions
 */

// Mirror of the server-side validation in api/lesson-note.ts.
const clean = (parsed) => {
  const objectives = (Array.isArray(parsed.objectives) ? parsed.objectives : [])
    .filter((q) => {
      const i = q ?? {};
      return typeof i.text === 'string' && i.text.trim().length > 0
        && Array.isArray(i.options) && i.options.length === 4
        && i.options.every((o) => typeof o === 'string' && o.trim().length > 0)
        && typeof i.answer === 'number' && Number.isInteger(i.answer) && i.answer >= 0 && i.answer <= 3;
    }).slice(0, 30);
  const theory = (Array.isArray(parsed.theory) ? parsed.theory : [])
    .filter((q) => {
      const i = q ?? {};
      return typeof i.text === 'string' && i.text.trim().length > 0
        && typeof i.answer === 'string' && typeof i.marks === 'number';
    })
    .map((q) => ({ ...q, marks: Math.min(Math.max(Math.round(q.marks), 1), 20) }))
    .slice(0, 10);
  return { objectives, theory };
};

const good = { text: 'What is 12 + 9?', options: ['19', '21', '22', '20'], answer: 1 };
const cases = [
  ['a good objective survives', { objectives: [good] }, 1, 0],
  ['three options is dropped', { objectives: [{ ...good, options: ['a','b','c'] }] }, 0, 0],
  ['five options is dropped', { objectives: [{ ...good, options: ['a','b','c','d','e'] }] }, 0, 0],
  ['answer index 7 is dropped', { objectives: [{ ...good, answer: 7 }] }, 0, 0],
  ['answer -1 is dropped', { objectives: [{ ...good, answer: -1 }] }, 0, 0],
  ['answer "1" as a string is dropped', { objectives: [{ ...good, answer: '1' }] }, 0, 0],
  ['answer 1.5 is dropped', { objectives: [{ ...good, answer: 1.5 }] }, 0, 0],
  ['blank option is dropped', { objectives: [{ ...good, options: ['19','', '22','20'] }] }, 0, 0],
  ['empty stem is dropped', { objectives: [{ ...good, text: '  ' }] }, 0, 0],
  ['good and bad: the good one survives', { objectives: [good, { ...good, answer: 9 }] }, 1, 0],
  ['a good theory survives', { theory: [{ text: 'Explain.', answer: 'Because.', marks: 5 }] }, 0, 1],
  ['marks 0 is clamped to 1', { theory: [{ text: 'q', answer: 'a', marks: 0 }] }, 0, 1],
  ['marks 99 is clamped to 20', { theory: [{ text: 'q', answer: 'a', marks: 99 }] }, 0, 1],
  ['missing arrays are fine', {}, 0, 0],
  ['31 objectives are capped at 30', { objectives: Array(31).fill(good) }, 30, 0],
];
let bad = 0;
for (const [name, input, wantO, wantT] of cases) {
  const out = clean(input);
  const ok = out.objectives.length === wantO && out.theory.length === wantT;
  if (!ok) bad += 1;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}`);
}
const clamp = clean({ theory: [{ text: 'q', answer: 'a', marks: 0 }, { text: 'q', answer: 'a', marks: 99 }] });
console.log(`  ${clamp.theory[0].marks === 1 && clamp.theory[1].marks === 20 ? 'ok  ' : 'FAIL'}  marks clamp to 1..20`);
process.exit(bad ? 1 : 0);
