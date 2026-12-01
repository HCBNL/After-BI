/**
 * The one place GetSchool talks to a language model.
 *
 * This is a Vercel serverless function, not a Cloud Function, and that choice
 * is the whole reason this feature can ship at all: Firebase Functions need the
 * Blaze plan, and a school setting up for the first time is on Spark. Vercel is
 * already building and serving this repository, so the endpoint costs nothing
 * extra and needs no second deployment pipeline.
 *
 * It exists because of one hard rule that has governed this codebase from the
 * start: **Vite inlines every `VITE_` variable into the browser bundle**, so an
 * API key can never live on the client. `ANTHROPIC_API_KEY` is a plain Vercel
 * environment variable, read here, and it never leaves this file.
 *
 * What it does, in order:
 *
 *   1. Verifies the caller's Firebase ID token. No token, no generation.
 *   2. Reads `users/{uid}` and insists on a teacher or an administrator. The
 *      role is read server-side from Firestore, never taken from the request —
 *      a client that could name its own role could name any of them.
 *   3. Checks the school has not switched the feature off.
 *   4. Counts the call against a per-teacher daily cap and a per-school monthly
 *      cap, in a transaction, *before* spending anything. This is the part that
 *      turns an unbounded bill into a known one.
 *   5. Streams the note back as it is written, so a teacher on a slow
 *      connection sees words within a second instead of a spinner for twenty.
 *
 * What it deliberately does not do:
 *
 *   • Touch a single student record. A lesson note needs no child's name, no
 *     mark and no attendance figure, so none is ever put in a prompt.
 *   • Decide what to teach. The teacher types the topic; the model is asked to
 *     teach that topic to that section, never to choose it.
 *   • Cite a textbook. Models are confident and wrong about page numbers, and
 *     a wrong reference on a signed note is worse than none, so no book, no
 *     author and no page number is ever written.
 *
 * Environment variables (none of them prefixed `VITE_`):
 *
 *   ANTHROPIC_API_KEY           required
 *   FIREBASE_SERVICE_ACCOUNT    required — the whole service-account JSON
 *   AI_MODEL                    optional, defaults below
 *   AI_DAILY_LIMIT              optional, per teacher per day (default 20)
 *   AI_MONTHLY_LIMIT            optional, per school per month (default 1500)
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';

/*
 * THE SYLLABUS IS THE BOUNDARY, AND THAT IS THE POINT OF THE WHOLE FILE.
 *
 * A generated note that teaches beyond the scheme of work is worse than no
 * note at all, because two weeks later a test is set from it and a class is
 * asked about something nobody taught them. So when the school has filed a
 * scheme, the objectives are taken from the entry that matches the topic and
 * the note may not step outside it. `boundsFor` is where that rule lives, and
 * every note, plan and improvement passes through it.
 */

/*
 * Sixty seconds, which is the Hobby plan's ceiling and about three times what a
 * note actually takes. The reply streams, so the first words leave well inside
 * a second whatever this is set to — this only governs how long the connection
 * may stay open before Vercel cuts it.
 */
export const maxDuration = 60;

/*
 * Haiku by default. A lesson note is a formatting and pedagogy task inside a
 * template that is already written down, not a reasoning problem, and the
 * cheapest model does it for well under a naira a note. `AI_MODEL` is here so
 * a better model can be swapped in from the Vercel dashboard without a deploy
 * — and so a model name going out of service is a one-field fix, not an
 * emergency.
 */
const MODEL = process.env.AI_MODEL || 'claude-haiku-4-5';
const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 20);
/*
 * Field staff (role `agent`) draft lesson notes live in front of schools.
 * They belong to no school, so they spend no school's credits: their drafts
 * are counted per person per day at `agentUsage/{uid}_{date}` and capped here.
 */
const AGENT_DAILY_LIMIT = Number(process.env.AI_AGENT_DAILY_LIMIT || 15);
/** The pseudo school id a field-staff request is metered under. */
const DEMO = '_demo';
const MONTHLY_LIMIT = Number(process.env.AI_MONTHLY_LIMIT || 1500);

/* --------------------------------------------------------------- firebase */

let app: App | null = null;

/**
 * Read the service account, in whichever of the two forms it was pasted.
 *
 * **Raw JSON** is what the Firebase console downloads, and it is the form
 * everybody tries first. It works, but it is 2 KB of text containing quotes,
 * braces and a private key full of `\n` escapes, and pasting it into a web
 * form is a genuinely error-prone operation: a stray leading space, a smart
 * quote from a word processor, a newline the textarea helpfully turned into a
 * real line break. Every one of those produces a different unhelpful error.
 *
 * **Base64** is the escape hatch, and the one to recommend. One long line, no
 * quotes, no newlines, nothing a form can mangle:
 *
 *     base64 -w0 service-account.json          # Linux
 *     base64 -i service-account.json           # macOS
 *
 * The two are told apart by looking: JSON starts with `{`, base64 does not.
 */
function readServiceAccount(raw: string): { project_id: string; client_email: string; private_key: string } {
  const trimmed = raw.trim();

  /*
   * Say what was actually pasted, without printing it.
   *
   * "Not valid JSON" is true and useless — it does not distinguish the four
   * things that really happen, and somebody who has pasted the same wrong
   * thing twice needs to be told which wrong thing it is. Length and shape are
   * enough to tell them apart and neither reveals a key.
   */
  if (/^(var|const|let)\s|require\s*\(|admin\.initializeApp/.test(trimmed)) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT contains the Admin SDK *code snippet*, not the key. That grey code box on the Service accounts page is example code. Ignore it and press "Generate new private key", which DOWNLOADS a .json file, and paste the contents of that file.',
    );
  }

  if (/^-{5}BEGIN/.test(trimmed)) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT holds only the private key block. It needs the whole downloaded .json file, which contains the private key plus the project id and the client email.',
    );
  }

  if (/"apiKey"|"authDomain"|"messagingSenderId"/.test(trimmed)) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT holds the web app config (apiKey, authDomain…), which is a different thing and is already in the VITE_ variables. It needs the service-account file from Project settings → Service accounts → Generate new private key.',
    );
  }

  const json = trimmed.startsWith('{') ? trimmed : Buffer.from(trimmed, 'base64').toString('utf8');

  let parsed: { project_id?: string; client_email?: string; private_key?: string };
  try {
    parsed = JSON.parse(json) as typeof parsed;
  } catch {
    const shape = trimmed.startsWith('{')
      ? `it starts with { but will not parse. ${trimmed.length} characters, ending "${trimmed.slice(-1)}". A real key file is about 2,300 characters and ends with }. If yours is shorter, the paste was cut short; if it ends with something else, something was appended.`
      : `it does not start with { and is not valid base64 either. ${trimmed.length} characters, starting "${trimmed.slice(0, 1)}".`;

    throw new Error(
      `FIREBASE_SERVICE_ACCOUNT could not be read: ${shape} Run "npm run key" in the project to print a safe one-line value to paste.`,
    );
  }

  // Naming the missing field beats "invalid credential" by a mile — it says
  // whether the wrong file was pasted or only part of the right one.
  for (const field of ['project_id', 'client_email', 'private_key'] as const) {
    if (!parsed[field]) {
      throw new Error(
        `FIREBASE_SERVICE_ACCOUNT is missing "${field}". That is not a service-account key. Download a fresh one from Firebase → Project settings → Service accounts.`,
      );
    }
  }

  return parsed as { project_id: string; client_email: string; private_key: string };
}

function firebase(): { db: Firestore } {
  if (!app) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set on this deployment.');

    const parsed = readServiceAccount(raw);

    app =
      getApps()[0] ??
      initializeApp({
        credential: cert({
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          // Vercel's UI turns a pasted newline into a literal \n. Both forms
          // have to work, because the difference is invisible in the dashboard
          // and produces an "invalid PEM" error that tells nobody anything.
          privateKey: parsed.private_key.replace(/\\n/g, '\n'),
        }),
      });
  }
  return { db: getFirestore(app) };
}

/* ----------------------------------------------------------------- shapes */

