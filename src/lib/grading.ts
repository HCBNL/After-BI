import type {
  AssessmentWeights,
  GradeBand,
  GradeGroup,
  GradingPolicy,
  RatingScore,
  ResultLine,
  SchoolSection,
  ScoreRecord,
} from '@/types';

/**
 * Assessment structure used across the school.
 * CA1 (10) + CA2 (10) + Assignment (10) + Exam (70) = 100.
 * Change here and the score-entry grid, report card and analytics all follow.
 */
export const ASSESSMENT_WEIGHTS: AssessmentWeights = {
  ca1: 10,
  ca2: 10,
  assignment: 10,
  exam: 70,
};

export const ASSESSMENT_COLUMNS = [
  { key: 'ca1', label: '1st C.A.', max: ASSESSMENT_WEIGHTS.ca1 },
  { key: 'ca2', label: '2nd C.A.', max: ASSESSMENT_WEIGHTS.ca2 },
  { key: 'assignment', label: 'Assign.', max: ASSESSMENT_WEIGHTS.assignment },
  { key: 'exam', label: 'Exam', max: ASSESSMENT_WEIGHTS.exam },
] as const;

/** WAEC-style nine-point scale, used from JSS 1 upward. */
export const SECONDARY_SCALE: GradeBand[] = [
  { min: 75, max: 100, grade: 'A1', remark: 'Excellent', tone: 'excellent' },
  { min: 70, max: 74, grade: 'B2', remark: 'Very Good', tone: 'good' },
  { min: 65, max: 69, grade: 'B3', remark: 'Good', tone: 'good' },
  { min: 60, max: 64, grade: 'C4', remark: 'Credit', tone: 'credit' },
  { min: 55, max: 59, grade: 'C5', remark: 'Credit', tone: 'credit' },
  { min: 50, max: 54, grade: 'C6', remark: 'Credit', tone: 'credit' },
  { min: 45, max: 49, grade: 'D7', remark: 'Pass', tone: 'pass' },
  { min: 40, max: 44, grade: 'E8', remark: 'Pass', tone: 'pass' },
  { min: 0, max: 39, grade: 'F9', remark: 'Fail', tone: 'fail' },
];

/** Simpler five-point scale for Nursery and Primary. */
export const PRIMARY_SCALE: GradeBand[] = [
  { min: 80, max: 100, grade: 'A', remark: 'Excellent', tone: 'excellent' },
  { min: 70, max: 79, grade: 'B', remark: 'Very Good', tone: 'good' },
  { min: 60, max: 69, grade: 'C', remark: 'Good', tone: 'credit' },
  { min: 50, max: 59, grade: 'D', remark: 'Fair', tone: 'pass' },
  { min: 40, max: 49, grade: 'E', remark: 'Poor', tone: 'pass' },
  { min: 0, max: 39, grade: 'F', remark: 'Fail', tone: 'fail' },
];

export type ScaleKind = 'secondary' | 'primary';

export function scaleFor(kind: ScaleKind): GradeBand[] {
  return kind === 'primary' ? PRIMARY_SCALE : SECONDARY_SCALE;
}

/* ------------------------------------------------------- the school's policy */

/**
 * Which half of the school a class belongs to.
 *
 * Works from the section where we have one and falls back to reading the class
 * name, because a report card carries `className` but not always `section`.
 * The name test is deliberately generous — schools write "JSS 1", "J.S.S.1",
 * "Junior Secondary 1" and "Basic 7" for the same year group.
 */
export function gradeGroupOf(input: { section?: SchoolSection; className?: string }): GradeGroup {
  if (input.section) {
    return input.section === 'Junior' || input.section === 'Secondary' ? 'secondary' : 'primary';
  }
  const name = (input.className ?? '').toLowerCase();
  if (/\b(jss?|sss?|j\.s\.s|s\.s\.s|junior|senior|secondary)\b/.test(name)) return 'secondary';
  if (/\bbasic\s*(7|8|9)\b/.test(name)) return 'secondary';
  return 'primary';
}

/**
 * The policy in force, with the gaps filled.
 *
 * One place decides what an unset school does, so no two screens can disagree:
 * the scale falls back to the legacy single `gradingScale` field, and position
 * defaults to **shown**, because that is how every existing school's report
 * cards already read and silently removing a line they have been printing for
 * years would be the wrong surprise.
 */
export function gradingPolicy(settings: {
  grading?: GradingPolicy;
  gradingScale?: ScaleKind;
}): GradingPolicy {
  const legacy: ScaleKind = settings.gradingScale ?? 'secondary';
  return {
    primary: settings.grading?.primary ?? { scale: 'primary', showOverallPosition: true },
    secondary: settings.grading?.secondary ?? { scale: legacy, showOverallPosition: true },
  };
}

/**
 * The bands to use for one class, given the school's policy.
 *
 * A school's own ladder wins over the built-in one. There is no national
 * primary scale in Nigeria — A is 80 in one school's handbook and 70 in the
 * next — so the built-ins are a default, not a rule. Sorted high to low on the
 * way out so a hand-edited ladder still prints in the order a person expects.
 */
export function scaleForClass(
  settings: { grading?: GradingPolicy; gradingScale?: ScaleKind },
  klass: { section?: SchoolSection; className?: string },
): GradeBand[] {
  const half = gradingPolicy(settings)[gradeGroupOf(klass)];
  const custom = half.bands?.filter((b) => typeof b?.min === 'number' && typeof b?.max === 'number');
  return custom?.length ? [...custom].sort((a, b) => b.min - a.min) : scaleFor(half.scale);
}

