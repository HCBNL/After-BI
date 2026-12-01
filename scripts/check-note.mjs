#!/usr/bin/env node
/**
 * The two fiddly bits of lesson-note drafting, checked without a network.
 *
 * Neither of these can be caught by the type checker and neither shows up in a
 * screenshot: a table that parses one column short still renders, it just
 * renders wrong, and a stream chopped in the wrong place drops a word every few
 * hundred. Both are the sort of fault that reaches a printed note on a head
 * teacher's desk before anybody notices.
 *
 *   npm run check:note
 *
 * Node strips the types itself, so there is nothing to build and no test
 * framework to install — which is the point, because a check that needs a
 * toolchain is a check that stops being run.
 */

import { parseNote, inlineRuns, objectivesOf, sectionOf } from '../src/lib/noteMarkdown.ts';
import { readFrames } from '../api/lesson-note.ts';

let failures = 0;

function check(name, condition, detail) {
  if (condition) {
    console.log(`  ok    ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL  ${name}${detail ? `\n          ${detail}` : ''}`);
  }
}

/* ------------------------------------------------------- the markdown */

const NOTE = `## Objectives

At the end of the lesson, students should be able to:

1. define photosynthesis
2. state the **two** raw materials plants need
3. list three conditions necessary for it

## Previous Knowledge

The students have been taught the parts of a flowering plant.

## Materials

- Green leaves from the school compound
- A transparent nylon bag
- Chalkboard and chalk

## Lesson Content

### Meaning of Photosynthesis

Photosynthesis is the process by which green plants make their own food.

### Raw Materials

**The two raw materials**

Water and carbon dioxide.

## Presentation

| Step | Teacher's Activity | Pupils' Activity |
|---|---|---|
| Step I | Revises the last lesson on plant parts. | Answer questions on the parts of a plant. |
| Step II | Holds up a green leaf and asks where a plant gets its food. | Suggest answers from what they see at home. |
| Step III | Writes the word equation on the board. | Copy the equation into their notes. |

## Evaluation

1. What is photosynthesis?
2. Name the gas plants take in.

## Assignment

1. Draw a leaf and label three parts.

## Teacher's Note

Stress that the leaf is where the food is made. Many pupils believe the roots make it.`;

const blocks = parseNote(NOTE);
const tables = blocks.filter((b) => b.kind === 'table');
const headings = blocks.filter((b) => b.kind === 'heading');
const sections = headings.filter((b) => b.level === 2);
const subHeadings = headings.filter((b) => b.level === 3);
const lists = blocks.filter((b) => b.kind === 'list');

/*
 * The order the school asked for, and the reason this check exists: the format
 * is the deliverable. A model that quietly renames "Teacher's Note" to
 * "Summary" produces a note that still reads well and is still wrong.
 */
const WANTED = [
  'Objectives',
  'Previous Knowledge',
  'Materials',
  'Lesson Content',
  'Presentation',
  'Evaluation',
  'Assignment',
  "Teacher's Note",
];

check(
  'the eight sections parse, in order',
  JSON.stringify(sections.map((b) => b.text)) === JSON.stringify(WANTED),
  JSON.stringify(sections.map((b) => b.text)),
);
check('sub-headings are level three', subHeadings.length === 3, `got ${subHeadings.length}`);
check(
  'a lone bold line becomes a sub-heading',
  subHeadings.some((b) => b.text === 'The two raw materials'),
  JSON.stringify(subHeadings.map((b) => b.text)),
);
check('one table found', tables.length === 1, `got ${tables.length}`);
check('table has three columns', tables[0]?.head.length === 3, `got ${tables[0]?.head.length}`);
check('table has three rows', tables[0]?.rows.length === 3, `got ${tables[0]?.rows.length}`);
check(
  'every row has three cells',
  tables[0]?.rows.every((row) => row.length === 3),
  JSON.stringify(tables[0]?.rows.map((r) => r.length)),
);
check('numbered and bulleted lists both parsed', lists.length === 4, `got ${lists.length}`);
check('a numbered list is marked ordered', lists[0]?.ordered === true);
check('a bulleted list is not', lists[1]?.ordered === false);
check(
  'the divider row is not treated as content',
  !JSON.stringify(blocks).includes('---'),
  'a row of dashes leaked into the output',
);
check(
  'bold survives inside a list item',
  inlineRuns(lists[0].items[1]).some((run) => run.bold && run.text === 'two'),
);

