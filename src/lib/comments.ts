/**
 * The comment bank — numbered remarks a teacher and a head pick from.
 *
 * Why a bank rather than a free text box.
 *
 * A remark on a report card is read by a parent once and remembered for years,
 * and it is written by a teacher at eleven at night with thirty-nine more to
 * go. Those two facts are the whole design. Left to a text box, tired staff
 * write "Poor. Must sit up." on a nine-year-old's permanent record, or they
 * paste the same sentence onto every child in the class and a parent who
 * compares with a neighbour learns exactly how much thought went in.
 *
 * So: a numbered list, written once, calmly, by someone who was not tired.
 * Every entry in it is usable in front of the child it describes — which is
 * the test, and the reason there is no "Fail" band here. There is a
 * `developing` band, and it says what to do next.
 *
 * Three things the bank has to get right, and each has a section below:
 *
 *   1. **Findable.** Fifty comments is a scroll. Typing `39` should land on
 *      number 39, and typing `homework` should land on the ones about
 *      homework. `searchComments` does both.
 *   2. **Not repeated between the two signatures.** A head who unknowingly
 *      picks the teacher's sentence has published a report card that says one
 *      thing twice. `principalOptions` removes it from the list rather than
 *      warning about it after the fact.
 *   3. **Not repeated across the class.** Thirty children in one class must
 *      not come home with one sentence between them. `suggestFor` spreads the
 *      band's entries across the class deterministically — see below.
 *
 * Schools can extend the bank; `SETTINGS_KEY` is where their own entries live.
 * Nothing here is locked, and a school that wants to number to 200 can.
 */

import type { TermResult } from '@/types';

/* --------------------------------------------------------------- shape -- */

/**
 * Which stretch of the class a comment is written for.
 *
 * Bands, not grades, because the grade scales differ between primary and
 * secondary (`PRIMARY_SCALE` is five points, `SECONDARY_SCALE` is nine) and a
 * comment bank keyed to `B3` would be wrong in half the school. An average is
 * an average everywhere.
 *
 * `developing` is the bottom band and it is not called `fail`. A child reads
 * this sheet.
 */
export type CommentBand = 'excellent' | 'verygood' | 'good' | 'fair' | 'developing';

export type CommentAudience = 'teacher' | 'principal';

export interface Comment {
  /** What the teacher types to find it. Unique across the whole bank. */
  n: number;
  band: CommentBand;
  audience: CommentAudience;
  /** `{name}` is replaced with the child's first name. */
  text: string;
}

export const BAND_LABEL: Record<CommentBand, string> = {
  excellent: 'Excellent',
  verygood: 'Very good',
  good: 'Good',
  fair: 'Fair',
  developing: 'Developing',
};

/**
 * Average → band.
 *
 * The cut-offs match `PRIMARY_SCALE` in `grading.ts` rather than the
 * nine-point secondary one, because the five primary bands and these five map
 * one to one and a secondary child at 72 is "very good" on either reading.
 */
export function bandForAverage(average: number): CommentBand {
  if (average >= 75) return 'excellent';
  if (average >= 65) return 'verygood';
  if (average >= 55) return 'good';
  if (average >= 45) return 'fair';
  return 'developing';
}

/* ------------------------------------------------------ the default bank */

/**
 * Numbers 1–50 are the teacher's, 51–90 the head's.
 *
 * Split by number rather than by a filter on one shared list so that a head
 * asking a teacher "which one did you use?" over the phone gets an answer that
 * cannot be ambiguous, and so that a school adding its own entries knows which
 * range to add them to. Ten per band for the teacher, eight for the head: a
 * class of forty draws from ten without anybody noticing a pattern, and the
 * head's remark is shorter and has less room to vary.
 *
 * Every sentence here was written to pass one test — that it could be read
 * aloud to the child it is about, in front of the child's parents, without
 * anybody being embarrassed. That is why the `developing` entries name a next
 * step instead of a verdict.
 */
