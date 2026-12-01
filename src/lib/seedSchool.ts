/**
 * Creating a school, from a browser.
 *
 * This is `scripts/setup-school.mjs` moved into the app, and the move is the
 * whole point: that script needs Node, a terminal and a downloaded service
 * account key. A proprietor setting up their platform has none of those, and
 * "install Node first" is where most people stop. Everything here runs with the
 * signed-in owner's own credentials, so `firestore.rules` is what authorises it
 * rather than an admin key that bypasses the rules entirely.
 *
 * WHAT IT WRITES — 73-odd documents, all structure, no people:
 *
 *   schools/{id}                    the tenant record the platform reads
 *   schools/{id}/classes/{id}       one per year group
 *   schools/{id}/subjects/{id}      the subject list
 *   schools/{id}/settings/school    name, address, grading, everything editable
 *   schools/{id}/stats/school       the counters the dashboard reads
 *
 * NO SESSION AND NO TERMS. This used to write one session and three terms,
 * with the term dates read from `school-setup.json` — dates typed into a file
 * in 2025 and compiled into the build. Every school created after that opened
 * on "First Term, 15 Sept to 12 Dec 2025", wearing a CURRENT badge, under a
 * heading naming whatever session the owner had picked. The dates and the
 * heading disagreed because nothing connected them, and the badge was on the
 * first term in an array rather than on the term the school was actually in.
 *
 * A calendar is the one thing only the school knows. It is set once, by the
 * office, in Settings → Term, and until it is the portal says so plainly
 * rather than inventing a year.
 *
 * No students, no staff, no marks either. Those are created inside the school.
 *
 * SAFE TO RE-RUN. Every write is a merge on a fixed document id, so correcting
 * a term's dates and running it again fixes that term rather than creating a
 * second one. Nothing is ever deleted.
 */

import { collection, doc, getDocs, writeBatch } from 'firebase/firestore';
import { requireDb } from './firebase';
import template from '../../school-setup.json';
import type { SchoolSection } from '@/types';
import { curriculumById, curriculumFor, DEFAULT_COUNTRY } from './curricula';


/** Nursery first, Secondary last — the order a school list reads in. */
const SECTION_ORDER: SchoolSection[] = ['Toddler', 'Nursery', 'Grade', 'Junior', 'Secondary'];

/** Firestore commits at most 500 writes per batch; 400 leaves room to breathe. */
const BATCH_SIZE = 400;

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

export interface NewSchool {
  /** Document id and url slug. Lowercase, letters, digits and hyphens. */
  id: string;
  name: string;
  shortName?: string;
  address?: string;
  phone?: string;
  email?: string;
  motto?: string;

  /**
   * Which parts of the school actually exist.
   *
   * This used to be nobody's decision: every school seeded all fourteen levels
   * from the template, so a nursery-and-primary school opened its Classes
   * screen to JSS 1A through SSS 3B and its staff onboarding form to
   * thirty-eight class chips, most of them for year groups it does not teach.
   * The office cannot delete them and the shape of the school is wrong from
   * the first minute.
   *
   * Empty means all four, so an existing caller that has not been updated
   * still behaves as it did.
   */
  sections?: SchoolSection[];

  /**
   * Where the school is, as an ISO country code.
   *
   * It decides which class ladder and which subjects the school is seeded
   * with — a school in Ghana opens on Basic 1 to Basic 9 and SHS, one in
   * Senegal on CI to CM2 and 6ème to Terminale. Absent means Nigeria, which
   * is what every school created before this existed already has, so the
   * default is also the migration.
   */
  countryCode?: string;

  /**
   * The state, region or county inside that country, from `lib/places.ts`.
   *
   * Chosen from a list rather than typed, for the reason set out at the top
   * of that file: a place that is spelled six ways cannot be counted.
   */
  division?: string;

  /**
   * Which curriculum, where the country runs more than one.
   *
   * Cameroon is the clear case: a school there teaches the Anglophone or the
   * Francophone subsystem, and nothing but asking can tell which. Absent
   * means the country's first listed curriculum.
   */
  curriculumId?: string;
}

export interface SeedResult {
  schoolId: string;
  documents: number;
}

interface Op {
  path: string[];
  data: Record<string, unknown>;
}

/* -------------------------------------------------------------- the plan */

/**
 * What would be written, without writing it.
 *
 * Split out from the commit so the screen can say "this will create 73
 * documents" before anybody presses anything, and so this file can be reasoned
 * about without a database in front of you.
 */