interface NoteRequest {
  /**
   * What to write.
   *
   * `note` and `plan` stream markdown. `questions` returns JSON — a test paper
   * is a structured thing that has to be marked, laid out and shown one item at
   * a time, and asking a parser to recover that from prose is how a wrong
   * answer key ships.
   *
   * All three share this one endpoint on purpose. A second function would mean
   * a second copy of the token check, the role check and the quota, and a
   * second set of environment variables for somebody to forget.
   */
  kind?: 'plan' | 'note' | 'questions' | 'brief';
  /**
   * How much to write. Not a quality dial — a depth dial. A Nursery 2 teacher
   * and a head of department preparing for an inspection want genuinely
   * different documents from the same topic.
   */
  level?: 'basic' | 'standard' | 'professional';
  /** The teacher's own words about what the lesson will cover. */
  brief?: string;
  /** The approved lesson plan. Required to write a class note from it. */
  plan?: string;
  /**
   * A class note the teacher already has, used to work the plan out backwards.
   *
   * A teacher who pastes or photographs a note from a textbook or a colleague
   * already has the teaching. What they do not have is the plan the office
   * asks for, and its objectives have to match the note they are holding. So
   * the plan is read out of the note instead of invented beside it.
   */
  note?: string;
  /**
   * Photographs of a handwritten or printed note.
   *
   * Base64, no data: prefix. Capped hard below, because a phone camera hands
   * back four megabytes a shot and the function has a request size limit long
   * before the model does.
   */
  images?: { media_type: string; data: string }[];
  /** How many of each, for `kind: 'questions'`. Capped server-side. */
  objectives?: number;
  theory?: number;
  /**
   * The school's scheme of work for this subject this term, in teaching order.
   *
   * It does two different jobs depending on what is being asked for, and both
   * of them are about staying inside the syllabus.
   *
   * For `kind: 'questions'` it is the SPREAD. `topic` is ignored, the paper is
   * spread across these entries and each is used at most once. The order
   * matters because "across the scheme" means spanning what has actually been
   * taught, and a shuffled list would weight the paper towards whatever
   * happened to sort first.
   *
   * For `kind: 'note'` and `kind: 'plan'` it is the BOUNDARY, and it is the
   * whole reason this feature is trustworthy. The entry that matches the topic
   * says how far the lesson goes; the entries around it say where to stop,
   * because whatever they cover belongs to another week. See `boundsFor`. A
   * note written inside the scheme cannot produce a test question about
   * something the class was never taught, which is the failure that made
   * teachers stop trusting generated papers.
   *
   * Capped in `boundsFor` and in `buildQuestionPrompt`, because this arrives
   * from a client and a scheme with four hundred entries is a prompt nobody
   * priced.
   */
  scheme?: string[];
  mode: 'generate' | 'improve';
  /**
   * The section — Toddler, Nursery, Primary, Junior, Senior
   * Secondary. Not a class, and not a year group: a lesson note is one piece
   * of teaching for a whole section, so that is all the model is told and all
   * it needs to pitch the language.
   */
  section: string;
  subjectName: string;
  topic: string;
  subTopic?: string;
  duration?: string;
  periods?: string;
  /** The teacher's own note, when they are asking for it to be brought up. */
  existing?: string;
}

/**
 * Answer with JSON, on Node's response object.
 *
 * This used to build and return a `Response`, which is the Fetch/Edge
 * contract — and it is why lesson-note drafting had never once worked in
 * production. Vercel runs this function on the **Node** runtime, because it
 * imports `firebase-admin` to verify the teacher's token, and firebase-admin
 * needs Node APIs that the Edge runtime does not have. On the Node runtime a
 * returned `Response` is simply dropped: nothing is ever written to the
 * socket, so every request — including a plain GET, which should answer
 * "Use POST." on the first line — hung until the gateway killed it. From the
 * teacher's side that is a spinner that never resolves, and from the outside
 * it looks exactly like a missing API key.
 */
function json(res: ServerResponse, body: unknown, status: number): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/* ---------------------------------------------------------------- prompts */

/**
 * Roughly how old a child in this part of the school is.
 *
 * Every Nigerian lesson note carries an average age, and a model left to guess
 * will write "10 years" on an SS2 note. It is a small field that a vetting head
 * teacher looks straight at.
 */
function ageFor(section: string): string {
  if (/toddler|creche|playgroup|pre/i.test(section)) return '1 – 3 years';
  if (/nursery/i.test(section)) return '3 – 5 years';
  // A range across the section, because the note is written for the section.
  if (/primary/i.test(section)) return '5 – 11 years';
  if (/junior/i.test(section)) return '11 – 14 years';
  if (/senior/i.test(section)) return '14 – 17 years';
  return '5 – 11 years';
}

/** Nursery and Primary have pupils; secondary has students. Getting this
 *  wrong is the first thing a Nigerian head teacher notices. */
function learners(section: string): string {
  return /toddler|nursery|primary|creche|playgroup|pre/i.test(section) ? 'pupils' : 'students';
}

const SYSTEM = `You are an experienced Nigerian teacher and head of department who has written and vetted lesson notes for twenty years, in nursery, primary and secondary schools. You write the class note a head teacher signs off each week and a class copies down.

FORMAT. Use exactly these markdown headings, at this level, in this order, and no others:

## Objectives
## Previous Knowledge
## Materials
## Lesson Content
## Presentation
## Evaluation
## Assignment
## Teacher's Note

Two of them are conditional and are LEFT OUT ENTIRELY when they do not apply. Do not write the heading with "None" or "Not applicable" underneath it:

Previous Knowledge is written only when this topic genuinely builds on something the class has already been taught. A first topic in a new subject has none, so omit the heading.
Materials is written only when the lesson uses something. A lesson taught with nothing but the board and the voice has no materials, so omit the heading.

One of them changes its name with the topic:

## Assignment is the ordinary case: written work done at home.
## Practical replaces it, with that exact heading, when the topic is one a class does rather than writes: an experiment, a measurement, a construction, a drawing, a piece of fieldwork, a recitation, a computation carried out with real objects. Use one or the other, never both.

RULES, SECTION BY SECTION

Objectives: open with "At the end of the lesson, [learners] should be able to:" then a numbered list of 3 to 5. Every one starts with a verb that can be marked: state, define, list, identify, mention, differentiate, describe, demonstrate, solve, draw, explain, calculate. Never "understand", "know", "appreciate" or "learn about". These objectives are the spine of the whole document: nothing below may teach something no objective names, and no objective may be left untaught.

Previous Knowledge: one or two sentences on what the class already knows that this lesson stands on. Name the earlier topic where you can.

Materials: a bulleted list of things a Nigerian classroom actually has. Chalkboard and chalk, cardboard, charts drawn by the teacher, bottle tops, sachet water, empty cartons, grains of maize or beans, garri, naira notes and coins, a Bic biro, a bucket, oranges, leaves and stones from the school compound, the textbook. Never a projector, smartboard, tablet, laboratory equipment or internet unless the topic makes it unavoidable.

Lesson Content: THIS IS THE LONGEST SECTION AND IT IS THE NOTE ITSELF. It is the teaching, written out in full, in the words the class will copy and the teacher will explain from. Break it into two to four sub-sections with "### " headings taken from the topic, in the order the objectives named them. A sub-heading is a phrase, not a sentence: "Meaning of Energy", "Forms of Energy", "Sources of Energy". Under each, write the actual content: the definition in full, the list of forms with an example beside each, the worked example with its figures, the rule and where it applies. Every definition is written out, never referred to. Every example is a real one. If the topic has a formula, the formula appears, with what each letter stands for and one worked substitution. Do not write instructions to the teacher here, and do not write "the teacher explains that": write what is to be learnt.

Presentation: a markdown table with exactly three columns headed Step, Teacher's Activity and Pupils' Activity (or Students' Activity for secondary). Four to five rows, headed Step I, Step II, Step III and so on, and the first of them is the introduction. Teacher's activity and the class's activity must correspond row by row. Keep each cell to one or two short sentences and never use a pipe character inside a cell.

Evaluation: a numbered list of 4 to 6 questions, every one of them answerable from the Lesson Content above and from nothing else. Ask, do not explain, and do not give the answers.

Assignment or Practical: two or three short numbered tasks doable that evening, with no internet, no printer and no help from an adult who studied the topic. A practical says what to gather, what to do and what to bring back or record.

Teacher's Note: three or four sentences of summary, addressed to the teacher. The single idea the class must leave with, the point they most often get wrong, and the one thing to stress if time runs short. This is the last word on the page and it is short.

STYLE

British and Nigerian English spelling throughout: practise, colour, metre, programme.
Write plainly. Short, direct sentences a twelve year old could read aloud. Never use an em dash or an en dash anywhere in the output; use a full stop, a comma or a colon instead.
Pitch the language at the section named, across its whole age range. A Primary note and an SS2 note on the same topic are not the same document; write the Primary one so a Primary 1 teacher and a Primary 6 teacher can both use it, adjusting the depth themselves.
Use Nigerian examples wherever an example is needed: naira, danfo and keke, Lagos and Kano, jollof rice, harmattan, the Niger and the Benue, NEPA, market day.
Be concrete. "Give an example" is useless to a teacher at 6am; write the example.
Never invent a statistic, a date, a population figure or an exam year. If a figure would be needed, phrase the lesson so the teacher supplies it.
Never name a textbook, an author, an edition or a page number. You do not know which books this school has and a wrong reference is worse than none.
Leave one blank line between every heading, paragraph, list and table. A list item is one line and is never wrapped onto the next.
Output the note only. No preamble, no sign-off, no explanation of what you have done.`;

/**
 * The one that runs from inside the wizard, before a note exists.
 *
 * A teacher is standing on the last step of a seven-step sheet with an empty
 * box that says "what will you cover?". The honest answer is usually "the
 * topic I typed two screens ago", and the box was where the flow got
 * abandoned. So this writes that answer for them, from the topic alone, in a
 * few sentences they can edit.
 *
 * Deliberately SHORT. It is not the note and it is not a lesson plan — it is
 * the paragraph a head teacher would recognise as the objectives, and it has
 * to arrive fast enough that pressing the button feels like typing.
 */
const BRIEF_SYSTEM = `You are an experienced Nigerian teacher planning one lesson.

Write what you intend to cover, in plain prose. Three or four sentences, no more.

Say what the class will be able to DO by the end, in the order you will teach it. Name one concrete thing you will use in the room: a real leaf, bottle tops, naira notes, chalk, a bucket of water. If a worked example is obvious, name it.

Do not write headings. Do not write a list. Do not write "Behavioural objectives". Do not mention the word lesson plan. This is the teacher speaking in their own words about their own class, and it will be shown to them in a box they can edit.

British and Nigerian English spelling: practise, colour, metre, programme. Never use an em dash or an en dash; use a full stop, a comma or a colon.

Never invent a statistic, a date or an exam year.`;