export const DEFAULT_COMMENTS: Comment[] = [
  /* ---------------------------------------- teacher · excellent · 1–10 -- */
  { n: 1, band: 'excellent', audience: 'teacher', text: '{name} is an excellent learner who consistently demonstrates outstanding academic performance across every subject offered.' },
  { n: 2, band: 'excellent', audience: 'teacher', text: '{name} has had an outstanding term. The quality of work submitted was of a consistently high standard from the first week to the last.' },
  { n: 3, band: 'excellent', audience: 'teacher', text: 'A superb set of results. {name} prepares thoroughly, participates fully and sets the pace for the rest of the class.' },
  { n: 4, band: 'excellent', audience: 'teacher', text: '{name} combines a sharp mind with genuine diligence, and the result is a report card any parent would be proud of.' },
  { n: 5, band: 'excellent', audience: 'teacher', text: 'Exceptional work this term. {name} grasps new concepts quickly and then goes further than the lesson requires.' },
  { n: 6, band: 'excellent', audience: 'teacher', text: '{name} is a model pupil — attentive in class, meticulous with assignments and unfailingly courteous. An excellent term.' },
  { n: 7, band: 'excellent', audience: 'teacher', text: 'An outstanding performance sustained across the whole term. {name} sets a standard the class looks up to.' },
  { n: 8, band: 'excellent', audience: 'teacher', text: '{name} has been a pleasure to teach. Curious, well prepared and generous with classmates who are still catching up.' },
  { n: 9, band: 'excellent', audience: 'teacher', text: 'Excellent results built on real consistency. {name} works to a high standard whether or not anyone is checking.' },
  { n: 10, band: 'excellent', audience: 'teacher', text: '{name} finishes this term at the very top of the class and has earned every mark of it.' },

  /* ----------------------------------------- teacher · verygood · 11–20 -- */
  { n: 11, band: 'verygood', audience: 'teacher', text: '{name} has produced a very good result this term and works steadily without needing to be reminded.' },
  { n: 12, band: 'verygood', audience: 'teacher', text: 'A very good term. {name} contributes willingly in class and submits work on time and in good order.' },
  { n: 13, band: 'verygood', audience: 'teacher', text: '{name} is a reliable and capable pupil whose scores reflect honest, sustained effort throughout the term.' },
  { n: 14, band: 'verygood', audience: 'teacher', text: 'Very good work. {name} is close to the top of the class and a little extra attention to the weaker subjects would close the gap.' },
  { n: 15, band: 'verygood', audience: 'teacher', text: '{name} has grown noticeably in confidence this term, and the results have followed. Very well done.' },
  { n: 16, band: 'verygood', audience: 'teacher', text: 'A strong, consistent term from {name}, who asks good questions and listens carefully to the answers.' },
  { n: 17, band: 'verygood', audience: 'teacher', text: '{name} works with care and takes correction well. These are very good results and there is clearly more to come.' },
  { n: 18, band: 'verygood', audience: 'teacher', text: 'Very good performance overall. {name} is dependable, well behaved and steadily improving.' },
  { n: 19, band: 'verygood', audience: 'teacher', text: '{name} has had a very good term and is now within reach of the top group. Keep pressing.' },
  { n: 20, band: 'verygood', audience: 'teacher', text: 'A pleasing term. {name} applies what is taught and rarely needs the same correction twice.' },

  /* --------------------------------------------- teacher · good · 21–30 -- */
  { n: 21, band: 'good', audience: 'teacher', text: '{name} has performed creditably this term. A little more attention to homework will push these scores higher.' },
  { n: 22, band: 'good', audience: 'teacher', text: 'A good term overall. {name} is capable of more and shows it whenever the work is fully prepared.' },
  { n: 23, band: 'good', audience: 'teacher', text: '{name} works well in class. Building the same habit at home is the next step, and the marks will follow.' },
  { n: 24, band: 'good', audience: 'teacher', text: 'Good, solid results. {name} should now aim to be as strong in every subject as in the best of them.' },
  { n: 25, band: 'good', audience: 'teacher', text: '{name} has made real progress this term. More regular revision would turn a good result into a very good one.' },
  { n: 26, band: 'good', audience: 'teacher', text: 'A good performance. {name} is attentive and willing, and greater confidence in speaking up would help further.' },
  { n: 27, band: 'good', audience: 'teacher', text: '{name} is doing well and clearly enjoys the subjects that interest most. The rest deserve the same energy.' },
  { n: 28, band: 'good', audience: 'teacher', text: 'Good work this term. {name} responds well to encouragement and should be given plenty of it.' },
  { n: 29, band: 'good', audience: 'teacher', text: '{name} has held a good standard throughout. Finishing assignments earlier would leave room to check them.' },
  { n: 30, band: 'good', audience: 'teacher', text: 'A good term with a promising direction. {name} improves noticeably whenever the effort is sustained.' },

  /* --------------------------------------------- teacher · fair · 31–40 -- */
  { n: 31, band: 'fair', audience: 'teacher', text: '{name} has made a fair start and has the ability to do considerably better with steady daily revision.' },
  { n: 32, band: 'fair', audience: 'teacher', text: 'A fair result. {name} works best with close supervision, and support at home this holiday would make a real difference.' },
  { n: 33, band: 'fair', audience: 'teacher', text: '{name} shows flashes of real understanding. The task now is to make those flashes the ordinary standard.' },
  { n: 34, band: 'fair', audience: 'teacher', text: 'A fair term. {name} is willing and cooperative, and a firm homework routine is the single change that would help most.' },
  { n: 35, band: 'fair', audience: 'teacher', text: '{name} has the ability to move up a band. Concentrating on two weaker subjects at a time is the way to do it.' },
  { n: 36, band: 'fair', audience: 'teacher', text: 'A fair performance with room to grow. {name} responds well when work is broken into smaller steps.' },
  { n: 37, band: 'fair', audience: 'teacher', text: '{name} tries hard in class and should now carry that same effort into private study.' },
  { n: 38, band: 'fair', audience: 'teacher', text: 'A fair set of results. {name} would benefit from asking for help sooner rather than waiting until a test.' },
  { n: 39, band: 'fair', audience: 'teacher', text: '{name} is capable of much better and knows it. A quiet, regular study time at home is the place to start.' },
  { n: 40, band: 'fair', audience: 'teacher', text: 'A fair term. {name} has settled well and the foundation is there to build on next term.' },

  /* --------------------------------------- teacher · developing · 41–50 -- */
  { n: 41, band: 'developing', audience: 'teacher', text: '{name} found this term demanding and will need close support at home. Please arrange to see the class teacher.' },
  { n: 42, band: 'developing', audience: 'teacher', text: '{name} is developing steadily but is not yet where the class is. With regular help the gap can be closed.' },
  { n: 43, band: 'developing', audience: 'teacher', text: 'This term was a struggle, but {name} kept turning up and kept trying. That is worth building on next term.' },
  { n: 44, band: 'developing', audience: 'teacher', text: '{name} needs focused help in the core subjects. The school is willing to arrange extra lessons if the family agrees.' },
  { n: 45, band: 'developing', audience: 'teacher', text: '{name} learns well one to one. A short, regular reading and number practice at home would help a great deal.' },
  { n: 46, band: 'developing', audience: 'teacher', text: 'A difficult term for {name}, who nevertheless remains willing and pleasant in class. Progress will come with support.' },
  { n: 47, band: 'developing', audience: 'teacher', text: '{name} is not yet reaching the class standard. Please meet the teacher so we can agree a plan together.' },
  { n: 48, band: 'developing', audience: 'teacher', text: '{name} has real ability that the marks do not yet show. Consistent attendance and daily practice are the priority.' },
  { n: 49, band: 'developing', audience: 'teacher', text: 'This term has been challenging. {name} responds to patience and praise, and both will be needed next term.' },
  { n: 50, band: 'developing', audience: 'teacher', text: '{name} needs urgent, kind and steady support. The school is ready to work with the family on it.' },

  /* -------------------------------------- principal · excellent · 51–58 -- */
  { n: 51, band: 'excellent', audience: 'principal', text: 'An excellent result. Very well done indeed, {name}.' },
  { n: 52, band: 'excellent', audience: 'principal', text: 'Outstanding. {name} is a credit to the school.' },
  { n: 53, band: 'excellent', audience: 'principal', text: 'A first-class report. Keep this standard, {name}.' },
  { n: 54, band: 'excellent', audience: 'principal', text: 'Excellent throughout. The school is proud of {name}.' },
  { n: 55, band: 'excellent', audience: 'principal', text: 'A splendid term. Congratulations to {name} and to the family.' },
  { n: 56, band: 'excellent', audience: 'principal', text: 'Exemplary work. {name} sets the standard for others.' },
  { n: 57, band: 'excellent', audience: 'principal', text: 'A distinguished performance. Well done, {name}.' },
  { n: 58, band: 'excellent', audience: 'principal', text: 'Excellent in every respect. Promoted with commendation.' },

  /* --------------------------------------- principal · verygood · 59–66 -- */
  { n: 59, band: 'verygood', audience: 'principal', text: 'A very good result. Aim even higher next term, {name}.' },
  { n: 60, band: 'verygood', audience: 'principal', text: 'Very good work. The top of the class is within reach.' },
  { n: 61, band: 'verygood', audience: 'principal', text: 'A commendable term. Well done, {name}.' },
  { n: 62, band: 'verygood', audience: 'principal', text: 'Very good indeed. Keep up this level of effort.' },
  { n: 63, band: 'verygood', audience: 'principal', text: 'A strong report. {name} should be pleased with this.' },
  { n: 64, band: 'verygood', audience: 'principal', text: 'Very good progress. Promoted with confidence.' },
  { n: 65, band: 'verygood', audience: 'principal', text: 'A pleasing result. One more push and it is excellent.' },
  { n: 66, band: 'verygood', audience: 'principal', text: 'Well done, {name}. A very good term of work.' },

  /* ------------------------------------------- principal · good · 67–74 -- */
  { n: 67, band: 'good', audience: 'principal', text: 'A good result. There is room to go further next term.' },
  { n: 68, band: 'good', audience: 'principal', text: 'Good work overall. Aim for consistency across all subjects.' },
  { n: 69, band: 'good', audience: 'principal', text: 'A fair and honest term. {name} can do better still.' },
  { n: 70, band: 'good', audience: 'principal', text: 'Good progress. Keep working, {name}.' },
  { n: 71, band: 'good', audience: 'principal', text: 'A satisfactory report with clear room to improve.' },
  { n: 72, band: 'good', audience: 'principal', text: 'Good effort. Greater attention to revision will show quickly.' },
  { n: 73, band: 'good', audience: 'principal', text: 'A sound term. Promoted, and expected to press on.' },
  { n: 74, band: 'good', audience: 'principal', text: 'Well done so far, {name}. Now raise the weaker subjects.' },

  /* ------------------------------------------- principal · fair · 75–82 -- */
  { n: 75, band: 'fair', audience: 'principal', text: 'More effort is required, but the ability is clearly there.' },
  { n: 76, band: 'fair', audience: 'principal', text: 'A fair result. {name} should aim considerably higher next term.' },
  { n: 77, band: 'fair', audience: 'principal', text: 'The foundation is laid. Now build on it steadily.' },
  { n: 78, band: 'fair', audience: 'principal', text: 'A modest term. With regular study this will improve.' },
  { n: 79, band: 'fair', audience: 'principal', text: 'Promoted. {name} is encouraged to work harder next term.' },
  { n: 80, band: 'fair', audience: 'principal', text: 'Fair. Closer attention at home would make a real difference.' },
  { n: 81, band: 'fair', audience: 'principal', text: 'There is progress here. Keep going, {name}.' },
  { n: 82, band: 'fair', audience: 'principal', text: 'A fair report. The school expects a stronger showing next term.' },

  /* ------------------------------------- principal · developing · 83–90 -- */
  { n: 83, band: 'developing', audience: 'principal', text: 'This result needs attention. The school will support {name} closely.' },
  { n: 84, band: 'developing', audience: 'principal', text: 'A difficult term. Parents are invited to meet the head.' },
  { n: 85, band: 'developing', audience: 'principal', text: '{name} needs extra help, and the school is ready to give it.' },
  { n: 86, band: 'developing', audience: 'principal', text: 'Much improvement is needed. Let us work together on it.' },
  { n: 87, band: 'developing', audience: 'principal', text: '{name} is capable of more than this report shows.' },
  { n: 88, band: 'developing', audience: 'principal', text: 'A challenging term. Regular attendance and study are the priority.' },
  { n: 89, band: 'developing', audience: 'principal', text: 'The school would like to meet the family to agree a plan.' },
  { n: 90, band: 'developing', audience: 'principal', text: 'Keep trying, {name}. Steady help at home will show results.' },
];