export function planSchool(input: NewSchool): Op[] {
  /*
   * THE CLASSES AND SUBJECTS COME FROM THE COUNTRY, NOT FROM THE FILE.
   *
   * They used to be read straight out of `school-setup.json`, which is the
   * Nigerian NERDC ladder — so a school in Accra was created with JSS 1 and
   * Yoruba Language on its first screen, and the proprietor's first act was
   * to delete seventeen classes and thirty subjects.
   *
   * `curriculumFor` always returns something: an unknown country falls back
   * to Nigeria's, which is exactly what every existing school already has.
   * The JSON file is still the source of `settings`, which is country-
   * independent.
   */
  const curriculum = curriculumFor(input.countryCode, input.curriculumId);
  const classes = curriculum.classes;
  const subjects = curriculum.subjects;
  const { settings } = template as unknown as { settings: Record<string, unknown> };

  const id = input.id;
  const ops: Op[] = [];
  const put = (collection: string, docId: string, data: Record<string, unknown>) =>
    ops.push({ path: ['schools', id, collection, docId], data });

  const now = new Date().toISOString();

  /*
   * NO CALENDAR IS WRITTEN HERE.
   *
   * See the note at the top of this file. The school's own office creates its
   * session and its terms in Settings → Term, with real dates, and marks one
   * term current deliberately. Until it does, `currentTerm` is null and the
   * portal says the calendar has not been set up — which is true, and is a
   * better thing for a head teacher to read than a term from another year.
   */

  /* the classes ------------------------------------------------------- */
  /*
   * Only the sections this school actually runs, one class per year group.
   *
   * It used to be a year group times however many arms the proprietor asked
   * for, which meant a full secondary school was seeded with fifty-six class
   * documents before it had a single pupil. `levelOrder` is taken from the
   * template's own ordering rather than the filtered index, so a primary-only
   * school still sorts Primary 1 before Primary 6 and a school that adds a
   * secondary section later slots in after them rather than in front.
   */
  const wanted = new Set<string>(input.sections?.length ? input.sections : SECTION_ORDER);

  classes.forEach((entry, order) => {
    if (!wanted.has(entry.section)) return;

    const classId = `cls-${slugify(entry.level)}`;
    put('classes', classId, {
      id: classId,
      level: entry.level,
      name: entry.level,
      section: entry.section,
      // Ordering across the whole school, so a class list reads Nursery first
      // and SSS 3 last without anyone sorting strings.
      levelOrder: order + 1,
      /* One number for every year group. The office sets a class's real
         capacity on the Classes screen; a curriculum does not know it. */
      capacity: 40,
      studentCount: 0,
    });
  });

  /* the subjects ------------------------------------------------------ */
  /*
   * A subject is seeded only if it is taught in a section this school runs.
   * Seeding Further Mathematics into a nursery is the same mistake as seeding
   * SSS 3 into it, one screen further along.
   */
  for (const subject of subjects) {
    if (!subject.sections.some((section) => wanted.has(section))) continue;

    const subjectId = `sub-${subject.code.toLowerCase()}`;
    put('subjects', subjectId, {
      id: subjectId,
      name: subject.name,
      code: subject.code,
      category: subject.category,
      // Trimmed to what this school teaches, so the subject list on a class
      // does not offer sections that do not exist here.
      sections: subject.sections.filter((section) => wanted.has(section)),
      ...(subject.streams ? { streams: subject.streams } : {}),
    });
  }

  /* settings and counters --------------------------------------------- */
  put('settings', 'school', {
    ...settings,
    name: input.name,
    shortName: input.shortName || input.name,
    /*
     * Stored so everything downstream knows the shape of this school.
     *
     * Adding a secondary section later has to use the same ladder the school
     * was created with, or a Ghanaian school ends up with Basic 1–9 and then
     * SS 1–3 bolted on from the Nigerian template.
     */
    countryCode: input.countryCode || DEFAULT_COUNTRY,
    ...(input.division ? { state: input.division } : {}),
    curriculumId: curriculum.id,
    ...(input.address ? { address: input.address } : {}),
    ...(input.phone ? { phone: input.phone } : {}),
    ...(input.email ? { email: input.email } : {}),
    ...(input.motto ? { motto: input.motto } : {}),
    logoURL: '',
  });

  /*
   * The public card.
   *
   * The only document in a school's subtree an unauthenticated visitor may
   * read, and the reason `/apply?school=…` can say which school's form it is.
   * `saveSettings()` keeps it in step from here on; it is seeded now so the
   * link works before anybody has opened the Settings screen.
   */
  put('settings', 'public', {
    name: input.name,
    shortName: input.shortName || input.name,
    ...(input.motto ? { motto: input.motto } : {}),
    logoURL: '',
  });

  put('stats', 'school', { students: 0, teachers: 0, updatedAt: now });

  /* the tenant record -------------------------------------------------- */
  /*
   * Deliberately thin: only what the platform needs to know about this school
   * before anybody signs in. Everything else — crest, colours, term dates —
   * lives in `settings/school` above, inside the school's own subtree.
   *
   * Written last on purpose, and the reason is about failure rather than
   * ordering. This is the document the owner's school list reads, so putting
   * it at the end means a run that dies part way leaves a school that has not
   * appeared yet rather than one that appears and is empty. Within a single
   * batch it makes no difference — a batch is atomic, all or nothing — so it
   * only earns its keep once a school is big enough to need a second batch.
   */
  ops.push({
    path: ['schools', id],
    data: {
      id,
      name: input.name,
      slug: id,
      status: 'trial',
      createdAt: now,
      aiCredits: 200,
      aiCreditsPerPeriod: 200,
      /* Copied up from the form so the owner's list can group by place
         without reading into every school's subtree. See `SchoolTenant`. */
      countryCode: input.countryCode || DEFAULT_COUNTRY,
      ...(input.division ? { division: input.division } : {}),
    },
  });

  return ops;
}