const QUESTION_SYSTEM = `You are an experienced Nigerian teacher setting a class test in the standard Nigerian format. You have set and marked papers for twenty years, in nursery, primary and secondary schools.

Return ONLY a JSON object. No preamble, no explanation, no markdown fences. The shape is exactly:

{"objectives":[{"text":"...","options":["...","...","...","..."],"answer":0}],"theory":[{"text":"...","answer":"...","marks":5}]}

RULES FOR OBJECTIVES

Exactly four options each, in the order they should be lettered A, B, C, D.
"answer" is the INDEX of the correct option: 0 for A, 1 for B, 2 for C, 3 for D.
Exactly one option is correct. The other three must be wrong but believable. Each one should be a mistake a child in that class would actually make, not an obviously silly answer.
Vary which position the correct answer sits in. Do not put it at A every time.
No "All of the above", no "None of the above", no negative stems ("Which is NOT...").
Keep the stem to one sentence. Keep each option short.

RULES FOR THEORY

A question the class can answer from this topic alone, in a few sentences or a worked calculation.
"answer" is what a full-mark script contains: the points a marker looks for, written plainly. This is for the teacher's marking scheme and the pupils never see it.
"marks" is a whole number, usually 3 to 5.

STYLE

British and Nigerian English spelling: practise, colour, metre, programme.
Write plainly. Short, direct sentences a twelve year old could read aloud. Never use an em dash or an en dash anywhere in the output; use a full stop, a comma or a colon instead.
Pitch the language at the section named, across its whole age range.
Use Nigerian contexts wherever an example is needed: naira, danfo and keke, Lagos and Kano, jollof rice, harmattan, market day, NEPA, the Niger and the Benue.
Never invent a statistic, a date, a population figure or an exam year.
Ask about the topic given. Do not drift onto neighbouring topics.`;

function buildQuestionPrompt(input: NoteRequest): string {
  const who = learners(input.section);
  const objectives = Math.min(Math.max(input.objectives ?? 10, 1), 30);
  const theory = Math.min(Math.max(input.theory ?? 3, 0), 10);

  /*
   * A scheme-wide paper, or a single-topic one.
   *
   * The cap is 40 topics: a Nigerian term is thirteen weeks and a scheme with
   * more than three topics a week is not a scheme, it is a paste. Trimming and
   * dropping blanks here rather than trusting the client, because this is the
   * boundary and the client is a browser.
   */
  const scheme = (input.scheme ?? [])
    .map((topic) => String(topic).trim())
    .filter(Boolean)
    .slice(0, 40);

  if (scheme.length) {
    const list = scheme.map((topic, i) => `${i + 1}. ${topic}`).join('\n');

    /*
     * SPREAD, AND DO NOT REPEAT.
     *
     * The instruction that earns its place here is "at most one question per
     * topic until every topic has one". Without it a model asked for twenty
     * questions across seven topics writes six on the first topic and one on
     * the last — it works down the list and runs out of instructions before it
     * runs out of questions. Stating the rule as a counting procedure rather
     * than as "be varied" is the difference between a paper that covers the
     * term and a paper about week one.
     *
     * The theory questions are told to span the term explicitly, because a
     * theory question is where a teacher actually looks for coverage.
     */
    return `Set an end of term test that covers the whole scheme of work.

Section: ${input.section}
Age range: ${ageFor(input.section)}
Subject: ${input.subjectName}

The scheme of work, in teaching order:
${list}

Write ${objectives} objective question${objectives === 1 ? '' : 's'} and ${theory} theory question${theory === 1 ? '' : 's'}.

SPREAD THEM ACROSS THE SCHEME.
Ask at most one objective question per topic until every topic has one. Only then may a topic have a second. Never ask two questions that test the same fact, even in different words.
Work through the topics in the order given, so the paper follows the term.
Each theory question should draw on a different part of the term. Where a topic connects to an earlier one, a theory question that asks about both is better than one that asks about neither.
Do not name the week or the topic number in any question. A pupil sitting the paper sees only the questions.

Refer to the class as ${who}. Return the JSON object and nothing else.`;
  }

  return `Set a class test.

Section: ${input.section}
Age range: ${ageFor(input.section)}
Subject: ${input.subjectName}
Topic: ${input.topic}${input.subTopic ? `\nSub-topic: ${input.subTopic}` : ''}

Write ${objectives} objective question${objectives === 1 ? '' : 's'} and ${theory} theory question${theory === 1 ? '' : 's'}.

Refer to the class as ${who}. Return the JSON object and nothing else.`;
}

/**
 * The depth dial, as words the model can act on.
 *
 * Left vague ("be more detailed") a model produces the same document with
 * longer sentences. Naming the sections that appear and the number of items in
 * each is what actually makes three distinguishable documents.
 */
function depthFor(level: NoteRequest['level']): string {
  if (level === 'basic') {
    return `DEPTH: BASIC.
Write the shortest note that is still complete and still signable. Three objectives. Two sub-sections under Lesson Content, a short paragraph or a short list in each. Four materials if the lesson needs any. Four steps in the Presentation table, one short sentence per cell. Four evaluation questions. Two tasks in the assignment. Aim for one and a half sides of A4. A Nursery or lower-primary teacher should be able to read the whole thing in two minutes.`;
  }

  if (level === 'professional') {
    return `DEPTH: PROFESSIONAL.
Write the fullest version, the one a school hands to an inspector. Five objectives. Four sub-sections under Lesson Content, each one taught out in full with its definitions, its worked example and its list of cases. Eight or more materials. Five steps in the Presentation table, two or three sentences per cell. Six evaluation questions across recall, understanding and application. Three tasks in the assignment or practical.

Also include these two extra headings, in this order, after Evaluation and before the assignment:

## Differentiation
Two short paragraphs: what to do for the [learners] who finish early, and what to do for the ones who are struggling. Concrete actions, not principles.

## Anticipated Difficulties
Two or three specific misconceptions [learners] hold about this exact topic, and the sentence the teacher uses to correct each one.`;
  }

  return `DEPTH: STANDARD.
The full format as described above, at ordinary length. Three to five objectives, three sub-sections under Lesson Content taught out in full, five or six materials, four or five steps in the Presentation table, four or five evaluation questions.`;
}

/**
 * WHAT THE MODEL MAY TEACH, AND WHERE THE LIMIT COMES FROM.
 *
 * There is one failure this whole feature is built to avoid: a note that
 * teaches beyond the syllabus, followed a fortnight later by a test set from
 * that note, asking a class about something the scheme of work never listed.
 * The teacher gets the blame and the marks are meaningless.
 *
 * So the objectives are never the model's own idea of the topic. They come, in
 * this order of authority:
 *
 *   1. the scheme of work, when the school has filed one for this subject,
 *   2. the teacher's own description of what they will cover,
 *   3. the topic alone, treated as its own narrow boundary.
 *
 * The scheme is sent as the whole term's list rather than one line because the
 * boundary works in both directions: the entry that matches the topic says how
 * far to go, and the entries on either side of it say where to stop, since
 * whatever they cover is somebody else's week.
 */
function boundsFor(input: NoteRequest): string {
  const scheme = (input.scheme ?? [])
    .map((topic) => String(topic ?? '').trim())
    .filter(Boolean)
    .slice(0, 40);

  const brief = (input.brief?.trim() || input.plan?.trim() || '').slice(0, 8000);

  if (!scheme.length && !brief) {
    return `THE BOUNDARY OF THIS LESSON.

No scheme of work and no description were given, so the topic is the boundary. Teach exactly what the topic names, at the depth a [learners] class of this section is taught it, and nothing adjacent. Do not reach forward into the next topic to make the note longer.`;
  }

  const parts: string[] = ['THE BOUNDARY OF THIS LESSON. Read this before writing anything.'];

  if (scheme.length) {
    const listed = scheme.map((topic, index) => `${index + 1}. ${topic}`).join('\n');
    parts.push(
      `THE SCHOOL'S SCHEME OF WORK FOR THIS SUBJECT THIS TERM, in teaching order:
---
${listed}
---

Find the entry in that list that this lesson's topic belongs to. That entry, and only that entry, is what this note may teach.

The objectives must be drawn from the wording of that entry. Where the entry names the things to be covered, name those same things, in that same order, in the same words as far as the words can be used in an objective. Do not add an objective for something the entry does not name. Do not leave out something it does name.

Everything else you write serves those objectives. The Lesson Content, the Presentation, the Evaluation and the assignment stay inside that entry. Anything belonging to another entry in the list is another week's lesson and must not appear here, however naturally it follows on. If the topic seems thin, go DEEPER into it: more worked examples, more everyday cases, more careful definitions. Never go WIDER.

If no entry in the list matches the topic, treat the topic itself as the boundary and teach only what it names.`,
    );
  }

  if (brief) {
    parts.push(
      scheme.length
        ? `THE TEACHER ALSO SAID WHAT THEY WILL COVER. It sits inside the scheme entry above and narrows it further; where the two disagree, the scheme of work wins:
---
${brief}
---`
        : `WHAT THE TEACHER SAID THEY WILL COVER. No scheme of work was filed, so this is the boundary. These are the objectives of this note. Build the whole note to serve them, in the order given, and do not substitute your own idea of the topic. Do not teach beyond what this describes:
---
${brief}
---`,
    );
  }

  parts.push(
    'Express the topic properly within that boundary. A note that is narrow and complete is right. A note that wanders past the boundary is wrong, however good it reads.',
  );

  return parts.join('\n\n');
}