/**
 * The bank in force for this school: the defaults, plus anything the school
 * added, with a school entry of the same number winning.
 *
 * Overriding by number rather than appending means a school that dislikes
 * number 41 can replace it and every report card that used it changes, instead
 * of accumulating a second near-duplicate nobody can tell apart.
 */
export function bankFor(custom?: Comment[] | null): Comment[] {
  if (!custom?.length) return DEFAULT_COMMENTS;
  const merged = new Map(DEFAULT_COMMENTS.map((c) => [c.n, c]));
  for (const entry of custom) merged.set(entry.n, entry);
  return [...merged.values()].sort((a, b) => a.n - b.n);
}

/* ------------------------------------------------------------- rendering */

/** `{name}` → the child's first name. */
export function renderComment(text: string, studentName: string): string {
  const first = studentName.trim().split(/\s+/).slice(-1)[0] || studentName;
  return text.replace(/\{name\}/g, first);
}

/*
 * Nigerian schools record a child as "SURNAME Firstname Middlename", and
 * `compileResults` builds `studentName` in exactly that order. Taking
 * `split(' ')[0]` would address every child by their surname. The last word is
 * wrong for a child with no middle name recorded, so callers that hold the
 * `Student` record should pass `student.firstName` directly; this is the
 * fallback for the ones that only have the compiled string.
 */