/** How many documents `createSchool` will write, for the confirmation line. */
export function countSchoolDocuments(input: NewSchool): number {
  return planSchool(input).length;
}

/* -------------------------------------------- adding a section afterwards */

/**
 * Every section the product knows about, in the order a school list reads in.
 *
 * Exported so the owner's console can offer the ones a school is not running
 * yet without hard-coding the list a second time.
 */
export const ALL_SECTIONS: SchoolSection[] = SECTION_ORDER;

/** What a section is called when it is being offered to somebody. */
export const SECTION_NAME: Record<SchoolSection, string> = {
  Toddler: 'Toddler / crèche',
  Nursery: 'Nursery',
  Grade: 'Primary',
  Junior: 'Junior secondary',
  Secondary: 'Senior secondary',
};

export interface SectionPlan {
  /** Year groups that would be created, in order. */
  classes: string[];
  /** Subjects that do not exist here yet and would be created. */
  newSubjects: string[];
  /** Subjects already here that would start being offered to the new section. */
  widenedSubjects: string[];
}

/**
 * What adding a section to a school would do, without doing it.
 *
 * WHY A SCHOOL GROWS
 *
 * A school signs up running nursery and primary, and two years later opens a
 * JSS 1. Until now there was nothing anybody could do about that: the
 * sections are chosen once, when the school is created, and `planSchool`
 * writes only the year groups and subjects that belong to them. The office
 * can add one class by hand on the Classes screen, but not the subjects that
 * come with a secondary section, and not the grading scale that follows from
 * it — so the school ends up with a JSS 1 that is offered Letter Work and
 * Rhymes and marked on the primary scale.
 *
 * The decision belongs with the platform, not the school: it is the thing a
 * proprietor rings up and asks for, and it changes what the school is paying
 * for. So it sits in the owner's console beside the plan and the fee.
 *
 * WHAT IT TOUCHES, AND WHAT IT LEAVES ALONE
 *
 * Classes it does not have, and subjects. Nothing else. It never writes a
 * class that already exists — a school that renamed JSS 1 to "Year 7" keeps
 * its name — and it never narrows a subject: a subject already taught here
 * has the new section ADDED to its list, so adding Junior to a primary school
 * leaves Mathematics taught in both rather than moving it.
 *
 * Pupils, marks, staff, terms and settings are untouched. Running it twice
 * does nothing the second time.
 */
export function planSections(
  sections: SchoolSection[],
  existing: { classes: { id: string; section: string }[]; subjects: { id: string; sections?: string[] }[] },
  /*
   * The school's own curriculum, so a growing school grows in its own
   * ladder. Without it a Ghanaian primary school adding a secondary section
   * is handed SS 1 to SS 3 from the Nigerian template, which is the bug this
   * whole layer exists to stop. Absent means Nigeria's, which is correct for
   * every school created before the curriculum was recorded.
   */
  curriculumId?: string,
): SectionPlan {
  const curriculum = curriculumById(curriculumId);
  const classes = curriculum.classes;
  const subjects = curriculum.subjects;

  const adding = new Set<string>(sections);
  const have = new Set(existing.classes.map((c) => c.id));
  const haveSubject = new Map(existing.subjects.map((s) => [s.id, s]));

  const plan: SectionPlan = { classes: [], newSubjects: [], widenedSubjects: [] };

  for (const entry of classes) {
    if (!adding.has(entry.section)) continue;
    if (have.has(`cls-${slugify(entry.level)}`)) continue;
    plan.classes.push(entry.level);
  }

  for (const subject of subjects) {
    if (!subject.sections.some((s) => adding.has(s))) continue;
    const id = `sub-${subject.code.toLowerCase()}`;
    const current = haveSubject.get(id);
    if (!current) {
      plan.newSubjects.push(subject.name);
      continue;
    }
    /* Already here — does it need to start covering the new section? */
    const covered = new Set(current.sections ?? []);
    if (subject.sections.some((s) => adding.has(s) && !covered.has(s))) {
      plan.widenedSubjects.push(subject.name);
    }
  }

  return plan;
}