/**
 * The lesson plan, which is now one thing only: the objectives, listed.
 *
 * It used to be a second full document with its own materials, its own
 * development table and its own evaluation, sitting beside the class note and
 * disagreeing with it in small ways that a head teacher then had to reconcile.
 * Nobody was served by that. The plan a school actually checks is the list of
 * what the teacher intends the class to be able to do, and it is checked
 * against the note, so the shorter and plainer it is, the better it does its
 * job.
 */
const PLAN_SYSTEM = `You are an experienced Nigerian teacher writing the lesson plan for one lesson.

A LESSON PLAN HERE IS A LIST OF OBJECTIVES AND NOTHING ELSE. It is the page a head teacher reads first and holds beside the class note to check that the two agree. It is not the note, it is not the teaching, and it is not a delivery script.

FORMAT. Exactly this, and nothing else:

## Objectives

At the end of the lesson, [learners] should be able to:

1. …
2. …
3. …

RULES

Three to five objectives. Never fewer than three and never more than five.
Every one starts with a verb that can be marked: state, define, list, identify, mention, differentiate, describe, demonstrate, solve, draw, explain, calculate. Never "understand", "know", "appreciate" or "learn about"; those cannot be marked.
Every one is a single line. One objective, one skill, one line. Do not wrap an objective onto a second line and do not put two skills in one.
They run in teaching order, from what is met first to what is built on it last.
Name the actual content, not the shape of it: "list five forms of energy and give one example of each", not "list the forms of energy discussed".
Write no heading other than "## Objectives". No materials, no methods, no table, no evaluation, no assignment, no summary, no closing line.

STYLE

British and Nigerian English spelling: practise, colour, metre, programme.
Short, direct lines. Never use an em dash or an en dash; use a comma or a colon.
Never invent a statistic, a date, a population figure or an exam year.
Output the plan only. No preamble, no sign-off.`;

function buildPlanPrompt(input: NoteRequest): string {
  const who = learners(input.section);

  const facts = [
    `Section: ${input.section}`,
    `Age range: ${ageFor(input.section)}`,
    `Subject: ${input.subjectName}`,
    `Topic: ${input.topic}`,
    input.subTopic ? `Sub-topic: ${input.subTopic}` : '',
    `Duration: ${input.duration || '40 minutes'}`,
    `Periods: ${input.periods || '2 periods'}`,
  ]
    .filter(Boolean)
    .join('\n');

  /*
   * The plan read out of a note the teacher already has.
   *
   * The office asks for both and checks that the objectives match. When the
   * note came first, inventing a fresh list of objectives beside it guarantees
   * they will not match, so the objectives are read off the note instead. This
   * is also the path a photographed note takes.
   */
  if (input.note?.trim()) {
    return `The teacher already has the class note below. Write the list of objectives that goes with it.

${facts}

Read the note and write the objectives it actually teaches, in the order it teaches them. Do not add an objective the note does not cover, and do not leave one out. Every objective must be checkable against a line of this note.

Refer to the class as ${who}.

THE CLASS NOTE
---
${input.note.slice(0, 12000)}
---`;
  }

  return `Write the lesson plan: the objectives, listed, and nothing else.

${facts}

${boundsFor(input)}

Refer to the class as ${who}.`;
}

function buildPrompt(input: NoteRequest): string {
  const who = learners(input.section);
  const age = ageFor(input.section);

  const facts = [
    `Section: ${input.section}`,
    `Age range: ${age}`,
    `Subject: ${input.subjectName}`,
    `Topic: ${input.topic}`,
    input.subTopic ? `Sub-topic: ${input.subTopic}` : '',
    `Duration: ${input.duration || '40 minutes'}`,
    `Periods: ${input.periods || '2 periods'}`,
  ]
    .filter(Boolean)
    .join('\n');

  if (input.mode === 'improve' && input.images?.length) {
    return `The photographs above are a lesson note a teacher already has. It may be handwritten, or a page from a textbook, or a printout.

Read every page. Type out what is there, then lay it out in the standard format above without throwing away their work.

${facts}

Keep everything the teacher got right: their examples, their wording, their choice of materials, their assignment. Their teaching goes under Lesson Content, in their words, tidied and put in order. Where a section is missing, write it from what the pages already teach. Where an objective is not measurable, rewrite that objective and leave the rest alone.

Do not teach anything the pages do not teach. This is their note being typed out and laid out, not a new one.

If a word is not readable, write the word you believe it is and carry on. Never write "illegible" and never leave a gap.

Refer to the class as ${who}.`;
  }

  if (input.mode === 'improve' && input.existing?.trim()) {
    return `Here is a lesson note a teacher has already written. Lay it out in the standard format above without throwing away their work.

${facts}

${boundsFor(input)}

Keep everything the teacher got right: their examples, their wording, their choice of materials, their assignment. Their teaching goes under Lesson Content, in their words, tidied and put in order under sub-headings. Where a section is missing, write it. Where a section is thin, deepen it within the boundary above. Where an objective is not measurable, rewrite that objective and leave the rest alone. Do not replace their content with your own preferences.

Refer to the class as ${who}.

THE TEACHER'S NOTE
---
${input.existing.slice(0, 12000)}
---`;
  }

  return `Write a complete class note.

${facts}

${depthFor(input.level)}

${boundsFor(input)}

Refer to the class as ${who}.`;
}

/* ------------------------------------------------------------------ quota */

/**
 * Spend one generation, or refuse.
 *
 * Both counters move in a single transaction and *before* the model is called,
 * so two tabs pressing Generate at the same moment cannot both slip through the
 * last slot. The cost of that is that a failed generation still counts — which
 * is the right way round: a bill that is slightly pessimistic is survivable,
 * one that is optimistic is not.
 */
async function spend(
  db: Firestore,
  schoolId: string,
  uid: string,
  teacherName: string,
): Promise<{ ok: true; remaining: number | null } | { ok: false; message: string }> {
  const today = new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);

  /* Field staff: one counter per person per day, no school touched. */
  if (schoolId === DEMO) {
    const ref = db.doc(`agentUsage/${uid}_${today}`);
    return db.runTransaction(async (tx) => {
      const used = ((await tx.get(ref)).data()?.calls as number) ?? 0;
      if (used >= AGENT_DAILY_LIMIT) {
        return {
          ok: false as const,
          message: `You have used today's ${AGENT_DAILY_LIMIT} demo drafts. Use the ready-made samples, or try again tomorrow.`,
        };
      }
      tx.set(
        ref,
        { uid, name: teacherName, date: today, month, calls: FieldValue.increment(1), updatedAt: new Date().toISOString() },
        { merge: true },
      );
      return { ok: true as const, remaining: AGENT_DAILY_LIMIT - used - 1 };
    });
  }

  const dayRef = db.doc(`schools/${schoolId}/aiUsage/${uid}_${today}`);
  const monthRef = db.doc(`schools/${schoolId}/aiUsage/school_${month}`);
  const schoolRef = db.doc(`schools/${schoolId}`);

  return db.runTransaction(async (tx) => {
    const [day, monthly, school] = await Promise.all([
      tx.get(dayRef),
      tx.get(monthRef),
      tx.get(schoolRef),
    ]);
    const dayCount = (day.data()?.calls as number) ?? 0;
    const monthCount = (monthly.data()?.calls as number) ?? 0;

    /*
     * The visible balance, and why it is decremented here rather than counted
     * up from `aiUsage` when the admin opens the meter.
     *
     * A number derived at read time is a number that can disagree with what was
     * actually authorised — and a school that has run out would keep generating
     * until somebody happened to look. Moving it inside the same transaction
     * that authorises the call is what makes the figure on the admin's screen
     * the real remaining allowance rather than an estimate of it.
     *
     * A school with no `aiCredits` field set is unmetered, not blocked: an
     * existing school should not stop working the day this shipped.
     */
    const credits = school.data()?.aiCredits as number | undefined;
    if (typeof credits === 'number' && credits <= 0) {
      return {
        ok: false as const,
        message:
          'This school has used its AI credits for the period. They refill with the subscription, or an administrator can top them up.',
      };
    }

    if (dayCount >= DAILY_LIMIT) {
      return {
        ok: false as const,
        message: `You have used all ${DAILY_LIMIT} lesson notes for today. The count starts again at 1am.`,
      };
    }
    if (monthCount >= MONTHLY_LIMIT) {
      return {
        ok: false as const,
        message: 'The school has used its lesson notes for this month. Ask the administrator to raise the limit.',
      };
    }

    tx.set(
      dayRef,
      // `month` is here so the administrator's meter can filter on one field
      // instead of reading a collection that grows by one document per teacher
      // per day forever. See `getAiUsage` in src/lib/db.ts.
      { uid, name: teacherName, date: today, month, calls: FieldValue.increment(1), updatedAt: new Date().toISOString() },
      { merge: true },
    );
    tx.set(
      monthRef,
      { month, calls: FieldValue.increment(1), updatedAt: new Date().toISOString() },
      { merge: true },
    );

    if (typeof credits === 'number') {
      tx.set(schoolRef, { aiCredits: FieldValue.increment(-1) }, { merge: true });
    }

    return { ok: true as const, remaining: typeof credits === 'number' ? credits - 1 : null };
  });
}