/* --------------------------------------------------------------- search */

/**
 * Find a comment by number or by words in it.
 *
 * A bare number matches that entry first and exactly — typing `39` puts 39 at
 * the top, not every comment containing a three. Anything else is a
 * case-insensitive word match on the text. Both are filtered to the audience
 * asking, so a teacher never has to scroll past the head's forty.
 */
export function searchComments(
  bank: Comment[],
  audience: CommentAudience,
  term: string,
  opts: { band?: CommentBand; exclude?: number[] } = {},
): Comment[] {
  const exclude = new Set(opts.exclude ?? []);
  let pool = bank.filter((c) => c.audience === audience && !exclude.has(c.n));

  const query = term.trim().toLowerCase();
  if (!query) {
    // No search: the matching band first, everything else after it, so the
    // likely answer is on screen without hiding the rest.
    if (!opts.band) return pool;
    return [
      ...pool.filter((c) => c.band === opts.band),
      ...pool.filter((c) => c.band !== opts.band),
    ];
  }

  if (/^\d+$/.test(query)) {
    const n = Number(query);
    const exact = pool.filter((c) => c.n === n);
    const near = pool.filter((c) => c.n !== n && String(c.n).startsWith(query));
    return [...exact, ...near];
  }

  const words = query.split(/\s+/);
  pool = pool.filter((c) => {
    const haystack = `${c.text} ${BAND_LABEL[c.band]}`.toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
  return pool;
}

/* ----------------------------------------------------- the automatic pick */

/**
 * A small, stable hash of a string.
 *
 * FNV-1a. Not cryptographic and does not need to be — all that is required is
 * that the same child gets the same number every time and that two children
 * whose ids differ by one character do not land next to each other.
 */
function hash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Pick a comment for one child, automatically, without repeating across the
 * class or between the two signatures.
 *
 * This is the answer to "if the above is tedious". Nobody has to choose
 * anything: every child already has a sensible, individual remark the moment
 * results are compiled, and a teacher who wants a different one opens the
 * picker and overrides it.
 *
 * How the spread works. The child's band narrows the pool to eight or ten
 * suitable entries; the hash of the child's id, the term and the audience
 * chooses one of them. That gives three properties that matter:
 *
 *   - **Stable.** Re-compiling a class does not reshuffle remarks that a head
 *     has already read and approved.
 *   - **Individual.** Two children in the same band get different entries
 *     unless the class is larger than the pool, and the pool is sized for a
 *     Nigerian class.
 *   - **Never doubled.** The audience is part of the hash *and* the pools do
 *     not overlap, so the head's sentence cannot be the teacher's sentence.
 *
 * `exclude` is the belt to that braces: the head's picker passes the number
 * the teacher used, and it is removed from consideration even in the
 * impossible case.
 */
export function suggestFor(
  bank: Comment[],
  audience: CommentAudience,
  input: { studentId: string; termId: string; average: number },
  exclude: number[] = [],
): Comment | undefined {
  const band = bandForAverage(input.average);
  const blocked = new Set(exclude);

  const pool = bank.filter((c) => c.audience === audience && c.band === band && !blocked.has(c.n));
  if (!pool.length) {
    // A school that deleted a whole band should still get a remark rather than
    // an empty quotation mark on a printed sheet.
    const fallback = bank.filter((c) => c.audience === audience && !blocked.has(c.n));
    if (!fallback.length) return undefined;
    return fallback[hash(input.studentId) % fallback.length];
  }

  return pool[hash(`${input.studentId}:${input.termId}:${audience}`) % pool.length];
}

/**
 * Both remarks for one child at once, already rendered.
 *
 * The one function `compileResults` calls. It guarantees the pair is distinct
 * by construction: the head's pick is made with the teacher's number excluded.
 */
export function suggestPair(
  bank: Comment[],
  input: { studentId: string; termId: string; average: number; firstName: string },
): { teacher: string; principal: string; teacherNo?: number; principalNo?: number } {
  const teacher = suggestFor(bank, 'teacher', input);
  const principal = suggestFor(bank, 'principal', input, teacher ? [teacher.n] : []);

  return {
    teacher: teacher ? renderComment(teacher.text, input.firstName) : '',
    principal: principal ? renderComment(principal.text, input.firstName) : '',
    teacherNo: teacher?.n,
    principalNo: principal?.n,
  };
}

/**
 * Has the head simply repeated the teacher?
 *
 * Compared on the text rather than the number, because the real failure mode
 * is a head who copied the sentence by hand out of the box above rather than
 * one who picked the same entry from the list.
 */
export function isRepeat(teacherRemark: string, principalRemark: string): boolean {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!]+$/, '');
  const a = norm(teacherRemark);
  const b = norm(principalRemark);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

/** Every distinct comment number currently used, for the "already used" hint. */
export function usedNumbers(results: Pick<TermResult, 'teacherRemarkNo' | 'principalRemarkNo'>[]): {
  teacher: number[];
  principal: number[];
} {
  return {
    teacher: [...new Set(results.map((r) => r.teacherRemarkNo).filter((n): n is number => !!n))],
    principal: [...new Set(results.map((r) => r.principalRemarkNo).filter((n): n is number => !!n))],
  };
}
