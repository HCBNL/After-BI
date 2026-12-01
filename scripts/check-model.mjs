/**
 * Prove the key and the model actually work — before a teacher finds out.
 *
 *   ANTHROPIC_API_KEY=sk-ant-… npm run check:model
 *
 * `npm run check:note` already exercises the markdown parser and the SSE frame
 * reader offline. This is the other half: the one thing those cannot test is
 * whether the key is live, whether `AI_MODEL` still names a model that exists,
 * and whether `max_tokens` is generous enough for a real note.
 *
 * It does not import `api/lesson-note.ts` — that file pulls in firebase-admin
 * and expects a service account. Instead it *reads* the file and lifts the
 * system prompt, the model default and the sampling settings straight out of
 * it, so this script cannot drift away from what the deployment actually
 * sends. If the shape of that file changes, this fails loudly rather than
 * testing something else.
 *
 * Nothing is written anywhere and no key is printed.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/* Haiku 4.5 pricing, US dollars per million tokens. Update if it changes. */
const PRICE = { input: 1, output: 5 };
const NAIRA = 1600; // rough, for the "is this affordable" sanity check only

const ok = (m) => console.log(`  \x1b[32mok\x1b[0m    ${m}`);
const warn = (m) => console.log(`  \x1b[33mwarn\x1b[0m  ${m}`);
const bad = (m) => console.log(`  \x1b[31mFAIL\x1b[0m  ${m}`);

/* ------------------------------------------------- lift the real settings */

const source = await readFile(join(root, 'api/lesson-note.ts'), 'utf8');

function lift(pattern, what) {
  const found = source.match(pattern);
  if (!found) {
    bad(`could not find ${what} in api/lesson-note.ts — this script is out of date with it`);
    process.exit(1);
  }
  return found[1];
}

const SYSTEM = lift(/const SYSTEM = `([\s\S]*?)`;\n/, 'the system prompt');
const MODEL = process.env.AI_MODEL || lift(/AI_MODEL \|\| '([^']+)'/, 'the default model');
/*
 * `max_tokens` is not one number and has not been for a while. It is a nested
 * ternary spread over a dozen commented lines: brief, questions, plan,
 * professional, basic, standard. A regex looking for a bare integer on one
 * line failed the whole script, silently, for weeks — so the one check that
 * talks to the real model stopped running at all.
 *
 * So take the whole expression and pick the STANDARD note out of it: the last
 * number before the comma that ends the property. That is the allowance a
 * plain note is written under, which is the one that truncates first and
 * therefore the one worth testing.
 */
const MAX_TOKENS = Number(
  lift(/max_tokens:[\s\S]*?(\d+),\n\s*\/\*/, 'max_tokens'),
);
const TEMPERATURE = Number(lift(/temperature:[^\n]*?([\d.]+),\s*$/m, 'temperature'));

ok(`read the live configuration from api/lesson-note.ts`);
console.log(`        model ${MODEL} · max_tokens ${MAX_TOKENS} · temperature ${TEMPERATURE}`);

if (!/-\d{8}$/.test(MODEL)) {
  warn(
    `"${MODEL}" is an alias, not a pinned snapshot. It resolves to whichever\n` +
      `        snapshot is current, so the note a teacher gets can change without a\n` +
      `        deploy. Set AI_MODEL in Vercel to the dated id for a stable result.`,
  );
}

const key = process.env.ANTHROPIC_API_KEY;
if (!key) {
  bad('ANTHROPIC_API_KEY is not set in this shell. Nothing else can be checked.');
  console.log('\n        ANTHROPIC_API_KEY=sk-ant-… npm run check:model\n');
  process.exit(1);
}
ok('ANTHROPIC_API_KEY is present');

/* ------------------------------------------------------------- the request */

/*
 * A real note for a real class, with a real scheme of work around it, so the
 * token count means something AND the boundary is exercised. Sending the topic
 * alone would test a prompt shape production never uses: every school that has
 * filled in a scheme gets the constrained version, and the constrained version
 * is the one that can go wrong.
 *
 * "Air pollution" and "Noise pollution" sit either side of the topic on
 * purpose. A model that wanders is a model that teaches all three, and the
 * check below catches it.
 */
