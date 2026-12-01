/**
 * The demo school, for field staff showing GetSchool to schools.
 *
 * Everything here is invented and bundled with the app: no database read, no
 * storage, nothing that grows. "Greenfield Model College" is fictional and the
 * pupils are fictional; the portrait is an illustration. Results are computed
 * from the marks below by the same grading the real app uses, so positions,
 * averages and class highs are consistent, and every download carries today's
 * date and the current term.
 */

import { AFFECTIVE_TRAITS, PSYCHOMOTOR_SKILLS, SECONDARY_SCALE, bandIn } from '@/lib/grading';
import type { QuestionSet, RatingScore, ResultLine, SchoolSettings, Student, TermResult } from '@/types';

export const DEMO_SCHOOL: SchoolSettings = {
  name: 'Greenfield Model College',
  shortName: 'GMC',
  motto: 'Knowledge, Character and Service',
  logoURL: '',
  address: '14 Unity Avenue',
  city: 'Lekki',
  state: 'Lagos',
  phone: ['0800 000 0000'],
  email: 'info@greenfield.example',
  website: 'getschool.app',
  principalName: 'Mrs. Ngozi Adebayo',
  proprietorName: 'Dr. Tunde Okafor',
  established: 2009,
  gradingScale: 'secondary',
  assessmentWeights: { ca1: 10, ca2: 10, assignment: 10, exam: 70 },
};

export const DEMO_CLASS = 'JSS 2';

export const DEMO_SUBJECTS = [
  'English Language',
  'Mathematics',
  'Basic Science',
  'Basic Technology',
  'Social Studies',
  'Civic Education',
  'Christian Religious Studies',
  'Agricultural Science',
  'Home Economics',
  'Business Studies',
  'Computer Studies',
  'French',
  'Igbo Language',
  'Cultural & Creative Arts',
] as const;

/** Today's term and session, so a demo download always looks current. */
export function demoTerm(today = new Date()): { termName: string; sessionName: string } {
  const month = today.getMonth(); // 0 = January
  const year = today.getFullYear();
  /* Nigerian calendar: first term Sep–Dec, second Jan–Apr, third May–Aug. */
  const termName = month >= 8 ? 'First Term' : month <= 3 ? 'Second Term' : 'Third Term';
  const start = month >= 8 ? year : year - 1;
  return { termName, sessionName: `${start}/${start + 1}` };
}

interface Pupil {
  id: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  gender: 'Male' | 'Female';
  dateOfBirth: string;
  admissionNo: string;
  /** Rough ability, 0–1, which shapes the made-up marks. */
  strength: number;
}

export const DEMO_PUPILS: Pupil[] = [
  { id: 'demo-1', firstName: 'Chukwuemeka', middleName: 'Daniel', lastName: 'Okonkwo', gender: 'Male', dateOfBirth: '2013-03-14', admissionNo: 'GMC/2023/0153', strength: 0.86 },
  { id: 'demo-2', firstName: 'Amina', lastName: 'Bello', gender: 'Female', dateOfBirth: '2013-07-02', admissionNo: 'GMC/2023/0158', strength: 0.92 },
  { id: 'demo-3', firstName: 'Tolulope', lastName: 'Adeyemi', gender: 'Female', dateOfBirth: '2012-11-21', admissionNo: 'GMC/2023/0161', strength: 0.74 },
  { id: 'demo-4', firstName: 'Ifeanyi', lastName: 'Nwosu', gender: 'Male', dateOfBirth: '2013-01-30', admissionNo: 'GMC/2023/0164', strength: 0.63 },
  { id: 'demo-5', firstName: 'Zainab', lastName: 'Lawal', gender: 'Female', dateOfBirth: '2013-05-17', admissionNo: 'GMC/2023/0170', strength: 0.8 },
  { id: 'demo-6', firstName: 'David', lastName: 'Etim', gender: 'Male', dateOfBirth: '2012-09-08', admissionNo: 'GMC/2023/0172', strength: 0.55 },
];