export interface SectionResult {
  classesAdded: number;
  subjectsAdded: number;
  subjectsWidened: number;
}

/**
 * Add one or more sections to a school that is already running.
 *
 * See `planSections` above for what it touches. The writes are merges, and
 * every one of them is skipped if it would change nothing, so this is safe to
 * run again on a school somebody has already upgraded.
 */
export async function addSections(
  schoolId: string,
  sections: SchoolSection[],
  /** The school's curriculum. See the note on `planSections`. */
  curriculumId?: string,
): Promise<SectionResult> {
  const db = requireDb();
  const id = schoolId.trim();
  if (!id) throw new Error('No school was named.');
  if (!sections.length) throw new Error('Choose at least one section to add.');

  const curriculum = curriculumById(curriculumId);
  const classes = curriculum.classes;
  const subjects = curriculum.subjects;

  const [classSnap, subjectSnap] = await Promise.all([
    getDocs(collection(db, 'schools', id, 'classes')),
    getDocs(collection(db, 'schools', id, 'subjects')),
  ]);

  const have = new Set(classSnap.docs.map((d) => d.id));
  const haveSubject = new Map(
    subjectSnap.docs.map((d) => [d.id, d.data() as { sections?: string[] }]),
  );

  /*
   * Which sections this school ends up running.
   *
   * The union of what it already has and what is being added, because a new
   * subject document's `sections` has to cover the whole school, not only the
   * part being switched on. Seeding Mathematics into a primary school that is
   * gaining a junior section with `sections: ['Junior']` would take it away
   * from Primary 1.
   */
  const running = new Set<string>([
    ...classSnap.docs.map((d) => (d.data() as { section?: string }).section ?? ''),
    ...sections,
  ]);
  const adding = new Set<string>(sections);

  const ops: Op[] = [];

  classes.forEach((entry, order) => {
    if (!adding.has(entry.section)) return;
    const classId = `cls-${slugify(entry.level)}`;
    if (have.has(classId)) return;
    ops.push({
      path: ['schools', id, 'classes', classId],
      data: {
        id: classId,
        level: entry.level,
        name: entry.level,
        section: entry.section,
        /*
          From the template's own ordering, exactly as `planSchool` does it,
          so a secondary section added later sorts after the primary years
          rather than in front of them.
        */
        levelOrder: order + 1,
        capacity: 40,
        studentCount: 0,
      },
    });
  });

  for (const subject of subjects) {
    if (!subject.sections.some((s) => adding.has(s))) continue;

    const subjectId = `sub-${subject.code.toLowerCase()}`;
    const current = haveSubject.get(subjectId);
    const wanted = subject.sections.filter((s) => running.has(s));

    if (!current) {
      ops.push({
        path: ['schools', id, 'subjects', subjectId],
        data: {
          id: subjectId,
          name: subject.name,
          code: subject.code,
          category: subject.category,
          sections: wanted,
          ...(subject.streams ? { streams: subject.streams } : {}),
        },
      });
      continue;
    }

    /*
     * Widen, never replace.
     *
     * The school may have edited this subject — renamed it, or narrowed it to
     * the classes that really take it. Writing the template's list back over
     * that would undo their work, so only the missing sections are added and
     * the name and category are left exactly as the school has them.
     */
    const merged = [...new Set([...(current.sections ?? []), ...wanted])];
    if (merged.length === (current.sections ?? []).length) continue;
    ops.push({ path: ['schools', id, 'subjects', subjectId], data: { sections: merged } });
  }

  const classesAdded = ops.filter((op) => op.path[2] === 'classes').length;
  const subjectOps = ops.filter((op) => op.path[2] === 'subjects');
  const subjectsAdded = subjectOps.filter((op) => 'name' in op.data).length;

  for (let i = 0; i < ops.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + BATCH_SIZE)) {
      batch.set(doc(db, op.path[0], ...op.path.slice(1)), op.data, { merge: true });
    }
    await batch.commit();
  }

  return {
    classesAdded,
    subjectsAdded,
    subjectsWidened: subjectOps.length - subjectsAdded,
  };
}

/* ------------------------------------------------------------- the write */

export async function createSchool(
  input: NewSchool,
  onProgress?: (written: number, total: number) => void,
): Promise<SeedResult> {
  const db = requireDb();
  const ops = planSchool(input);

  for (let i = 0; i < ops.length; i += BATCH_SIZE) {
    const slice = ops.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);
    for (const op of slice) {
      // A merge, not a set: re-running this corrects a document rather than
      // blanking the fields the school has since filled in from Settings.
      batch.set(doc(db, op.path[0], ...op.path.slice(1)), op.data, { merge: true });
    }
    await batch.commit();
    onProgress?.(Math.min(i + slice.length, ops.length), ops.length);
  }

  return { schoolId: input.id, documents: ops.length };
}