/** Record what it actually cost, after the fact. Never blocks the reply. */
async function meter(db: Firestore, schoolId: string, uid: string, usage: { input_tokens?: number; output_tokens?: number }) {
  const today = new Date().toISOString().slice(0, 10);
  const inputTokens = usage.input_tokens ?? 0;
  const outputTokens = usage.output_tokens ?? 0;

  await db
    .doc(schoolId === DEMO ? `agentUsage/${uid}_${today}` : `schools/${schoolId}/aiUsage/${uid}_${today}`)
    .set(
      {
        inputTokens: FieldValue.increment(inputTokens),
        outputTokens: FieldValue.increment(outputTokens),
      },
      { merge: true },
    )
    .catch(() => {});

  /*
   * THE SAME NUMBERS AGAIN, AT THE ROOT, FOR THE PERSON WHO PAYS THE BILL.
   *
   * The write above is the school's own meter and it lives inside the school's
   * subtree — which is exactly where the platform owner may not look. That is
   * not an oversight in `firestore.rules`; it is the rule the whole tenancy
   * model rests on, and it should not be relaxed so that one screen can add up
   * some integers.
   *
   * So the tokens are rolled up here as well, into one document per calendar
   * month at `aiSpend/{YYYY-MM}`, owner-readable and containing no child, no
   * mark and no name — a token count per school id and nothing else. One
   * document per month also means the owner's balance screen is a two or three
   * document read however many schools are on the platform and however long it
   * has been running, which is the property that keeps that screen off the
   * "it is always loading" list this quarter was spent clearing.
   *
   * Written with the Admin SDK, which bypasses rules — so the rule for this
   * collection is read-only for the owner and closed to everybody else,
   * including the browser of the administrator whose school generated it.
   *
   * `model` is stamped because the price per token is a property of the model,
   * and a platform that switched from Haiku to Sonnet half way through a month
   * must not have the whole month costed at one rate. The wallet screen prices
   * each month by the model named on it.
   */
  const month = today.slice(0, 7);
  await db
    .doc(`aiSpend/${month}`)
    .set(
      {
        month,
        model: MODEL,
        calls: FieldValue.increment(1),
        inputTokens: FieldValue.increment(inputTokens),
        outputTokens: FieldValue.increment(outputTokens),
        updatedAt: new Date().toISOString(),
        /* Per school, so the owner can see which tenant is spending it. A map
           on one document rather than a subcollection: at platform scale this
           is a few dozen keys, and it keeps the read at one document. */
        schools: {
          [schoolId]: {
            calls: FieldValue.increment(1),
            inputTokens: FieldValue.increment(inputTokens),
            outputTokens: FieldValue.increment(outputTokens),
          },
        },
      },
      { merge: true },
    )
    .catch(() => {});
}

/* ------------------------------------------------------------------- sse */

/**
 * Pull whole server-sent events off a buffer.
 *
 * Split out and exported because it is the one piece of this file with an
 * off-by-one waiting to happen: frames are separated by a blank line, a frame
 * can arrive split across two network chunks, and a half-frame left in the
 * buffer must be kept for the next read rather than parsed and lost. It is
 * exercised by `npm run check:note` against a stream deliberately chopped in
 * the wrong places.
 *
 * Returns the text deltas in order, any token counts seen, and whatever is
 * left over to carry into the next chunk.
 */
export function readFrames(buffer: string): {
  texts: string[];
  usage: { input_tokens?: number; output_tokens?: number }[];
  rest: string;
} {
  const frames = buffer.split('\n\n');
  const rest = frames.pop() ?? '';
  const texts: string[] = [];
  const usage: { input_tokens?: number; output_tokens?: number }[] = [];

  for (const frame of frames) {
    const line = frame.split('\n').find((candidate) => candidate.startsWith('data: '));
    if (!line) continue;
    try {
      const event = JSON.parse(line.slice(6)) as {
        type?: string;
        delta?: { text?: string };
        usage?: { input_tokens?: number; output_tokens?: number };
        message?: { usage?: { input_tokens?: number; output_tokens?: number } };
      };
      if (event.type === 'content_block_delta' && event.delta?.text) texts.push(event.delta.text);
      if (event.type === 'message_start' && event.message?.usage) usage.push(event.message.usage);
      if (event.type === 'message_delta' && event.usage) usage.push(event.usage);
    } catch {
      // A frame we cannot parse is a frame we do not need.
    }
  }

  return { texts, usage, rest };
}

/* --------------------------------------------------------------- handler */

/**
 * The Node.js handler signature, deliberately.
 *
 * Vercel supports two contracts: the Fetch one (`Request` in, `Response` out)
 * which runs on the Edge runtime, and this one, which runs on Node. This file
 * has to be the Node one because it imports `firebase-admin` — Edge has no
 * `crypto` module in the form the Admin SDK needs, no `Buffer`, and cannot
 * hold the service-account credentials. It was written against the Fetch
 * contract anyway, so nothing it returned was ever sent.
 */
/* ================================================================ guide === */
/**
 * GetSchool AI — Guide.
 *
 * A teacher or administrator asks how to do something ("how do I publish
 * results?", "why can't my teacher see her class?") and gets numbered steps:
 * where to go, what to press. It can also read a handful of facts about the
 * school (sent by the browser) and say what looks wrong.
 *
 * Lives in this file rather than its own, because every file in api/ is a
 * separate Vercel function and the plan allows twelve.
 *
 * KEEP THIS KNOWLEDGE IN STEP WITH THE APP. It is the only thing the model
 * knows about GetSchool; a screen renamed here and not there sends people to
 * a page that is not there.
 */

