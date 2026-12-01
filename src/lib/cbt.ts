/**
 * CBT — the parts that are arithmetic rather than data access.
 *
 * Reads and writes live in `db.ts` with everything else. What is here is what a
 * screen needs to decide something about a sitting it already holds: is it
 * open right now, what does this pupil's row on the score sheet say, what is
 * the address the lab computers open.
 *
 * HOW THE PIECES FIT
 *
 *   office      opens a sitting from an APPROVED question set    (db.openSitting)
 *               → one 4-digit PIN per pupil on the roll, printed as slips
 *   pupil       /exam/{schoolId} → admission number + PIN        (api/exam.ts)
 *               → a sitting token good for that exam, that class, that window
 *               → answers save as they go; objectives mark themselves
 *   teacher     marks theory on screen; prints the score sheet in broadsheet
 *               order and types it into the score grid by hand
 *   nightly     attempts older than closesAt + 30 days are deleted and one
 *               summary row is kept on the sitting          (functions/index.js)
 */

import type { ExamAttempt, ExamSitting, Question } from '@/types';
import { broadsheetName, sortForBroadsheet } from './rosterOrder';

/** How long after a sitting closes its attempts are kept. */
export const PURGE_AFTER_DAYS = 30;

/** Wrong PINs before a pupil's sign-in is locked. Mirrored in `api/exam.ts`. */
export const MAX_PIN_TRIES = 5;

/**
 * An admission number as a sign-in is matched on it.
 *
 * MIRRORED IN `api/exam.ts` (`admissionKey`) — the office writes this onto the
 * PIN record and the server matches what the pupil typed with its own copy, so
 * the two must never differ. `npm run check:cbt` compares them.
 */