/** A fixed pseudo-random number per pupil and subject, so marks never change between visits. */
function noise(a: number, b: number): number {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function marksFor(pupil: number, subject: number, strength: number) {
  const f = (salt: number, max: number) =>
    Math.max(Math.round(max * 0.3), Math.min(max, Math.round(max * (strength - 0.12 + noise(pupil + salt, subject) * 0.3))));
  return { ca1: f(1, 10), ca2: f(2, 10), assignment: f(3, 10), exam: f(4, 70) };
}

const fullName = (p: Pupil) => [p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ');

/** Every pupil's whole term, with positions and class figures worked out. */
export function demoResults(today = new Date()): { results: TermResult[]; students: Student[] } {
  const { termName, sessionName } = demoTerm(today);

  /* Raw marks for the whole class first, so subject positions can be ranked. */
  const raw = DEMO_PUPILS.map((pupil, p) =>
    DEMO_SUBJECTS.map((_, s) => {
      const m = marksFor(p + 1, s + 1, pupil.strength);
      return { ...m, total: m.ca1 + m.ca2 + m.assignment + m.exam };
    }),
  );

  const subjectStats = DEMO_SUBJECTS.map((_, s) => {
    const totals = raw.map((row) => row[s].total);
    return {
      totals,
      average: Math.round((totals.reduce((a, b) => a + b, 0) / totals.length) * 10) / 10,
      highest: Math.max(...totals),
      lowest: Math.min(...totals),
    };
  });

  const averages = raw.map((row) => row.reduce((sum, r) => sum + r.total, 0) / row.length);
  const rankOf = (value: number, all: number[]) => all.filter((v) => v > value).length + 1;
  const classAverage = Math.round((averages.reduce((a, b) => a + b, 0) / averages.length) * 10) / 10;

  const students: Student[] = DEMO_PUPILS.map((pupil) => ({
    id: pupil.id,
    admissionNo: pupil.admissionNo,
    firstName: pupil.firstName,
    middleName: pupil.middleName,
    lastName: pupil.lastName,
    gender: pupil.gender,
    dateOfBirth: pupil.dateOfBirth,
    classId: 'demo-jss2',
    className: DEMO_CLASS,
    section: 'Junior' as Student['section'],
    parentIds: [],
    guardianName: `Mr. & Mrs. ${pupil.lastName}`,
    bloodGroup: 'O+',
    admittedOn: '2023-09-11',
    status: 'active',
  }));

  const results: TermResult[] = DEMO_PUPILS.map((pupil, p) => {
    const subjects: ResultLine[] = DEMO_SUBJECTS.map((name, s) => {
      const m = raw[p][s];
      const band = bandIn(SECONDARY_SCALE, m.total);
      const stat = subjectStats[s];
      return {
        subjectId: `demo-sub-${s}`,
        subjectName: name,
        ca1: m.ca1,
        ca2: m.ca2,
        assignment: m.assignment,
        exam: m.exam,
        total: m.total,
        grade: band.grade,
        remark: band.remark,
        position: rankOf(m.total, stat.totals),
        classAverage: stat.average,
        highest: stat.highest,
        lowest: stat.lowest,
      };
    });
    const totalScore = subjects.reduce((sum, line) => sum + line.total, 0);
    const average = Math.round((totalScore / subjects.length) * 10) / 10;
    const sorted = [...subjects].sort((a, b) => b.total - a.total);
    const rating = (salt: number): RatingScore => (Math.min(5, Math.max(3, Math.round(3 + pupil.strength * 2 + (noise(p, salt) - 0.5)))) as RatingScore);

    return {
      id: `demo-result-${pupil.id}`,
      termId: 'demo-term',
      termName,
      sessionName,
      studentId: pupil.id,
      studentName: fullName(pupil),
      admissionNo: pupil.admissionNo,
      classId: 'demo-jss2',
      className: DEMO_CLASS,
      subjects,
      totalScore,
      subjectCount: subjects.length,
      average,
      position: rankOf(averages[p], averages),
      classSize: DEMO_PUPILS.length,
      classAverage,
      classHighest: Math.round(Math.max(...averages) * 10) / 10,
      classLowest: Math.round(Math.min(...averages) * 10) / 10,
      bestSubject: sorted[0].subjectName,
      leastSubject: sorted[sorted.length - 1].subjectName,
      attendance: { present: 58 - p, absent: 2 + p, daysOpen: 60 },
      affective: Object.fromEntries(AFFECTIVE_TRAITS.map((t, i) => [t, rating(i + 10)])),
      psychomotor: Object.fromEntries(PSYCHOMOTOR_SKILLS.map((t, i) => [t, rating(i + 30)])),
      teacherRemark:
        average >= 70
          ? `${pupil.firstName} is a diligent and focused learner who participates actively in class. Keep it up.`
          : average >= 55
            ? `${pupil.firstName} is making steady progress and should give more attention to weaker subjects.`
            : `${pupil.firstName} can do much better with more effort and regular revision at home.`,
      principalRemark:
        average >= 70 ? 'An excellent result. We are proud of you.' : average >= 55 ? 'A good result. Aim higher next term.' : 'Work harder next term; we believe in you.',
      status: 'published',
      publishedAt: today.toISOString(),
    } as TermResult;
  });

  return { results, students };
}

/* -------------------------------------------------------- lesson notes */

export interface DemoNote {
  id: string;
  subjectName: string;
  section: string;
  topic: string;
  subTopic: string;
  duration: string;
  periods: string;
  teacherName: string;
  body: string;
}

export const DEMO_NOTES: DemoNote[] = [
  {
    id: 'note-energy',
    subjectName: 'Basic Science',
    section: 'Junior Secondary',
    topic: 'Energy',
    subTopic: 'Forms and sources of energy',
    duration: '40 minutes',
    periods: '2 periods',
    teacherName: 'Mr. Samuel Ojo',
    body: `## Behavioural Objectives
By the end of the lesson, students should be able to:
1. Define energy and state its S.I. unit.
2. List five forms of energy.
3. Identify renewable and non-renewable sources of energy.

## Instructional Materials
- A torch with batteries
- A picture chart of the sun, wind turbine and generator
- A small ball

## Entry Behaviour
Students already know that they need food to be active, and they see electricity used at home every day.

## Lesson Content
### Meaning of Energy
Energy is the ability or capacity to do work. Its S.I. unit is the **joule (J)**. Whenever anything moves, heats up or makes light or sound, energy is being used.

### Forms of Energy
| Form | Example |
|---|---|
| Heat energy | Cooking on a stove |
| Light energy | The sun, a torch |
| Sound energy | A ringing school bell |
| Electrical energy | A fan working |
| Chemical energy | Food, batteries |
| Mechanical energy | A moving bicycle |

### Sources of Energy
Renewable sources can be replaced naturally: the sun, wind and water. Non-renewable sources get used up: petrol, diesel, coal and natural gas.

## Presentation
1. The teacher switches on a torch and asks what happened inside the battery.
2. Students name forms of energy they used on their way to school.
3. The teacher explains each form with the chart and the examples above.
4. Students group sources of energy into renewable and non-renewable.

## Evaluation
1. What is energy?
2. Mention four forms of energy.
3. Give two renewable sources of energy.

## Summary
Energy is the ability to do work, measured in joules. It exists in many forms and comes from renewable and non-renewable sources.

## Assignment
List five appliances in your home and the form of energy each one produces.`,
  },
  {
    id: 'note-fractions',
    subjectName: 'Mathematics',
    section: 'Junior Secondary',
    topic: 'Fractions',
    subTopic: 'Addition and subtraction of fractions',
    duration: '40 minutes',
    periods: '2 periods',
    teacherName: 'Mrs. Grace Eze',
    body: `## Behavioural Objectives
By the end of the lesson, students should be able to:
1. Find the L.C.M. of the denominators of two fractions.
2. Add fractions with different denominators.
3. Subtract fractions, including mixed numbers.

## Instructional Materials
- Fraction strips cut from cardboard
- An orange cut into equal parts
- Chalkboard and coloured chalk

## Entry Behaviour
Students can already find the L.C.M. of two numbers and know what a numerator and denominator are.

## Lesson Content
### Adding Fractions
To add fractions with different denominators, change them to equivalent fractions with the same denominator (the L.C.M.), then add the numerators.

Example: 1/3 + 1/4 = 4/12 + 3/12 = **7/12**

### Subtracting Fractions
Subtraction follows the same steps. Example: 5/6 − 1/4 = 10/12 − 3/12 = **7/12**

### Mixed Numbers
Change mixed numbers to improper fractions first. Example: 2 1/2 − 1 1/3 = 5/2 − 4/3 = 15/6 − 8/6 = 7/6 = **1 1/6**

## Presentation
1. The teacher shares an orange into equal parts to revise what a fraction is.
2. Students find the L.C.M. of 3 and 4, then of 6 and 4.
3. The teacher works the examples on the board, one step at a time.
4. Students solve similar sums in pairs and explain their steps.

## Evaluation
1. 2/5 + 1/3
2. 7/8 − 1/2
3. 3 1/4 − 1 2/3

## Summary
To add or subtract fractions, make the denominators the same using the L.C.M., then add or subtract the numerators and simplify.

## Assignment
Solve exercise 4B, numbers 1 to 10, in the class textbook.`,
  },
];

/* ------------------------------------------------------- a sample paper */

export function demoQuestionSet(today = new Date()): QuestionSet {
  const { termName } = demoTerm(today);
  return {
    id: 'demo-paper',
    termId: 'demo-term',
    termName,
    section: 'Junior' as QuestionSet['section'],
    subjectId: 'demo-sub-2',
    subjectName: 'Basic Science',
    topic: 'Energy',
    examTitle: `${termName} Test`,
    duration: '45 minutes',
    teacherId: 'demo',
    teacherName: 'Mr. Samuel Ojo',
    createdAt: today.toISOString(),
    updatedAt: today.toISOString(),
    status: 'approved',
    questions: [
      { kind: 'objective', text: 'Energy is defined as the ability to do', options: ['sleep', 'work', 'nothing', 'rest'], answer: 1 },
      { kind: 'objective', text: 'The S.I. unit of energy is the', options: ['watt', 'newton', 'joule', 'metre'], answer: 2 },
      { kind: 'objective', text: 'Which of these is a renewable source of energy?', options: ['Petrol', 'Coal', 'Diesel', 'The sun'], answer: 3 },
      { kind: 'objective', text: 'A ringing school bell produces mainly', options: ['sound energy', 'light energy', 'chemical energy', 'nuclear energy'], answer: 0 },
      { kind: 'objective', text: 'The energy stored in food is', options: ['heat energy', 'chemical energy', 'sound energy', 'light energy'], answer: 1 },
      { kind: 'objective', text: 'A moving bicycle has', options: ['mechanical energy', 'sound energy only', 'no energy', 'electrical energy'], answer: 0 },
      { kind: 'theory', text: 'Define energy and state its S.I. unit.', answer: 'Energy is the ability to do work. Its S.I. unit is the joule (J).', marks: 4 },
      { kind: 'theory', text: 'List four forms of energy and give one example of each.', answer: 'Heat (cooking), light (torch), sound (bell), electrical (fan), chemical (food), mechanical (moving car).', marks: 8 },
      { kind: 'theory', text: 'Differentiate between renewable and non-renewable sources of energy, with two examples of each.', answer: 'Renewable sources are replaced naturally (sun, wind); non-renewable sources get used up (petrol, coal).', marks: 8 },
    ],
  } as QuestionSet;
}

/** A file in /public, as a data URL jsPDF can draw. */
export async function publicDataUrl(path: string): Promise<string> {
  const blob = await (await fetch(path)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Could not read ${path}`));
    reader.readAsDataURL(blob);
  });
}

/**
 * Open a PDF in a new tab without the browser blocking it.
 *
 * A tab opened after an `await` counts as a pop-up on most phones and is
 * refused. So the tab is opened at the tap, blank, and pointed at the PDF
 * once it exists. Returns a function that does the pointing.
 */
export function openPdfTab(): (doc: { output: (type: 'bloburl') => URL | string }) => void {
  const tab = window.open('', '_blank');
  return (doc) => {
    const url = String(doc.output('bloburl'));
    if (tab) tab.location.href = url;
    else window.location.href = url;
  };
}