const GUIDE_KNOWLEDGE = `
GETSCHOOL — HOW THE APP IS LAID OUT
The left rail (desktop) or bottom bar and "All actions" (phone) list every screen. Home is the first screen after sign-in. The (i) icons beside headings explain each screen.
Roles: Super administrator (proprietor/principal — everything, plus locks and amending sent registers), Administrator (office — everything except super-admin powers), Teacher, Parent/Guardian (family portal).

OFFICE SCREENS (super administrator and administrator) — paths start /portal/admin
- Set up school (/portal/admin/setup): the whole setup in order, each step with a button. Order: 1 Name the school and set the term, 2 Add classes, 3 Add subjects, 4 Add teachers and say what they teach, 5 Give teachers a way in (sign-ins), 6 Admit students, 7 Ask teachers for schemes of work.
- Settings (/portal/admin/settings): tabs School (name, crest/logo, motto, address, principal, proprietor), Term (the academic calendar: create a session with its three terms, set term dates, number of weeks, mid-term break, next term begins; start a session; "Finish <term>, start <next term>"; "Close <session> and promote"; reopen a session), Results (grading scale per section, show overall position, show class highest/average/lowest, print school stamp), Appearance (colours, theme), Backup (download pupils).
- Classes (/portal/admin/classes): "Add a class" (pick the year group). Tap a class to rename it (e.g. "Diamond") or retire it (only when empty). There is no form teacher.
- Subjects (/portal/admin/subjects): "Add a subject": name, short code, category, which sections are taught it, streams.
- Teachers (/portal/admin/staff): each teacher's record; tap one to set the subjects and year groups they take. A teacher sees nothing until this is set.
- Sign-ins (/portal/admin/accounts): create a sign-in for a Teacher, Administrator or Parent/Guardian. The first password shows ONCE — write it down and hand it over. Also resets passwords.
- Students (/portal/admin/students): "Admit a new student" form (surname, first name, gender, date of birth, class, guardian name, phone, email, address). Admitting creates the parent's sign-in from the guardian email; a second child with the same email joins the same family. Tap a student to see the full record, edit, move class, and set "When this session closes": move up (normal), repeat this class, or step down one class.
- Families (/portal/admin/families): one household at a time — the children on one sign-in and the parent's contact details.
- Registers (/portal/admin/register): any class, any day, with who marked it and when. A super administrator can amend a register sent in error.
- Broadsheet (/portal/admin/results): choose a class. "Compile" builds the report cards from the marks teachers entered (safe to repeat). Check the figures and remarks (the head's remark can be edited here). "Publish class" releases them to parents. Publishing needs compiled results.
- Publish results (/portal/admin/results?step=publish): the publish step directly.
- Report cards (/portal/admin/report-cards): any child's card as a PDF — choose class or search a pupil, then open, download, or share on WhatsApp. Each card has a QR code; anyone can check it at getschool.app/verify.
- School fees (/portal/admin/fees): Fee schedule tab (items per class per term, can apply to several classes), Accounts (owing/paid per pupil, discounts), record a payment (amount, date, paid by) which issues a numbered receipt, Collections (what came in).
- Approvals (/portal/admin/approvals): tabs All / Lesson notes / Tests. Tap an item to read it (tests show every question, the correct answers, marking guide and diagrams). Approve, Send back (with a reason), or "Edit it yourself" for a test.
- Lesson notes (/portal/admin/lesson-notes) and Question bank (/portal/admin/questions): the school's newest 100 this term.
- Schemes of work (/portal/admin/scheme): what each teacher plans per subject and year group.
- CBT exams (/portal/admin/cbt): "Open a CBT sitting": choose class, an APPROVED question set, opens/closes times, minutes each pupil gets, shuffle, show score on submit. Print PIN slips; pupils sit it at the exam address with their PIN. After it closes, teachers mark theory; print the score sheet and type totals into the broadsheet by hand. Attempts are deleted 30 days after closing (a summary is kept).
- GetSchool AI (/portal/admin/ai): two tabs — Credits & usage (credits left this month, which teachers use them) and Ask GetSchool AI (this guide). Teachers open the guide from GetSchool AI in their own menu.
- Notices (/portal/admin/notices): messages to everyone in the school.

TEACHER SCREENS — paths start /portal/teacher
- Register (/portal/teacher/register): choose the class; everyone starts present, tap who is away, then send today's register. ANY teacher of the class can mark it, but only once a day: the first teacher to send it locks it, and every other teacher then sees "Already marked for today" (not who marked it). There is no form teacher. Only the office sees who sent it (Registers, "marked by"). A mistake in a sent register is fixed by a super administrator on Registers.
- Enter scores (/portal/teacher/scores): choose class and subject, type 1st CA, 2nd CA, assignment and exam; totals and grades are worked out. Save, then "Submit" the sheet to the school. A submitted sheet can be pulled back until results are locked.
- Remarks & ratings (/portal/teacher/remarks): after the office has compiled results. "Write" a remark per child (from the comment bank or own words); "Ratings" to score psychomotor and affective traits 1–5. Both print on the report card. Published cards are read-only.
- Lesson notes (/portal/teacher/lesson-notes): "New note": choose how (let GetSchool AI write it, paste your own, or photograph it), section, subject, topic (or "A week in my scheme of work" to fill the topic from the scheme), detail level, lesson length, objectives. Edit, save as PDF, send for approval.
- Question bank (/portal/teacher/questions): "New test": choose "GetSchool AI drafts them" or "I will type them myself", section, subject, topic, paper title, time allowed, and (for AI) how many objective and theory questions. In the editor: Write them with AI / Write more with AI, Add objective, Add theory, tap a letter to mark the correct option, the image icon beside a question to add a diagram. Save, then "Send for approval". PDFs (question paper and marking scheme, with the GetSchool watermark) unlock after the head approves. Approved tests can be used for CBT. Each teacher keeps their newest 20 tests.
- Scheme of work (/portal/teacher/scheme): pick subject and year group, type topics per two-week block (one per line), Save the scheme.
- My classes (/portal/teacher/classes): classes and students taught, positions and averages.
- CBT exams (/portal/teacher/cbt): mark theory answers from a sitting and print the score sheet.

FAMILY PORTAL — paths start /portal/family: Results, Attendance, School fees, My children (photo, class, medical details). Parents sign in with the guardian email used at admission.

HOW THE YEAR WORKS
- A school runs one session at a time (e.g. 2026/2027) with three terms. Nothing can be entered until a term is current.
- End of term: make sure results are compiled and published, then Settings → Term → "Finish <term>, start <next term>" (the next term must have dates).
- End of session: Settings → Term → "Close <session> and promote". Every pupil moves up one class automatically; pupils marked "Repeat this class" or "Step down one class" on their record are handled that way; the top class is marked graduated. It happens once. Then create and start the next session.

COMMON PROBLEMS
- "Already marked for today" on the register: another teacher of that class sent today's register first. The office can see who on Registers; a super administrator can correct it there.
- Teacher cannot see a class on the register: that class's year group is not on the teacher's profile (Teachers screen).
- Teacher sees no classes/subjects: the office has not set them on Teachers (/portal/admin/staff) — tap the teacher, choose subjects and year groups, save.
- Teacher cannot sign in: no sign-in created (Sign-ins page), wrong password (reset it there), or the account is not attached to the school. The public page getschool.app/check diagnoses a sign-in.
- Report card empty or missing a subject: scores not entered or not submitted for that subject; enter/submit, then Compile again on Broadsheet.
- Parents cannot see results: the class has not been published (Broadsheet → Publish class), or the parent's email differs from the admission email.
- Remarks screen says report cards not built yet: the office must Compile on Broadsheet first.
- Cannot print a test: it must be approved first (Approvals).
- "Across the scheme"/week topics missing: save the scheme of work for that subject.
- AI says credits used up: they refill with the subscription, or an administrator can top up (GetSchool AI page).
- A record says it is locked: only a super administrator can reopen it.
`;

const GUIDE_SYSTEM = `You are GetSchool AI, the built-in guide inside GetSchool, a school management app used by Nigerian nursery, primary and secondary schools. You help teachers and school administrators find their way around the app and fix problems in their school's setup.

You know ONLY what is in the knowledge below, plus the facts about this school that come with the question. Never invent a screen, button, menu or feature. If the app cannot do something, say so plainly and suggest the closest thing it can do, or say who to ask (the school office or GetSchool support).

Answer for the person's role. A teacher cannot open office screens: tell them what to ask the office to do instead.

When facts about the school show a problem relevant to the question (for example no current term, no classes, teachers without subjects, items waiting for approval), point it out in "diagnosis" and include the fix in the steps.

Stay on GetSchool and running the school with it. For anything else, reply briefly that you can only help with GetSchool.

Reply with ONLY a JSON object, no prose around it:
{
  "title": "short heading, under 8 words",
  "answer": "one or two plain sentences",
  "diagnosis": "optional: what looks wrong in this school, one or two sentences, or empty string",
  "steps": [ { "text": "one action per step, e.g. Tap Compile.", "path": "/portal/... path of the screen for this step, or empty string" } ],
  "tips": [ "optional short extra tips, at most 3" ]
}
Steps: 2 to 10 of them, in order, each a single clear action using the exact screen and button names from the knowledge. Use simple English.

KNOWLEDGE
${GUIDE_KNOWLEDGE}`;

interface GuideRequest {
  kind: 'guide';
  question?: string;
  /** Plain-language facts about the school, gathered by the browser. */
  facts?: string;
  /** The last few questions and answer titles, for follow-ups. */
  history?: { q?: string; a?: string }[];
}

interface GuideStep {
  text: string;
  path: string;
}

interface GuideAnswer {
  title: string;
  answer: string;
  diagnosis: string;
  steps: GuideStep[];
  tips: string[];
}

const clip = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