/* ------------------------------------------------- the plan out of the note */

/*
 * The plan is lifted, not generated. If this breaks, a head teacher gets an
 * empty objectives page beside a full note and no way to tell why.
 */
const plan = objectivesOf(NOTE);
check('the objectives section is lifted whole', plan.startsWith('## Objectives'), plan.slice(0, 40));
check('it carries all three objectives', (plan.match(/^\d\./gm) ?? []).length === 3, plan);
check('it stops at the next section', !plan.includes('Previous Knowledge'), plan.slice(-60));

const content = sectionOf(NOTE, /^lesson content$/i);
check(
  'a section keeps its own sub-headings',
  content.includes('### Meaning of Photosynthesis') && content.includes('### Raw Materials'),
);
check('and still stops at the next section', !content.includes('## Presentation'));
check('a missing section lifts as nothing', sectionOf(NOTE, /^set induction$/i) === '');

// A note typed by hand, with no Objectives heading at all: the paste path.
check('a note with no objectives lifts as nothing', objectivesOf('Just some teaching I typed.') === '');

// The failure mode that matters most: a teacher typing freely.
const freeform = parseNote('Just a sentence I typed.\nAnd another one.\n\nA new paragraph.');
check('plain typing becomes paragraphs, not nothing', freeform.length === 2, `got ${freeform.length}`);
check(
  'no typed words are dropped',
  freeform.map((b) => b.text).join(' ').includes('Just a sentence I typed. And another one.'),
);

// A bolded sentence is a sentence, not a heading.
const bolded = parseNote('**The teacher must collect the leaves before the lesson.**');
check('a bolded sentence stays a paragraph', bolded[0]?.kind === 'paragraph', JSON.stringify(bolded[0]));

// A pipe in a sentence must not start a table.
const pipe = parseNote('The teacher writes A | B on the board.');
check('a stray pipe does not become a table', pipe[0]?.kind === 'paragraph');

/* ---------------------------------------------------------- the stream */

function sse(type, payload) {
  return `event: ${type}\ndata: ${JSON.stringify({ type, ...payload })}\n\n`;
}

const wire =
  sse('message_start', { message: { usage: { input_tokens: 1200 } } }) +
  sse('content_block_delta', { delta: { text: '## Behavioural ' } }) +
  sse('content_block_delta', { delta: { text: 'Objectives\n\nAt the end' } }) +
  sse('content_block_delta', { delta: { text: ' of the lesson…' } }) +
  sse('message_delta', { usage: { output_tokens: 940 } });

/** Feed the wire through in chunks of `size`, as a slow connection would. */
function drain(size) {
  let buffer = '';
  let text = '';
  const counts = [];
  for (let i = 0; i < wire.length; i += size) {
    buffer += wire.slice(i, i + size);
    const { texts, usage, rest } = readFrames(buffer);
    buffer = rest;
    text += texts.join('');
    counts.push(...usage);
  }
  return { text, counts, leftover: buffer };
}

const whole = drain(wire.length);
check('the whole reply reassembles', whole.text === '## Behavioural Objectives\n\nAt the end of the lesson…');
check('token counts are seen', whole.counts.length === 2, JSON.stringify(whole.counts));

// The real test: chunk boundaries in the worst possible places.
for (const size of [1, 3, 7, 13, 64, 200]) {
  const run = drain(size);
  check(`identical when the stream is chopped every ${size} bytes`, run.text === whole.text, run.text.slice(0, 60));
}

check('nothing is left stranded in the buffer', drain(5).leftover.trim() === '');

/* ------------------------------------------------------------------ done */

console.log(failures ? `\n  ${failures} failed\n` : '\n  all checks passed\n');
process.exit(failures ? 1 : 0);