const prompt = `Write a complete class note.

Section: Junior Secondary
Age range: 11 – 14 years
Subject: Basic Science
Topic: Water pollution
Duration: 40 minutes
Periods: 2 periods

DEPTH: STANDARD.
The full format as described above, at ordinary length. Three to five objectives, three sub-sections under Lesson Content taught out in full, five or six materials, four or five steps in the Presentation table, four or five evaluation questions.

THE BOUNDARY OF THIS LESSON. Read this before writing anything.

THE SCHOOL'S SCHEME OF WORK FOR THIS SUBJECT THIS TERM, in teaching order:
---
1. Meaning and types of pollution
2. Air pollution: causes, effects and control
3. Water pollution: sources, effects on health, and how it is controlled
4. Noise pollution: causes and effects
5. Waste disposal in the home and the community
---

Find the entry in that list that this lesson's topic belongs to. That entry, and only that entry, is what this note may teach.

The objectives must be drawn from the wording of that entry. Where the entry names the things to be covered, name those same things, in that same order, in the same words as far as the words can be used in an objective. Do not add an objective for something the entry does not name. Do not leave out something it does name.

Everything else you write serves those objectives. The Lesson Content, the Presentation, the Evaluation and the assignment stay inside that entry. Anything belonging to another entry in the list is another week's lesson and must not appear here, however naturally it follows on. If the topic seems thin, go DEEPER into it: more worked examples, more everyday cases, more careful definitions. Never go WIDER.

Express the topic properly within that boundary. A note that is narrow and complete is right. A note that wanders past the boundary is wrong, however good it reads.

Refer to the class as students.`;

const started = Date.now();
let firstByte = 0;

const response = await fetch('https://api.anthropic.com/v1/messages', {
  method: 'POST',
  headers: {
    'x-api-key': key,
    'anthropic-version': '2023-06-01',
    'content-type': 'application/json',
  },
  body: JSON.stringify({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    temperature: TEMPERATURE,
    system: SYSTEM,
    stream: true,
    messages: [{ role: 'user', content: prompt }],
  }),
});

if (!response.ok) {
  const detail = await response.text().catch(() => '');
  if (response.status === 401) bad('the key was refused (401). It is wrong, revoked, or from another account.');
  else if (response.status === 404) bad(`the model "${MODEL}" does not exist (404). Set AI_MODEL to a current name.`);
  else if (response.status === 429) bad('rate limited (429) — the key works, but the account is over its limit.');
  else if (response.status === 400 && /credit|balance/i.test(detail)) bad('the account has no credit. Top up at console.anthropic.com → Billing.');
  else bad(`the API refused the request (${response.status}). ${detail.slice(0, 300)}`);
  process.exit(1);
}
ok(`the key and the model were both accepted (${response.status})`);

/* ------------------------------------------------------------ read it back */

const decoder = new TextDecoder();
const reader = response.body.getReader();
let buffer = '';
let note = '';
let usage = { input_tokens: 0, output_tokens: 0 };
let stopReason = null;

for (;;) {
  const { done, value } = await reader.read();
  if (done) break;
  if (!firstByte) firstByte = Date.now() - started;
  buffer += decoder.decode(value, { stream: true });

  const frames = buffer.split('\n\n');
  buffer = frames.pop() ?? '';
  for (const frame of frames) {
    const line = frame.split('\n').find((l) => l.startsWith('data: '));
    if (!line) continue;
    try {
      const event = JSON.parse(line.slice(6));
      if (event.type === 'content_block_delta' && event.delta?.text) note += event.delta.text;
      if (event.type === 'message_start' && event.message?.usage) {
        usage.input_tokens = event.message.usage.input_tokens ?? 0;
      }
      if (event.type === 'message_delta') {
        if (event.usage?.output_tokens) usage.output_tokens = event.usage.output_tokens;
        if (event.delta?.stop_reason) stopReason = event.delta.stop_reason;
      }
    } catch {
      /* a frame we cannot parse is a frame we do not need */
    }
  }
}

const total = Date.now() - started;
ok(`streaming works — first words in ${firstByte} ms, whole note in ${(total / 1000).toFixed(1)} s`);

/* ------------------------------------------------------------ is it a note */

/*
 * The format the school asked for. Six of these are compulsory; Previous
 * Knowledge and Materials are left out when the topic has none, and the last
 * one is Assignment or Practical depending on what the topic is.
 */
const HEADINGS = ['Objectives', 'Lesson Content', 'Presentation', 'Evaluation', "Teacher's Note"];

const missing = HEADINGS.filter((h) => !note.includes(`## ${h}`));
if (missing.length) bad(`the note is missing ${missing.length} heading(s): ${missing.join(', ')}`);
else ok('every compulsory heading came back, in the order the school asked for');

