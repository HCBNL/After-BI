/**
 * Is this class's term actually finished, and if not, what is missing?
 *
 * THE HOLE THIS CLOSES
 *
 * A report card could be published with no behaviour ratings and no teacher's
 * remark on it, and nothing anywhere said so. The card printed with an empty
 * psychomotor table and a blank remark line, the parent opened it, and the
 * first person to notice was the parent. There was no check at compile, none
 * at publish, and nothing on a teacher's home screen telling them a class was
 * half done.
 *
 * WHY IT IS A REPORT AND NOT A BOOLEAN
 *
 * "Not ready" is useless to the person who has to fix it. Every gap here
 * carries the children it applies to and the screen that fixes it, so the
 * office sees "4 children have no remark" and the teacher sees which four and
 * one tap to the page. A gate that cannot say what is wrong is a gate people
 * route around.
 *
 * WHERE IT IS ENFORCED
 *
 * At PUBLISH, not at compile. The order is forced by the data: remarks and
 * ratings live on the result document, and the result document does not exist
 * until the class is compiled. So compile is the step that creates the sheet
 * to be filled in, and publish is the step that puts it in front of a parent
 * — which is the one worth guarding.
 *
 * Compile still reports what it sees, because a class compiled with half its
 * subjects missing is worth saying out loud even though it is not an error.
 *
 * THE OFFICE CAN OVERRIDE, ON PURPOSE
 *
 * A demonstration has to reach a published report card in two minutes, and a
 * school being shown the product has no teachers to write remarks. So the
 * office is never hard-blocked: they are shown exactly what is missing and
 * must press through it. A teacher is not offered the override because a
 * teacher cannot publish at all.
 */

import { AFFECTIVE_TRAITS, PSYCHOMOTOR_SKILLS } from './grading';
import type { TermResult } from '@/types';

/** One thing standing between this class and its parents. */
export interface Gap {
  kind: 'remark' | 'psychomotor' | 'affective' | 'unmarked';
  /** One line, for a person: "4 children have no teacher's remark." */
  label: string;
  /** The children it applies to, by name, for the detail line. */
  names: string[];
  /** How many, which is `names.length` but survives truncation. */
  count: number;
}

export interface Readiness {
  /** Nothing is missing. */
  ready: boolean;
  /** Children compiled into this class's results. */
  total: number;
  /** The gaps, worst first. Empty when ready. */
  gaps: Gap[];
  /** One sentence for a toast or a dialog title. */
  summary: string;
}

/** Names are listed up to this many; beyond it the count speaks for itself. */
const NAME_LIMIT = 6;

/**
 * A rating block counts as done when every trait has a score.
 *
 * Not "some" — a psychomotor table with two of six rows filled prints as a
 * table with four blanks, which looks like a fault in the product rather than
 * an unfinished job. Either the teacher rated the child or they did not.
 */
function ratingsComplete(block: Record<string, number> | undefined, traits: readonly string[]): boolean {
  if (!block) return false;
  return traits.every((trait) => {
    const score = block[trait];
    return typeof score === 'number' && score > 0;
  });
}

/** A remark counts as written when somebody wrote something you could read. */
function remarkWritten(text: string | undefined): boolean {
  return typeof text === 'string' && text.trim().length > 1;
}

function shortName(result: Pick<TermResult, 'studentName'>): string {
  return result.studentName?.trim() || 'A pupil';
}

/**
 * What is missing from this class's compiled results.
 *
 * Pass the results exactly as `listResults({ termId, classId })` returns
 * them. A class with nothing compiled is not "ready" — there is nothing to
 * publish — and says so rather than passing by being empty.
 */
export function resultReadiness(results: TermResult[]): Readiness {
  const live = results.filter((row) => row.status !== 'published');
  const rows = live.length ? live : results;

  if (!rows.length) {
    return {
      ready: false,
      total: 0,
      gaps: [],
      summary: 'Nothing has been compiled for this class yet.',
    };
  }

  const noRemark = rows.filter((row) => !remarkWritten(row.teacherRemark));
  const noPsycho = rows.filter((row) => !ratingsComplete(row.psychomotor, PSYCHOMOTOR_SKILLS));
  const noAffect = rows.filter((row) => !ratingsComplete(row.affective, AFFECTIVE_TRAITS));
  /*
   * A compiled card with no subject lines should not exist — `compileResults`
   * skips those children — but a result written by an older build might, and
   * a card with no marks on it is the worst thing on this list to publish.
   */
  const unmarked = rows.filter((row) => !row.subjects?.length);

  const gaps: Gap[] = [];
  const add = (kind: Gap['kind'], rowsFor: TermResult[], one: string, many: string) => {
    if (!rowsFor.length) return;
    gaps.push({
      kind,
      count: rowsFor.length,
      names: rowsFor.slice(0, NAME_LIMIT).map(shortName),
      label: rowsFor.length === 1 ? one : many.replace('{n}', String(rowsFor.length)),
    });
  };

  add('unmarked', unmarked, 'One child has no marks at all.', '{n} children have no marks at all.');
  add('remark', noRemark, "One child has no teacher's remark.", "{n} children have no teacher's remark.");
  add('psychomotor', noPsycho, 'One child has no psychomotor ratings.', '{n} children have no psychomotor ratings.');
  add('affective', noAffect, 'One child has no behaviour ratings.', '{n} children have no behaviour ratings.');

  const ready = gaps.length === 0;

  return {
    ready,
    total: rows.length,
    gaps,
    summary: ready
      ? `All ${rows.length} report cards are complete.`
      : gaps.map((gap) => gap.label).join(' '),
  };
}

/**
 * The same thing, said the way a teacher needs to hear it.
 *
 * The office reads "7 children have no psychomotor ratings" and goes looking
 * for the teacher. The teacher needs to know the job exists and where it is,
 * so this is one line naming the work rather than the shortfall.
 */
export function readinessTodo(readiness: Readiness): string | null {
  if (readiness.ready || !readiness.total) return null;
  const jobs: string[] = [];
  if (readiness.gaps.some((g) => g.kind === 'remark')) jobs.push('remarks');
  if (readiness.gaps.some((g) => g.kind === 'psychomotor' || g.kind === 'affective')) jobs.push('ratings');
  if (!jobs.length) return null;
  return jobs.length === 1
    ? `The ${jobs[0]} are not finished.`
    : 'The remarks and the ratings are not finished.';
}

/** Readiness across several classes at once, for a home screen. */
export interface ClassReadiness {
  classId: string;
  className: string;
  readiness: Readiness;
}