/** The band one mark falls into, against a resolved ladder. */
export function bandIn(scale: GradeBand[], total: number): GradeBand {
  return (
    scale.find((b) => total >= b.min && total <= b.max) ??
    // A mark outside every band is a data fault. Returning the lowest band
    // keeps a grade cell on the sheet rather than printing a blank one.
    scale[scale.length - 1]
  );
}

/** Whether a FAMILY may see the overall class position for one class. */
export function showsOverallPosition(
  settings: { grading?: GradingPolicy; gradingScale?: ScaleKind },
  klass: { section?: SchoolSection; className?: string },
): boolean {
  return gradingPolicy(settings)[gradeGroupOf(klass)].showOverallPosition;
}

/** Total is the plain sum of the four assessment columns. */
export function computeTotal(
  s: Pick<ScoreRecord, 'ca1' | 'ca2' | 'assignment' | 'exam'>,
): number | null {
  const parts = [s.ca1, s.ca2, s.assignment, s.exam];
  if (parts.every((p) => p === null || p === undefined)) return null;
  return parts.reduce<number>((sum, p) => sum + (p ?? 0), 0);
}

/** Clamp a typed score to its column maximum; blank stays blank. */
export function clampScore(raw: string, max: number): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const n = Number(trimmed);
  if (Number.isNaN(n)) return null;
  return Math.max(0, Math.min(max, Math.round(n * 10) / 10));
}

/**
 * Competition ranking (1, 2, 2, 4) over any list keyed by a numeric field.
 * Returns a map of id → position.
 */
export function rankBy<T>(
  rows: T[],
  getId: (row: T) => string,
  getValue: (row: T) => number,
): Record<string, number> {
  const sorted = [...rows].sort((a, b) => getValue(b) - getValue(a));
  const positions: Record<string, number> = {};
  let lastValue = Number.NaN;
  let lastPosition = 0;

  sorted.forEach((row, index) => {
    const value = getValue(row);
    const position = value === lastValue ? lastPosition : index + 1;
    positions[getId(row)] = position;
    lastValue = value;
    lastPosition = position;
  });

  return positions;
}

/** 1 → 1st, 2 → 2nd, 3 → 3rd, 11 → 11th … */
export function ordinal(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '-';
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function average(values: number[]): number {
  if (values.length === 0) return 0;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100;
}

/** Summary statistics for one subject across a class. */
export function subjectStats(totals: number[]) {
  const clean = totals.filter((t) => Number.isFinite(t));
  if (clean.length === 0) return { average: 0, highest: 0, lowest: 0 };
  return {
    average: average(clean),
    highest: Math.max(...clean),
    lowest: Math.min(...clean),
  };
}

/**
 * Fills in position / class-average / highest / lowest across a whole class.
 *
 * `scale` matters: a Primary 4 report card graded on the WAEC nine-point scale
 * showed a child "C4" above a key that only listed A to F. Nursery and Primary
 * use the five-point scale, and the caller knows which section it is holding.
 */
/**
 * Compile one child's subject lines.
 *
 * `scale` is a LADDER, not the name of one. It used to be a `ScaleKind`, which
 * meant a school that had edited its own mark boundaries got those boundaries
 * on every screen — because the screens resolve the ladder — and the built-in
 * ones baked into the compiled result. The card and the app then disagreed
 * about the same child's grade, and the card is the one the parent keeps.
 */
export function buildResultLines(
  studentId: string,
  classScores: ScoreRecord[],
  scale: GradeBand[] = SECONDARY_SCALE,
): ResultLine[] {
  const bySubject = new Map<string, ScoreRecord[]>();
  for (const score of classScores) {
    const list = bySubject.get(score.subjectId) ?? [];
    list.push(score);
    bySubject.set(score.subjectId, list);
  }

  const lines: ResultLine[] = [];

  for (const [subjectId, rows] of bySubject) {
    const mine = rows.find((r) => r.studentId === studentId);
    if (!mine) continue;

    const totals = rows.map((r) => computeTotal(r) ?? 0);
    const stats = subjectStats(totals);
    const positions = rankBy(rows, (r) => r.studentId, (r) => computeTotal(r) ?? 0);
    const total = computeTotal(mine) ?? 0;

    lines.push({
      subjectId,
      subjectName: mine.subjectName,
      ca1: mine.ca1 ?? 0,
      ca2: mine.ca2 ?? 0,
      assignment: mine.assignment ?? 0,
      exam: mine.exam ?? 0,
      total,
      grade: bandIn(scale, total).grade,
      remark: bandIn(scale, total).remark,
      position: positions[studentId] ?? 0,
      classAverage: stats.average,
      highest: stats.highest,
      lowest: stats.lowest,
    });
  }

  return lines.sort((a, b) => a.subjectName.localeCompare(b.subjectName));
}

/* ------------------------------------------------- behaviour & skills ---- */

export const AFFECTIVE_TRAITS = [
  'Punctuality',
  'Attentiveness',
  'Neatness',
  'Politeness',
  'Honesty',
  'Relationship with others',
  'Self-control',
  'Attitude to work',
] as const;

export const PSYCHOMOTOR_SKILLS = [
  'Handwriting',
  'Verbal fluency',
  'Games & Sports',
  'Handling of tools',
  'Musical skills',
  'Drawing & Painting',
] as const;

export const RATING_LABEL: Record<RatingScore, string> = {
  5: 'Excellent',
  4: 'Very Good',
  3: 'Good',
  2: 'Fair',
  1: 'Needs work',
};

/* --------------------------------------------------- automatic remarks --- */