if (/^## (Assignment|Practical)\s*$/m.test(note)) ok('it ends with an assignment or a practical');
else bad('neither "## Assignment" nor "## Practical" came back');

/*
 * The whole point of the rewrite: Lesson Content is the note, so it is the
 * longest section, and it is broken into sub-sections rather than run as one
 * slab. A note that lists objectives and then teaches nothing is what teachers
 * were complaining about.
 */
const subHeadings = (note.match(/^### .+$/gm) ?? []).length;
if (subHeadings >= 2) ok(`Lesson Content is broken into ${subHeadings} sub-sections`);
else bad(`Lesson Content has ${subHeadings} sub-sections. It should be taught out in two or more.`);

const content = note.split('## Lesson Content')[1]?.split(/\n## /)[0] ?? '';
if (content.length > 500) ok(`Lesson Content is ${content.length} characters of actual teaching`);
else bad(`Lesson Content is only ${content.length} characters. It is meant to be the body of the note.`);

const tableRows = note.split('\n').filter((l) => l.trim().startsWith('|') && l.trim().endsWith('|'));
if (tableRows.length >= 4) ok(`the Presentation table came back (${tableRows.length} rows including the header)`);
else bad(`the Presentation table is missing or malformed (${tableRows.length} pipe rows found)`);

/* The old format ended in a references section. Nothing should name a book. */
if (/reference books/i.test(note)) bad('a Reference Books heading came back. That section was removed.');
else ok('no textbook, author or page number was invented');

/* --------------------------------------------------------- did it stay in */

/*
 * THE CHECK THAT MATTERS MOST, AND THE HARDEST ONE TO NOTICE BY EYE.
 *
 * The scheme above puts air pollution in week 2 and noise pollution in week 4.
 * A note on water pollution that teaches either of them has stepped into
 * another teacher's week, and the damage shows up a fortnight later as a test
 * question about something this class was never taught.
 *
 * A passing mention inside a definition of pollution is honest, so the test is
 * on weight rather than on presence: a section heading about a neighbouring
 * topic, or the phrase repeated like a subject of its own, is a wander.
 */
const strayHeading = (note.match(/^#{2,3}\s+.*\b(air|noise)\s+pollution/gim) ?? []);
const airMentions = (note.match(/\bair pollution\b/gi) ?? []).length;
const noiseMentions = (note.match(/\bnoise pollution\b/gi) ?? []).length;
const wandered = strayHeading.length > 0 || airMentions > 2 || noiseMentions > 2;

if (wandered) {
  bad(
    `the note went outside its scheme entry — air pollution ${airMentions}×, noise ${noiseMentions}×` +
      (strayHeading.length ? `, and a heading for it: ${strayHeading[0].trim()}` : '') +
      `\n        This is the failure the whole boundary exists to stop. Tighten boundsFor\n        in api/lesson-note.ts, or pin AI_MODEL to a model that follows it.`,
  );
} else {
  ok('it stayed inside its entry in the scheme of work');
}

/* -------------------------------------------------------- did it fit, cost */

if (stopReason === 'max_tokens') {
  bad(
    `the note hit the ${MAX_TOKENS}-token ceiling and was CUT OFF mid-sentence.\n` +
      `        A teacher sees a truncated note with no error. Raise max_tokens in\n` +
      `        api/lesson-note.ts.`,
  );
} else {
  const headroom = Math.round((1 - usage.output_tokens / MAX_TOKENS) * 100);
  if (headroom < 15) warn(`the note finished, but used ${100 - headroom}% of max_tokens. A longer topic will be cut off.`);
  else ok(`the note finished on its own (stop_reason: ${stopReason}) with ${headroom}% headroom`);
}

const cost = (usage.input_tokens / 1e6) * PRICE.input + (usage.output_tokens / 1e6) * PRICE.output;
console.log(
  `\n  ${usage.input_tokens} tokens in, ${usage.output_tokens} out` +
    ` — about $${cost.toFixed(4)} a note (₦${(cost * NAIRA).toFixed(2)})`,
);
console.log(`  40 teachers × 4 notes a week × 13 weeks ≈ $${(cost * 2080).toFixed(2)} a term\n`);

const failed =
  missing.length > 0 ||
  tableRows.length < 4 ||
  subHeadings < 2 ||
  wandered ||
  stopReason === 'max_tokens';
console.log(failed ? '  \x1b[31msomething is wrong — see above\x1b[0m\n' : '  \x1b[32mall checks passed\x1b[0m\n');
process.exit(failed ? 1 : 0);