export function admissionKey(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Four digits per pupil, no two alike in the same sitting.
 *
 * `crypto.getRandomValues`, not `Math.random`: a PIN is the only thing between
 * one pupil and another pupil's paper. Distinct within the sitting so that a
 * pupil who mistypes their admission number cannot land on a classmate's
 * record by also having typed that classmate's PIN. Avoids the few codes a
 * child would guess first.
 */
const WEAK = new Set(['0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '1234', '4321', '0123', '9876', '1212', '2580']);

export function generatePins(count: number, taken: Iterable<string> = []): string[] {
  const used = new Set(taken);
  const out: string[] = [];
  const buffer = new Uint32Array(1);
  let guard = 0;
  while (out.length < count) {
    if (++guard > count * 200) throw new Error('Could not find enough distinct PINs.');
    crypto.getRandomValues(buffer);
    const pin = String(buffer[0] % 10000).padStart(4, '0');
    if (WEAK.has(pin) || used.has(pin)) continue;
    used.add(pin);
    out.push(pin);
  }
  return out;
}

/** Counts and marks for a paper. */
export function paperShape(questions: Question[]) {
  const objectives = questions.filter((q) => q.kind === 'objective');
  const theory = questions.filter((q): q is Extract<Question, { kind: 'theory' }> => q.kind === 'theory');
  return {
    objectiveCount: objectives.length,
    theoryCount: theory.length,
    objectiveMarks: objectives.length,
    theoryMarks: theory.reduce((sum, q) => sum + (Number(q.marks) || 0), 0),
  };
}

export function totalMarks(sitting: Pick<ExamSitting, 'objectiveMarks' | 'theoryMarks'>): number {
  return sitting.objectiveMarks + sitting.theoryMarks;
}

export function addDays(iso: string, days: number): string {
  return new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();
}

/**
 * Where a sitting is, right now, in words a head teacher uses.
 *
 * `status` is the office's decision; the window is the clock. Both have to say
 * yes before a pupil gets in, and this is the one place that combines them.
 */
export type SittingPhase = 'upcoming' | 'live' | 'ended' | 'closed' | 'purged';

export function sittingPhase(sitting: Pick<ExamSitting, 'status' | 'opensAt' | 'closesAt'>, now = Date.now()): SittingPhase {
  if (sitting.status === 'purged') return 'purged';
  if (sitting.status === 'closed') return 'closed';
  if (now < Date.parse(sitting.opensAt)) return 'upcoming';
  if (now >= Date.parse(sitting.closesAt)) return 'ended';
  return 'live';
}

export const PHASE_LABEL: Record<SittingPhase, string> = {
  upcoming: 'Not open yet',
  live: 'Open now',
  ended: 'Time over',
  closed: 'Closed',
  purged: 'Archived',
};

export const PHASE_TONE: Record<SittingPhase, 'info' | 'good' | 'neutral' | 'warning'> = {
  upcoming: 'info',
  live: 'good',
  ended: 'neutral',
  closed: 'neutral',
  purged: 'neutral',
};

/** The one address the lab computers open. The pupil never needs to know which exam. */
export function examUrl(schoolId: string, origin = typeof window !== 'undefined' ? window.location.origin : ''): string {
  return `${origin}/exam/${encodeURIComponent(schoolId)}`;
}

/* ------------------------------------------------------- an attempt's row */

export type AttemptState = 'not-started' | 'in-progress' | 'submitted' | 'timed-out';

export function attemptState(attempt: ExamAttempt | undefined, now = Date.now()): AttemptState {
  if (!attempt) return 'not-started';
  if (attempt.submittedAt) return attempt.autoSubmitted ? 'timed-out' : 'submitted';
  if (now > Date.parse(attempt.deadline)) return 'timed-out';
  return 'in-progress';
}

export const ATTEMPT_LABEL: Record<AttemptState, string> = {
  'not-started': 'Not started',
  'in-progress': 'Writing',
  submitted: 'Submitted',
  'timed-out': 'Time ran out',
};

/** Theory questions in this paper, with their position in it. */
export function theoryItems(paper: Question[]): { index: number; question: Extract<Question, { kind: 'theory' }> }[] {
  return paper
    .map((question, index) => ({ index, question }))
    .filter((row): row is { index: number; question: Extract<Question, { kind: 'theory' }> } => row.question.kind === 'theory');
}

/** Theory questions this attempt has an answer to that nobody has marked yet. */
export function unmarkedTheory(attempt: ExamAttempt, paper: Question[]): number {
  return theoryItems(paper).filter(({ index }) => {
    const answered = typeof attempt.answers?.[index] === 'string' && String(attempt.answers[index]).trim() !== '';
    const marked = attempt.theoryMarks && typeof attempt.theoryMarks[index] === 'number';
    return answered && !marked;
  }).length;
}

/**
 * What goes in the Score column.
 *
 * Objectives plus whatever theory has been marked. A blank theory answer is
 * worth nothing and needs no marking, so it does not hold a pupil's total up.
 * `pending` says theory is answered but not yet marked — the sheet flags it
 * rather than printing a total the teacher will later have to cross out.
 */
export function attemptTotal(attempt: ExamAttempt, paper: Question[] | undefined): { total: number; pending: number } {
  const theory = Object.values(attempt.theoryMarks ?? {}).reduce((sum, mark) => sum + (Number(mark) || 0), 0);
  return {
    total: (attempt.score ?? 0) + theory,
    pending: paper ? unmarkedTheory(attempt, paper) : 0,
  };
}

/** Rescale a mark to another total, for a teacher who enters the exam out of 60. */
export function scaled(mark: number, outOf: number, to: number): number {
  if (!outOf) return 0;
  return Math.round((mark / outOf) * to * 10) / 10;
}

/* ---------------------------------------------------------- score sheet */

export interface ScoreSheetLine {
  studentId: string;
  admissionNo: string;
  name: string;
  attempt?: ExamAttempt;
  /** null = did not sit. */
  total: number | null;
  pending: number;
  /** What the Score column prints. */
  printed: string;
}

/**
 * The score sheet, row by row.
 *
 * `roster` is the class as the score-entry grid loads it — `listStudents({
 * classId })` — and the rows come out in the grid's order, including every
 * child who did not sit, so the teacher's eye and the grid's cursor move down
 * together. Anybody who sat but has since left the class goes in `extra`,
 * printed apart, because slotting them in would put a row on the sheet the
 * grid does not have.
 */
export function buildScoreSheet(
  roster: { id: string; admissionNo: string; firstName: string; lastName: string }[],
  attempts: ExamAttempt[],
  paper: Question[] | undefined,
  outOf: number,
  scaleTo?: number,
): { rows: ScoreSheetLine[]; extra: ScoreSheetLine[]; anyPending: boolean } {
  const byStudent = new Map(attempts.map((a) => [a.studentId, a]));
  const line = (studentId: string, admissionNo: string, name: string, attempt?: ExamAttempt): ScoreSheetLine => {
    if (!attempt) return { studentId, admissionNo, name, total: null, pending: 0, printed: 'ABS' };
    const { total, pending } = attemptTotal(attempt, paper);
    const shown = scaleTo ? scaled(total, outOf, scaleTo) : total;
    return { studentId, admissionNo, name, attempt, total, pending, printed: `${shown}${pending ? '*' : ''}` };
  };

  const onRoll = new Set(roster.map((s) => s.id));
  const rows = sortForBroadsheet(roster).map((s) =>
    line(s.id, s.admissionNo, broadsheetName(s), byStudent.get(s.id)),
  );
  const extra = attempts
    .filter((a) => !onRoll.has(a.studentId))
    .sort((a, b) => a.studentName.localeCompare(b.studentName))
    .map((a) => line(a.studentId, a.admissionNo, a.studentName, a));

  return { rows, extra, anyPending: [...rows, ...extra].some((r) => r.pending > 0) };
}

/** `datetime-local` wants `YYYY-MM-DDTHH:mm` in local time. */
export function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