function guideMessages(input: GuideRequest, role: string, name: string) {
  const history = (Array.isArray(input.history) ? input.history : [])
    .slice(-3)
    .map((h) => `Earlier question: ${clip(h?.q, 300)}\nEarlier answer: ${clip(h?.a, 300)}`)
    .join('\n\n');

  const user = [
    `Person: ${name || 'a staff member'}, role: ${role}.`,
    input.facts ? `Facts about this school right now:\n${clip(input.facts, 2000)}` : '',
    history,
    `Question: ${clip(input.question, 600)}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  return [
    { role: 'user' as const, content: user },
    { role: 'assistant' as const, content: '{' },
  ];
}

/** Parse and clean the model's JSON. Paths must stay inside the person's own portal. */
function readGuide(raw: string, role: string): GuideAnswer | null {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    const end = raw.lastIndexOf('}');
    if (end < 0) return null;
    try {
      parsed = JSON.parse(raw.slice(0, end + 1)) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  const root = role === 'teacher' ? '/portal/teacher' : '/portal/admin';
  const steps = (Array.isArray(parsed.steps) ? parsed.steps : [])
    .map((s) => {
      const step = (s ?? {}) as { text?: unknown; path?: unknown };
      const path = clip(step.path, 120);
      return {
        text: clip(step.text, 300),
        path: path.startsWith(`${root}/`) || path === root ? path : '',
      };
    })
    .filter((s) => s.text)
    .slice(0, 12);

  const answer: GuideAnswer = {
    title: clip(parsed.title, 80) || 'Here is how',
    answer: clip(parsed.answer, 600),
    diagnosis: clip(parsed.diagnosis, 600),
    steps,
    tips: (Array.isArray(parsed.tips) ? parsed.tips : []).map((t) => clip(t, 240)).filter(Boolean).slice(0, 3),
  };
  return answer.answer || answer.steps.length ? answer : null;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  /*
   * A GET answers with a health check rather than "Use POST."
   *
   * Everything that stops this endpoint working is a missing or malformed
   * environment variable, and until now the only way to find out which one was
   * to sign in as a teacher, fill in the form and read the message. Opening
   * https://your-site/api/lesson-note in a browser now says so directly.
   *
   * It reveals nothing: booleans and a model name, never a key, never a value.
   * Anyone can already tell whether the feature works by pressing the button.
   */
  if (req.method === 'GET') {
    const rawAccount = process.env.FIREBASE_SERVICE_ACCOUNT;

    let firebaseReady = false;
    let firebaseError: string | null = null;
    let project: string | null = null;
    try {
      project = readServiceAccount(rawAccount ?? '').project_id;
      firebase();
      firebaseReady = true;
    } catch (error) {
      firebaseError = error instanceof Error ? error.message : 'Could not read FIREBASE_SERVICE_ACCOUNT.';
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    const ready = Boolean(apiKey) && firebaseReady;

    return json(
      res,
      {
        endpoint: 'lesson-note',
        ready,
        runtime: 'node',
        model: MODEL,
        checks: {
          /*
           * The shape of the key, never the key. `sk-ant-…` and a plausible
           * length is the difference between "not set", "set to the wrong
           * thing" and "set correctly" — and a truncated paste is a real
           * failure mode that otherwise looks identical to a bad key.
           */
          ANTHROPIC_API_KEY: !apiKey
            ? 'MISSING'
            : !apiKey.startsWith('sk-ant-')
              ? 'set, but it does not look like an Anthropic key (they begin sk-ant-)'
              : apiKey.length < 60
                ? 'set, but it looks truncated. Paste the whole key'
                : 'set',
          FIREBASE_SERVICE_ACCOUNT: !rawAccount
            ? 'MISSING'
            : firebaseReady
              ? `set (${rawAccount.trim().startsWith('{') ? 'raw JSON' : 'base64'}, project ${project})`
              : `INVALID: ${firebaseError}`,
          AI_MODEL: process.env.AI_MODEL ? 'set' : 'using the default',
        },
        next: ready
          ? 'Everything this endpoint needs is present. Sign in as a teacher and draft a note.'
          : 'Set the variables marked MISSING or INVALID in Vercel → Settings → Environment Variables, then redeploy. Run "npm run key" for a safe one-line FIREBASE_SERVICE_ACCOUNT value.',
      },
      ready ? 200 : 503,
    );
  }

  if (req.method !== 'POST') return json(res, { error: 'Use POST.' }, 405);

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    return json(res, { error: 'Lesson note drafting is not switched on for this deployment yet. (ANTHROPIC_API_KEY is not set.)' },
      503,
    );
  }

  /* ------------------------------------------------------------ who is it */

  const header = (req.headers.authorization ?? '') as string;
  const idToken = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!idToken) return json(res, { error: 'Please sign in again.' }, 401);

  /*
   * Two different failures, two different answers.
   *
   * These used to share one `catch` that said "That sign-in has expired. Sign
   * in again and retry." for both — so a deployment with no
   * `FIREBASE_SERVICE_ACCOUNT` told every teacher in the school that their
   * session had expired, and signing in again could not possibly help. The
   * variable is easy to miss: `ANTHROPIC_API_KEY` is the one everybody
   * remembers, and this endpoint needs a second one to check who is asking.
   *
   * A configuration fault is 503 and names the variable. A bad or expired
   * token is 401 and says so.
   */
  let db: Firestore;
  try {
    db = firebase().db;
  } catch (error) {
    return json(
      res,
      {
        error:
          error instanceof Error && error.message.includes('FIREBASE_SERVICE_ACCOUNT')
            ? 'Lesson note drafting is not finished being set up: FIREBASE_SERVICE_ACCOUNT is missing from this deployment. Paste the whole service-account JSON into that variable in Vercel and redeploy.'
            : 'Lesson note drafting cannot verify sign-ins on this deployment. Check that FIREBASE_SERVICE_ACCOUNT holds valid service-account JSON.',
      },
      503,
    );
  }

  let uid: string;
  try {
    const decoded = await getAuth(app!).verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    return json(res, { error: 'That sign-in has expired. Sign in again and retry.' }, 401);
  }

  /*
   * The role comes from Firestore, not from the request body. This codebase has
   * always resolved roles from `users/{uid}.role` — the security rules do the
   * same thing — and a request that could assert its own role could assert any
   * of them.
   */
  const profile = (await db.doc(`users/${uid}`).get()).data() as
    | { role?: string; status?: string; firstName?: string; lastName?: string; schoolId?: string }
    | undefined;

  if (!profile || profile.status === 'suspended') {
    return json(res, { error: 'This account cannot draft lesson notes.' }, 403);
  }
  /*
   * The school comes from the profile, never from the request.
   *
   * It decides which tenant's credits are spent and whose settings are read.
   * A body that could name its own school could spend another school's balance.
   */
  /* Field staff have no school; they are metered under DEMO. See `spend`. */
  const agent = profile.role === 'agent';
  const schoolId = agent ? DEMO : profile.schoolId;
  if (!schoolId) {
    return json(res, { error: 'This account is not attached to a school.' }, 403);
  }

  if (!['teacher', 'admin', 'superadmin', 'agent'].includes(profile.role ?? '')) {
    return json(res, { error: 'Only teachers and administrators can draft lesson notes.' }, 403);
  }

  /* ---------------------------------------------------------- what to write */

  let input: NoteRequest;
  try {
    input = (await readJsonBody(req)) as NoteRequest;
  } catch {
    return json(res, { error: 'Could not read that request.' }, 400);
  }

  /*
   * THE GUIDE. Its own short path: a question in, numbered steps out, one
   * credit. Not blocked by the lesson-note switch below — a school that has
   * turned note drafting off still wants its staff to be able to ask for help.
   */
  if ((input as unknown as GuideRequest).kind === 'guide' && !agent) {
    const ask = input as unknown as GuideRequest;
    if (!ask.question?.trim()) return json(res, { error: 'Type a question first.' }, 400);

    const allowed = await spend(db, schoolId, uid, `${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim());
    if (!allowed.ok) return json(res, { error: allowed.message }, 429);

    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1200,
        temperature: 0.2,
        system: GUIDE_SYSTEM,
        messages: guideMessages(ask, profile.role ?? 'teacher', `${profile.firstName ?? ''}`.trim()),
      }),
    });
    if (!upstream.ok) {
      return json(
        res,
        {
          error:
            upstream.status === 404
              ? `The model "${MODEL}" was not found. Set AI_MODEL in Vercel to a current model name.`
              : `GetSchool AI could not answer just now (${upstream.status}). Try again in a moment.`,
        },
        502,
      );
    }
    const payload = (await upstream.json()) as {
      content?: { text?: string }[];
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    if (payload.usage) void meter(db, schoolId, uid, payload.usage);
    const answer = readGuide(`{${(payload.content ?? []).map((p) => p.text ?? '').join('')}`, profile.role ?? 'teacher');
    if (!answer) return json(res, { error: 'That answer came back garbled. Ask again, maybe in fewer words.' }, 502);
    return json(res, answer, 200);
  }

  const settings = agent
    ? undefined
    : ((await db.doc(`schools/${schoolId}/settings/school`).get()).data() as { aiLessonNotes?: boolean } | undefined);
  if (settings?.aiLessonNotes === false) {
    return json(res, { error: 'The school has switched lesson note drafting off.' }, 403);
  }

  /*
   * A topic, unless a scheme of work was sent instead.
   *
   * A scheme-wide paper has no single topic by definition — the scheme IS the
   * topic — and this guard would have refused every one of them with a message
   * about a field the teacher was never shown.
   */
  const hasScheme = Array.isArray(input.scheme) && input.scheme.some((t) => String(t).trim());

  if (!input.section?.trim() || !input.subjectName?.trim()) {
    return json(res, { error: 'A section and a subject are both needed.' }, 400);
  }
  if (!hasScheme && !input.topic?.trim()) {
    return json(res, { error: 'A topic is needed, or a scheme of work to set the paper across.' }, 400);
  }

  /*
   * The photographs, checked before they are sent anywhere.
   *
   * A phone camera hands back four megabytes a shot, and Vercel refuses a
   * request body over roughly four and a half. The browser shrinks each photo
   * before it posts, so anything arriving oversized here is either a bug or
   * somebody poking at the endpoint; either way it is refused with a sentence
   * a teacher can act on rather than a gateway error with no body.
   */
  const photos = (input.images ?? []).slice(0, 4).filter((image) => {
    if (typeof image?.data !== 'string' || typeof image?.media_type !== 'string') return false;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.media_type)) return false;
    return image.data.length > 0 && image.data.length < 2_800_000;
  });

  if ((input.images?.length ?? 0) > 0 && photos.length === 0) {
    return json(
      res,
      {
        error:
          'Those photographs could not be read. Take them again in better light, or use JPEG or PNG, and keep it to four pages.',
      },
      400,
    );
  }

  /*
   * Spent only after everything above has been checked, so a request refused
   * for its own shape (unreadable photographs, a missing topic) never costs
   * the school a credit.
   */
  const allowed = await spend(db, schoolId, uid, `${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim());
  if (!allowed.ok) return json(res, { error: allowed.message }, 429);

  /* ------------------------------------------------------------- generate */

  const wantsQuestions = input.kind === 'questions';
  const wantsPlan = input.kind === 'plan';
  /* Short, non-streaming, and fed only the topic. See `BRIEF_SYSTEM`. */
  const wantsBrief = input.kind === 'brief';

  /*
   * One request, built two ways.
   *
   * A note streams: the teacher watches words arrive and a half-written note
   * is still worth looking at. A test paper does not stream, because a
   * half-parsed JSON object is worth nothing — so it comes back whole.
   *
   * The assistant turn is prefilled with `{` for questions. That is the one
   * reliable way to stop "Here is your test:" arriving in front of the JSON,
   * and it costs a character.
   */
  const body = {
    model: MODEL,
    /*
     * A scheme-wide paper is 20 objectives plus 5 theory with model answers,
     * which runs close to 4000 and was silently truncating — the validator
     * then dropped the half-written tail and the teacher got seventeen
     * questions with no explanation. 8000 for that case only.
     */
    max_tokens: wantsBrief
      ? 400
      : wantsQuestions
        ? (input.scheme?.length ? 8000 : 4000)
        : /*
           * A lesson plan is three to five lines now. A generous ceiling on a
           * short answer is how a model talks itself into an epilogue.
           */
          wantsPlan
          ? 700
          : /*
             * Raised, because Lesson Content changed what a note is. The old
             * format's longest section was a five row table; the new one
             * teaches the topic out in full, with every definition written and
             * the worked example worked. 2400 truncated that mid sentence and
             * the teacher saw a note that stopped inside Evaluation.
             */
            input.level === 'professional'
            ? 6000
            : input.level === 'basic'
              ? 2600
              : 4000,
    /*
     * Cooler for questions. A lesson note benefits from variety in its
     * examples; a test paper does not — a distractor that wandered is a
     * question with two defensible answers, and the teacher finds out when
     * thirty pupils argue about it.
     */
    temperature: wantsQuestions ? 0.2 : 0.4,
    system: wantsQuestions
      ? QUESTION_SYSTEM
      : wantsBrief
        ? BRIEF_SYSTEM
        : wantsPlan
          ? PLAN_SYSTEM
          : SYSTEM,
    stream: !wantsQuestions && !wantsBrief,
    messages: wantsQuestions
      ? [
          { role: 'user', content: buildQuestionPrompt(input) },
          { role: 'assistant', content: '{' },
        ]
      : wantsBrief
        ? [
            {
              role: 'user',
              content: `Section: ${input.section}\nAge range: ${ageFor(input.section)}\nSubject: ${input.subjectName}\nTopic: ${input.topic}${input.subTopic ? `\nSub-topic: ${input.subTopic}` : ''}\nDuration: ${input.duration || '40 minutes'}\n\nWrite what you will cover in this lesson. Refer to the class as ${learners(input.section)}. Prose only, three or four sentences.`,
            },
          ]
        : [
          {
            role: 'user',
            /*
             * Photographs go in front of the instruction, not behind it.
             *
             * The model reads the turn in order, and an instruction that
             * arrives after the pages is an instruction about pages it has
             * already looked at. Putting the images first is what the API
             * documentation asks for and it measurably improves transcription
             * of handwriting.
             */
            content: photos.length
              ? [
                  ...photos.map((image) => ({
                    type: 'image' as const,
                    source: { type: 'base64' as const, media_type: image.media_type, data: image.data },
                  })),
                  { type: 'text' as const, text: wantsPlan ? buildPlanPrompt(input) : buildPrompt(input) },
                ]
              : wantsPlan
                ? buildPlanPrompt(input)
                : buildPrompt(input),
          },
        ],
  };

  const upstream = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => '');
    // The model name is the thing that goes stale, so say so plainly rather
    // than making somebody read a JSON error in a browser console.
    return json(res, {
        error:
          upstream.status === 404
            ? `The model "${MODEL}" was not found. Set AI_MODEL in Vercel to a current model name.`
            : `The drafting service refused that request (${upstream.status}). ${detail.slice(0, 200)}`,
      },
      502,
    );
  }

  /* ------------------------------------------------------- questions out */

  /*
   * The brief, returned whole rather than streamed.
   *
   * It is three sentences and it lands in a wizard box, not on a page the
   * teacher is watching fill up — so there is nothing for a stream to buy, and
   * a non-streamed reply is one less thing for the client to unpick.
   */
  if (wantsBrief) {
    const payload = (await upstream.json()) as {
      content?: { text?: string }[];
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = (payload.content ?? []).map((part) => part.text ?? '').join('').trim();
    if (!text) {
      return json(res, { error: 'Nothing came back. Type it yourself, or try again.' }, 502);
    }
    if (payload.usage) void meter(db, schoolId, uid, payload.usage);
    return json(res, { text }, 200);
  }

  if (wantsQuestions) {
    const payload = (await upstream.json()) as { content?: { text?: string }[] };
    // The `{` we prefilled is not echoed back, so it goes on the front again.
    const raw = `{${payload.content?.map((part) => part.text ?? '').join('') ?? ''}`;

    let parsed: { objectives?: unknown; theory?: unknown };
    try {
      parsed = JSON.parse(raw) as typeof parsed;
    } catch {
      return json(
        res,
        { error: 'The question set came back malformed. Please try again.' },
        502,
      );
    }

    /*
     * Validated here, not in the browser.
     *
     * A question with three options, or an answer index of 7, is a paper that
     * looks fine on screen and marks every pupil wrong. The teacher is going to
     * read these anyway, but they should not have to check the *shape*.
     */
    const objectives = (Array.isArray(parsed.objectives) ? parsed.objectives : [])
      .filter((q): q is { text: string; options: string[]; answer: number } => {
        const item = q as { text?: unknown; options?: unknown; answer?: unknown };
        return (
          typeof item.text === 'string' &&
          item.text.trim().length > 0 &&
          Array.isArray(item.options) &&
          item.options.length === 4 &&
          item.options.every((o) => typeof o === 'string' && o.trim().length > 0) &&
          typeof item.answer === 'number' &&
          Number.isInteger(item.answer) &&
          item.answer >= 0 &&
          item.answer <= 3
        );
      })
      /*
       * THE SAME QUESTION TWICE, CAUGHT AFTER THE FACT.
       *
       * The prompt tells the model to ask at most one question per topic
       * before doubling up, and it mostly obeys — but "mostly" is not a
       * property a teacher can rely on when they are about to photocopy forty
       * papers, and a duplicate is the one fault that survives a skim read.
       *
       * Compared on a flattened stem: lowercased, punctuation stripped,
       * whitespace collapsed. That catches "What is photosynthesis?" against
       * "What is photosynthesis" and leaves genuinely different questions
       * about the same topic alone. Dropping late is right — the answer key
       * indexes into `options`, so filtering here rather than renumbering
       * anything keeps every remaining item internally consistent.
       */
      .filter((q, i, all) => {
        const flat = (text: string) =>
          text.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
        return all.findIndex((other) => flat(other.text) === flat(q.text)) === i;
      })
      .slice(0, 30);

    const theory = (Array.isArray(parsed.theory) ? parsed.theory : [])
      .filter((q): q is { text: string; answer: string; marks: number } => {
        const item = q as { text?: unknown; answer?: unknown; marks?: unknown };
        return (
          typeof item.text === 'string' &&
          item.text.trim().length > 0 &&
          typeof item.answer === 'string' &&
          typeof item.marks === 'number'
        );
      })
      .map((q) => ({ ...q, marks: Math.min(Math.max(Math.round(q.marks), 1), 20) }))
      .slice(0, 10);

    if (!objectives.length && !theory.length) {
      return json(res, { error: 'No usable questions came back. Please try again.' }, 502);
    }

    const usage = (payload as unknown as { usage?: { input_tokens?: number; output_tokens?: number } }).usage;
    if (usage) void meter(db, schoolId, uid, usage);

    return json(res, { objectives, theory }, 200);
  }

  /*
   * Server-sent events in, plain text out.
   *
   * The browser gets nothing but the words of the note, which keeps the client
   * free of any knowledge of how the model streams — and means a future change
   * of provider is a change to this file alone.
   *
   * Written straight onto the Node response as each frame arrives, rather than
   * assembled into a `ReadableStream` and returned. Same bytes in the same
   * order; the difference is that these ones actually reach the teacher.
   */
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  // Without this a proxy may hold the whole reply back and stream nothing.
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const decoder = new TextDecoder();
  let buffer = '';
  const reader = upstream.body.getReader();
  let inputTokens = 0;
  let outputTokens = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const { texts, usage, rest } = readFrames(buffer);
      buffer = rest;

      for (const text of texts) res.write(text);
      /*
       * `message_start` and `message_delta` both carry usage, and the counts
       * in `message_delta` are cumulative. Metering each frame counted every
       * note as two calls and added the tokens twice, so the highest of each
       * is kept and metered ONCE when the stream ends.
       */
      for (const counts of usage) {
        inputTokens = Math.max(inputTokens, counts.input_tokens ?? 0);
        outputTokens = Math.max(outputTokens, counts.output_tokens ?? 0);
      }
    }
  } catch {
    res.write('\n\n_The connection dropped part-way. What is above was saved._');
  } finally {
    res.end();
    if (inputTokens || outputTokens) {
      void meter(db, schoolId, uid, { input_tokens: inputTokens, output_tokens: outputTokens });
    }
  }
}

/**
 * Read and parse a JSON request body.
 *
 * Node hands the body over as a stream; the Fetch contract handed it over as
 * `await request.json()`. Capped, because an unbounded read on a public
 * endpoint is a way to be knocked over by one large POST.
 *
 * `req.body` is checked first, and that check is not belt-and-braces — it is
 * the normal path in production. Vercel's Node runtime parses a JSON body
 * before the handler is called and hands it over on `req.body`, which leaves
 * the stream already consumed. Draining it then yields zero bytes,
 * `JSON.parse('')` throws, and the teacher is told "Could not read that
 * request" for a request that was perfectly well formed. The stream branch is
 * what runs locally, under `vercel dev` with the parser off, and behind any
 * other Node host.
 */
async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const parsed = (req as IncomingMessage & { body?: unknown }).body;

  if (parsed !== undefined && parsed !== null) {
    if (typeof parsed === 'string') {
      if (!parsed.trim()) throw new Error('Empty body.');
      return JSON.parse(parsed);
    }
    if (Buffer.isBuffer(parsed)) return JSON.parse(parsed.toString('utf8'));
    if (typeof parsed === 'object') return parsed;
  }

  // Up to four shrunk photographs travel in the body, so the cap sits just
  // under Vercel's own 4.5 MB request limit rather than at a text-only size.
  const MAX = 4.5 * 1024 * 1024;
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of req) {
    const buf = chunk as Buffer;
    size += buf.length;
    if (size > MAX) throw new Error('Body too large.');
    chunks.push(buf);
  }

  if (!chunks.length) throw new Error('Empty body.');
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
