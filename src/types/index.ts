/**
 * GetSchool — domain model
 *
 * Every collection below maps 1:1 to a Firestore collection of the same name.
 * IDs are document IDs; anything ending in `Id`/`Ids` is a reference.
 *
 * One deployment serves one school. The school's own name, crest and colours
 * live in `settings/school` and are applied at runtime, so the same build can
 * be handed to any school without recompiling.
 */

/* ------------------------------------------------------------------ roles */

/**
 * `owner` is the platform, not a school.
 *
 * Every other role belongs to exactly one school and carries a `schoolId` that
 * decides what it can see. The owner is the account that creates those schools
 * in the first place, so it cannot itself have one — there is no school to put
 * it in before the first school exists. `AuthContext` exempts it from the
 * tenant requirement for that reason, and it is the only role that does.
 */
/**
 * THREE KINDS OF PERSON, NOT FIVE
 *
 * There used to be a `parent` role and a `student` role, and they were the same
 * screen twice: one report card, read-only, no switcher on one of them. Every
 * child therefore arrived with two logins to create, two passwords to remember,
 * two profiles to keep in step and two rows in `users` to query — and a family
 * with three children at the school had six.
 *
 * They are now one role, `pg`, for Parent/Guardian. It is created for you when
 * a child is admitted, out of the guardian details already on the admission
 * form, and a second child admitted under the same email joins the same
 * account rather than making another. A child who wants to see their own
 * result signs in on it, which is where a Nigerian parent would rather they
 * were anyway.
 *
 * `'parent'` and `'student'` are gone from this union but are NOT gone from the
 * database: accounts created before this change still carry those strings until
 * the office runs the conversion on the Accounts screen. `normaliseRole()` in
 * `src/lib/roles.ts` turns them into `pg` as a profile is read, and
 * `firestore.rules` still answers to all three, so nobody is locked out in the
 * meantime. See `LEGACY_FAMILY_ROLES` below.
 */
/**
 * `agent` is GetSchool's own field staff: made by the owner, attached to no
 * school, and shown a demo dashboard of sample content for school visits.
 */
export type Role = 'owner' | 'superadmin' | 'admin' | 'teacher' | 'pg' | 'agent';

export const ROLES: Role[] = ['owner', 'superadmin', 'admin', 'teacher', 'pg', 'agent'];

/**
 * What a `users/{uid}` document may still say instead of `pg`.
 *
 * Kept as data rather than scattered string comparisons so that the day the
 * last one is converted, deleting this array shows you every place that has to
 * change with it.
 */
export const LEGACY_FAMILY_ROLES = ['parent', 'student'] as const;

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Platform Owner',
  superadmin: 'Super Administrator',
  admin: 'Administrator',
  teacher: 'Teacher',
  pg: 'Parent / Guardian',
  agent: 'Field staff',
};

/* ------------------------------------------------------------------ users */

/** `users/{uid}` — one per Firebase Auth account, regardless of role. */
export interface UserProfile {
  id: string;
  /**
   * Which school this account belongs to.
   *
   * The one field that makes multi-tenancy work. `users` is a root collection
   * — it has to be, because the signed-in uid is all we have before the
   * profile is read — so this is what points at `schools/{schoolId}`, where
   * everything else about the school lives. See `src/lib/tenant.ts`.
   *
   * Optional in the type only so that a pre-migration document still parses;
   * `AuthContext` refuses to sign in an account without one.
   */
  schoolId?: string;
  role: Role;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  photoURL?: string;
  title?: string;
  status: 'active' | 'suspended';
  createdAt: string;
  lastLoginAt?: string;

  /** field staff only: shown on their GetSchool ID card and business card */
  position?: string;
  location?: string;

  /** teacher only */
  staffId?: string;
  qualification?: string;
  department?: string;
  /**
   * What this teacher teaches, and to whom.
   *
   * The school used to record this the other way round — a row per class, per
   * subject, per term, which for 37 classes was over five hundred rows an
   * administrator had to maintain by hand every term. Nobody was ever going to
   * do that, so it never got done and the score sheets stayed empty.
   *
   * A teacher takes two or three subjects and a handful of year groups. Saying
   * so once, on their own profile, is a minute's work and describes the same
   * facts. `teachingClassIds` is those levels expanded to class ids, kept in
   * step when the profile is saved, so the security rules and the queries need
   * no extra lookups.
   */
  subjectIds?: string[];
  levels?: string[];
  teachingClassIds?: string[];

  /**
   * This person's own interface colour, chosen from the menu. Overrides the
   * school's. Stored on the profile so it follows them to every device.
   */
  uiColour?: string;

  /** pg only — the children this account may see. One entry per child. */
  childIds?: string[];
  /**
   * Classes this account's children are in. Maintained by the
   * `onStudentWritten` trigger purely so the security rules can answer "may
   * this family read this class's register" without reading every child.
   */
  classIds?: string[];
  occupation?: string;
  address?: string;

  /**
   * A single child, from an account that used to be a `student` login.
   *
   * Nothing writes these any more. They are read as a fallback by
   * `listMyChildren`, `resultIsVisibleTo` and `firestore.rules` so that a
   * student account that has not been converted yet still opens its own report
   * card. The conversion on the Accounts screen copies them into `childIds`
   * and `classIds`; once every account is converted they are dead weight.
   */
  studentId?: string;
  classId?: string;
}

/* ---------------------------------------------------------- academic time */

export type TermName = 'First Term' | 'Second Term' | 'Third Term';

/** `sessions/{id}` — e.g. "2025/2026" */
export interface AcademicSession {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  /** When the office started it: its first term became the current one. */
  startedAt?: string;
  /**
   * The office has finished with this session: every term in it is closed and
   * a new session may now be created. See `src/lib/calendar.ts`.
   */
  closed?: boolean;
  closedAt?: string;
  closedBy?: string;
  /** When closing it moved the pupils up a class. Set once; never repeated. */
  promotedAt?: string;
  promotedBy?: string;
  promotion?: PromotionSummary;
}

/** What the end-of-session promotion did. */
export interface PromotionSummary {
  movedUp: number;
  repeated: number;
  steppedDown: number;
  graduated: number;
  /** Pupils whose record could not be written (usually a locked record). */
  skipped: number;
}

/** `terms/{id}` — e.g. "2025-2026-T3" */
export interface Term {
  id: string;
  sessionId: string;
  sessionName: string;
  name: TermName;
  startDate: string;
  endDate: string;
  /** number of school days used on the report card */
  daysOpen: number;
  /**
   * How many weeks this term runs, 10 to 17, set by the office in Settings →
   * Term. Missing on every term written before it could be chosen, which means
   * the standard 13. Read it through `termWeeks()`, never directly.
   */
  weeks?: number;
  /**
   * The Monday of the mid-term break week (YYYY-MM-DD), or nothing. That week
   * is not a teaching week: counters skip it and no register is asked for.
   */
  midTermBreak?: string | null;
  nextTermBegins?: string;
  isCurrent: boolean;
  /** scores are locked once results are published */
  resultsPublished: boolean;
  publishedAt?: string;

  /**
   * CLOSED — the office has declared this term finished for good.
   *
   * The single most important field for how this app performs at scale, and it
   * is a decision rather than a date on purpose. A term whose end date has
   * passed may still be having marks corrected, results compiled or a register
   * amended; a term somebody has closed is one the school has finished with.
   * Only the second is safe to freeze.
   *
   * What it buys: a closed term's report cards are fetched once per device and
   * then answered from it for ever, and no screen queries the term's registers,
   * scores or results again. At fifty schools and five hundred families each,
   * that is the difference between the app asking settled questions on every
   * visit and not asking them at all. See `src/lib/sealed.ts`.
   *
   * The current term can never be closed — `closeTerm` refuses — so the school
   * can always reopen a term to correct something and close it again after.
   */
  closed?: boolean;
  closedAt?: string;
  closedBy?: string;
}

/* ------------------------------------------------------ classes, subjects */

/**
 * `Toddler` sits before Nursery — the pre-nursery class most Nigerian private
 * schools run and call Toddler, Creche or Playgroup. It shares the Nursery
 * subject list and the primary grading scale.
 */
export type SchoolSection = 'Toddler' | 'Nursery' | 'Grade' | 'Junior' | 'Secondary';

/**
 * The two halves a grading decision is made for.
 *
 * Five sections, two policies: Toddler, Nursery and Grade are taught and marked
 * as one thing, and Junior and Secondary as another. A school that wants them
 * all the same simply sets both halves the same — which is the common case, and
 * the setup screen offers it as one tap.
 */
export type GradeGroup = 'primary' | 'secondary';

export interface SectionGrading {
  /** Which set of bands marks are converted into. */
  scale: 'primary' | 'secondary';

  /**
   * The school's own boundaries, when the built-in ones do not match.
   *
   * A is 80 in one school and 70 in the next, and both are right — there is no
   * national primary scale, only a convention each school sets in its own
   * handbook. So the built-in scales are a starting point, not a rule: a school
   * that edits them stores the whole ladder here and it wins everywhere marks
   * are read, on screen and on paper.
   *
   * Absent means "use the built-in scale named above", which is what every
   * school has until somebody changes it.
   */
  bands?: GradeBand[];

  /**
   * Print the school's stamp under the remarks.
   *
   * Off by default. A stamp is a claim of authority, and a school that has not
   * decided to make it should not have one printed on its behalf.
   */
  showStamp?: boolean;

  /**
   * Print the class's own figures — highest, average, lowest — beside the
   * child's.
   *
   * Separate from `showOverallPosition` because they are separate decisions: a
   * school may want a parent to see where the class as a whole landed without
   * ranking the child inside it. Off by default, for the reason the position
   * toggle exists.
   */
  showClassFigures?: boolean;
  /**
   * Whether a family is shown the child's position in the class.
   *
   * Staff always see it — the office needs it to run the school, and the
   * broadsheet is a working document. This governs the report card and the
   * parent portal only.
   */
  showOverallPosition: boolean;
}

export type GradingPolicy = Record<GradeGroup, SectionGrading>;

/**
 * A class is a year group. There are no arms.
 *
 * There used to be: every level carried A, B, C and D, so a school of
 * fourteen year groups had up to fifty-six class documents and every picker
 * in the app asked a third question to get to one of them. It was the single
 * biggest source of list-weight in the product — fifty-six rows to load,
 * scroll and read before a teacher could open a score sheet.
 *
 * `name` and `level` are now the same string, kept as two fields because
 * hundreds of call sites read one or the other and collapsing them would be a
 * rename with no benefit.
 */
export interface SchoolClass {
  id: string;
  /** "JSS 1", "Grade 4", "SS 2" */
  level: string;
  /** The same as `level`. Kept so existing call sites keep reading. */
  name: string;
  /**
   * What THIS school calls this year group. Optional, and display only.
   *
   * Plenty of schools do not say "Grade 5". They say Diamond, or Ruby, or
   * Cambridge, or Set B, and that is the word on the classroom door, in the
   * assembly, and in what a parent says on the phone. A product that insists
   * on Grade 5 everywhere is a product the office is quietly translating all
   * day.
   *
   * WHY IT IS A SECOND FIELD AND NOT A RENAME.
   *
   * `level` is not a label, it is a key. A teacher's allocation is stored as
   * level strings, a scheme of work is keyed
   * `${termId}_${subjectId}_${level}`, promotion walks `levelOrder`, and the
   * grading scale is chosen from `section`. Let a school type Diamond over
   * Grade 5 and every one of those quietly stops matching. So the canonical
   * level never moves; the alias sits beside it and is used for display.
   *
   * It is never denormalised. `student.className` and `result.className` keep
   * the canonical level, so a school that renames a class next term does not
   * rewrite last term's report cards, and the three places that pick a grading
   * scale by reading the text of a class name cannot be broken by a nickname.
   * Read it through `classLabel` in `src/lib/classLabel.ts`, never directly.
   */
  alias?: string;
  section: SchoolSection;
  /** ordering across the whole school, 1 = Nursery 1 */
  levelOrder: number;
  capacity: number;
  studentCount: number;
  room?: string;

  /**
   * The form teacher — whose register this is.
   *
   * A class is taught by several people but registered by one. Without this,
   * any teacher allocated to the class could mark it and none of them was
   * responsible for it, which in practice means it gets marked twice on some
   * mornings and not at all on others.
   *
   * It names who is accountable, not who is permitted: `firestore.rules` still
   * lets any teacher of the class mark it, because a form teacher is
   * absent sometimes and a register that cannot be taken by the person
   * covering is worse than one taken by the wrong name. The register records
   * `markedBy` either way, so cover is visible rather than hidden.
   *
   * Optional: a school that has not assigned one carries on exactly as before.
   */
  formTeacherId?: string;

  /**
   * The form teacher's name, stored beside the id.
   *
   * Denormalised on purpose. A teacher cannot read the `users` collection —
   * the rules see to that, correctly — so a class record holding only an id
   * would leave every teacher's register saying "this is not your register"
   * without being able to say whose it is. The name goes stale if that person
   * is renamed, which is a cosmetic fault on one line; the alternative is
   * opening the staff list to every teacher, which is not.
   */
  formTeacherName?: string;
}

export type SubjectCategory = 'Core' | 'Elective' | 'Vocational' | 'Non-Academic';

/** `subjects/{id}` */
export interface Subject {
  id: string;
  name: string;
  code: string;
  category: SubjectCategory;
  /** sections in which this subject is offered */
  sections: SchoolSection[];
  /** senior-secondary streams: Science / Arts / Commercial. Empty = all. */
  streams?: Stream[];
  description?: string;
}

export type Stream = 'Science' | 'Arts' | 'Commercial';

/* --------------------------------------------------------------- students */

/** `students/{id}` */
export interface Student {
  id: string;
  admissionNo: string;
  firstName: string;
  lastName: string;
  middleName?: string;
  gender: 'Male' | 'Female';
  dateOfBirth: string;
  classId: string;
  className: string;
  section: SchoolSection;
  stream?: Stream;
  house?: 'Red' | 'Blue' | 'Green' | 'Yellow';
  photoURL?: string;
  parentIds: string[];
  /**
   * The guardian's name only.
   *
   * How to *reach* them — phone, email, home address — lives in
   * `guardians/{studentId}`, which teachers cannot read. A name appears on the
   * class register anyway; a parent's phone number and address are not a
   * teacher's business, and the security rules cannot hide one field of a
   * document, so the sensitive half had to become its own record.
   */
  guardianName: string;
  stateOfOrigin?: string;
  bloodGroup?: string;
  genotype?: string;
  allergies?: string;
  admittedOn: string;
  status: 'active' | 'graduated' | 'withdrawn';
  /**
   * The office's exception for the end of this session.
   *
   * Every pupil moves up one class when the session is closed. `repeat`
   * keeps this child in the same class; `demote` moves them down one. Cleared
   * once the promotion has run, so it never carries into the next year.
   */
  promotion?: 'repeat' | 'demote';
  /** The session whose promotion last moved this pupil — stops a double move. */
  promotedFor?: string;
  graduatedAt?: string;
  /** elective subject IDs the student picked for the current term */
  electiveSubjectIds?: string[];
}

/**
 * `guardians/{studentId}` — how to reach a child's family.
 *
 * Split out of the student record so that teachers, who must be able to read
 * every child they teach, cannot read any parent's contact details. Readable by
 * the office and by the child's own guardians; never by a teacher.
 */
export interface GuardianContact {
  /** same id as the student */
  id: string;
  guardianName: string;
  guardianPhone: string;
  /**
   * Where result notices go when the guardian has no portal login.
   *
   * Most parents will never sign in, and requiring an account before the school
   * can reach them is what makes a portal feel like a wall.
   */
  guardianEmail?: string;
  address?: string;
  updatedAt?: string;
}

/* ----------------------------------------------------------------- scores */

/**
 * `scores/{id}` — one row per student × subject × term.
 * Doc ID convention: `${termId}_${studentId}_${subjectId}`
 */
export interface ScoreRecord {
  id: string;
  termId: string;
  classId: string;
  studentId: string;
  subjectId: string;
  subjectName: string;
  teacherId: string;

  /** continuous assessment, each out of `ASSESSMENT_WEIGHTS` */
  ca1: number | null;
  ca2: number | null;
  assignment: number | null;
  exam: number | null;

  /** derived — recomputed on every save */
  total: number | null;
  grade: GradeLetter | null;
  remark: string | null;
  /** rank within the class for this subject */
  subjectPosition?: number;
  classAverage?: number;
  highestInClass?: number;
  lowestInClass?: number;

  updatedAt: string;
  updatedBy: string;
  /** teacher has finished this subject for this class */
  submitted: boolean;
}

export type GradeLetter =
  | 'A1' | 'B2' | 'B3' | 'C4' | 'C5' | 'C6' | 'D7' | 'E8' | 'F9'  // secondary (WAEC style)
  | 'A' | 'B' | 'C' | 'D' | 'E' | 'F';                            // primary

export interface GradeBand {
  min: number;
  max: number;
  grade: GradeLetter;
  remark: string;
  /** design token key used for the badge colour */
  tone: 'excellent' | 'good' | 'credit' | 'pass' | 'fail';
}

/* ---------------------------------------------------------------- results */

/**
 * `results/{id}` — the compiled term report for one student.
 * Doc ID convention: `${termId}_${studentId}`
 */
export interface TermResult {
  id: string;
  termId: string;
  termName: string;
  sessionName: string;
  studentId: string;
  studentName: string;
  admissionNo: string;
  classId: string;
  className: string;

  subjects: ResultLine[];
  totalScore: number;
  subjectCount: number;
  average: number;
  position: number;
  classSize: number;
  /** class-wide average, for the comparison bar */
  classAverage: number;

  /**
   * The rest of the class's shape, so a parent can place their child in it.
   *
   * A Nigerian report sheet is read by comparison: an average of 68 means
   * nothing on its own, and everything next to a class highest of 71 or of 94.
   * These are computed once at compile time from the same population that
   * `position` and `classSize` describe — the children who actually have marks
   * — rather than counted again at read time on every screen that shows a card.
   */
  classHighest: number;
  classLowest: number;

  /** The child's own strongest and weakest subject, by total. */
  bestSubject: string;
  leastSubject: string;

  attendance: { present: number; absent: number; daysOpen: number };
  affective: Record<string, RatingScore>;
  psychomotor: Record<string, RatingScore>;

  /**
   * Both are drafted from the average and both can be typed over. There is no
   * form teacher to sign the first one any more — the school's teachers teach,
   * and the head approves what goes out — so it is simply the teacher's
   * remark, unattributed, and the head's is signed with the name on the
   * school's own record.
   */
  teacherRemark: string;
  principalRemark: string;

  /**
   * Which entry of the comment bank each remark came from, when it came from
   * the bank rather than being typed by hand.
   *
   * Stored so the head's picker can grey out the number the teacher used, and
   * so an administrator reviewing a whole class can see at a glance whether
   * one sentence has been applied to thirty children. Absent on a remark
   * somebody wrote themselves, which is the honest signal that it is theirs.
   */
  teacherRemarkNo?: number;
  principalRemarkNo?: number;

  /**
   * `pending` is published, but not yet out.
   *
   * The office presses Publish and the card does not reach the family for an
   * hour. Inside that hour it can be pulled back as though it never happened,
   * and the marks behind it stay editable. It is the undo a head teacher
   * actually needs: results go out at the end of a long day, the mistake is
   * noticed in the next ten minutes, and before this the only options were to
   * leave a wrong report card in front of every parent or to have no way
   * whatsoever of taking it down — `unpublish` was a capability in
   * `permissions.ts` with nothing behind it.
   *
   * `releaseAt` is when it stops being held. Nothing has to run at that moment:
   * no job, no cron, no server. A held card is one whose `releaseAt` is still
   * in the future, and the test is made against the SERVER's clock in
   * `firestore.rules`, so a family cannot reach it early by changing the time
   * on their phone.
   */
  status: 'draft' | 'approved' | 'pending' | 'published';
  approvedBy?: string;
  approvedAt?: string;
  publishedAt?: string;
  /** ISO. While this is in the future, no family can read the card. */
  releaseAt?: string;
  /**
   * The same moment in epoch milliseconds, for `firestore.rules`.
   *
   * The rule is what actually enforces the hold, and it can compare
   * `request.time.toMillis()` with a number exactly while it cannot parse an
   * ISO string to the minute. Written together with `releaseAt`, never
   * alone.
   */
  releaseAtMs?: number;
  /** What the status was before it was published, so a retraction restores it. */
  statusBefore?: 'draft' | 'approved';

  nextTermBegins?: string;
  /** naira, what a parent pays to unlock this result */
}

export interface ResultLine {
  subjectId: string;
  subjectName: string;
  ca1: number;
  ca2: number;
  assignment: number;
  exam: number;
  total: number;
  grade: GradeLetter;
  remark: string;
  position: number;
  classAverage: number;
  highest: number;
  lowest: number;
}

/** 1 (poor) … 5 (excellent) */
export type RatingScore = 1 | 2 | 3 | 4 | 5;

/* --------------------------------------------------------- fees and money */

/**
 * How the bursary received it.
 *
 * There is no online gateway and no `pin` channel any more. The scratch-card
 * subsystem is gone — parents pay nothing to read a result — so the only
 * payments in this app are school fees, recorded by the office as they come in.
 */
export type PaymentChannel = 'cash' | 'bank-transfer' | 'pos';
export type PaymentStatus = 'recorded' | 'reversed';

/** `payments/{id}` — one fee payment, as the bursary recorded it. */
export interface Payment {
  id: string;
  /** The receipt number. Printed on the receipt the parent takes away. */
  reference: string;
  channel: PaymentChannel;
  status: PaymentStatus;
  /** naira */
  amount: number;
  studentId: string;
  studentName: string;
  termId: string;
  termName: string;
  /** The staff account that recorded it — every naira has a name against it. */
  recordedBy: string;
  recordedByName: string;
  createdAt: string;
  /** YYYY-MM-DD the money actually came in — may be before it was recorded. */
  paidAt: string;
  note?: string;
  admissionNo?: string;
  classId?: string;
  /** Set when reversed: who, when, and why. A payment is never deleted. */
  reversedBy?: string;
  reversedByName?: string;
  reversedAt?: string;
  reversalReason?: string;
}

/**
 * `attendance/{classId}_{date}` — one register, not one row per child.
 *
 * The old shape stored a document for every child on every school day. For a
 * 10,000-pupil school over thirty years that is roughly 57 million documents,
 * and every morning's register was 25 separate writes.
 *
 * Storing the day instead — the roll size and the handful of children who were
 * not in it — is about 2 million documents over the same period and one write
 * per class per morning. It also happens to be exactly what the teacher now
 * enters, so the storage and the screen finally describe the same thing.
 */
export interface AttendanceDay {
  /** `${classId}_${date}` */
  id: string;
  classId: string;
  /** ISO date, no time */
  date: string;
  termId: string;
  /** how many children were on the roll that morning */
  roll: number;
  /** studentIds not in school */
  absent: string[];
  /** studentIds who came late — counted present, flagged separately */
  late: string[];
  markedBy: string;
  /** Who sent it, by name — shown to the office only, never to other teachers. */
  markedByName?: string;
  markedAt: string;

  /**
   * Submitted, and therefore closed.
   *
   * A register is a legal-ish record of who was in the building. A teacher who
   * can go back and edit last Tuesday can quietly un-absent a child after a
   * parent complains, and then nobody knows what actually happened. So
   * submitting is one-way: `firestore.rules` refuses a teacher every write to
   * a document that already has this set, and the screen stops offering.
   *
   * A super administrator can still correct it — see `correctRegister` — and
   * every correction is written to the audit log naming who changed what. That
   * is the difference between a record that cannot be tampered with and a
   * record that cannot be fixed; a child wrongly marked absent on a report card
   * needs the second one to exist.
   */
  submitted?: boolean;
  /** Set when a super administrator amended a submitted register. */
  correctedBy?: string;
  correctedAt?: string;
  /** How many times it has been corrected. Shown to the office, never hidden. */
  corrections?: number;
}

/** One child's attendance across a term, counted from the day registers. */
export interface AttendanceSummary {
  daysOpen: number;
  present: number;
  absent: number;
  late: number;
  /** percentage, one decimal place */
  rate: number;
  /**
   * The dates this child was away, newest first.
   *
   * Carried so a family can be shown *which* days rather than only a count —
   * "four days absent" invites a phone call, "the 3rd, 4th, 11th and 12th of
   * October" answers it.
   */
  absentDates?: string[];
  lateDates?: string[];
}

/* -------------------------------------------------------- scheme of work */

/**
 * `schemes/{termId}_{subjectId}_{level}` — what a teacher plans to teach.
 *
 * WHY IT EXISTS
 *
 * Every Nigerian school already has one. It is a sheet the teacher fills at
 * the start of term listing what is covered in each week, it goes to the head
 * teacher, and it is the document an inspector asks for first. The app has
 * been asking teachers to type a topic into the lesson-note wizard and the
 * question-bank wizard separately, every single time, when the answer was
 * written down in week one and never looked at again.
 *
 * So it is entered once and then it is the source: the lesson note knows what
 * week it is, and the question bank can set a test across the whole term
 * without the teacher naming a single topic.
 *
 * WHY TWO-WEEK BLOCKS
 *
 * A Nigerian term is thirteen weeks. Week by week is thirteen boxes per
 * subject, and a teacher taking three subjects would fill thirty-nine text
 * fields in one sitting at the start of term — which is precisely the kind of
 * form that gets abandoned halfway and leaves the feature half-fed. Two-week
 * blocks is seven rows, fills in a few minutes, and is still precise enough to
 * say "you should be around here now".
 *
 * A block may hold more than one topic. Two weeks usually does.
 */
export interface SchemeBlock {
  /** 1-based. Block 1 is weeks 1–2, block 2 is weeks 3–4, and so on. */
  block: number;
  /** Inclusive week numbers, stored so a renumbered term does not break them. */
  fromWeek: number;
  toWeek: number;
  /** What is taught. One per line in the editor, trimmed and blanks dropped. */
  topics: string[];
}

export interface SchemeOfWork {
  /** `${termId}_${subjectId}_${level}` — one scheme per subject per year group. */
  id: string;
  termId: string;
  termName: string;
  subjectId: string;
  subjectName: string;
  /**
   * The year group, not a class.
   *
   * JSS 1 is taught the same scheme whichever room it sits in, and a scheme
   * per class would mean the same seven rows typed twice for a school with two
   * arms. `section` is carried alongside because the question generator needs
   * it to pitch the language and it saves a lookup.
   */
  level: string;
  section: SchoolSection;
  blocks: SchemeBlock[];
  teacherId: string;
  teacherName: string;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ fees */

/**
 * SCHOOL FEES — three small records, and one rule that keeps them honest.
 *
 *   FeeSchedule  what a class is charged for a term: a list of items.
 *   FeeAccount   one pupil's term: what they have PAID and any DISCOUNT. It
 *                does not store what they owe.
 *   Payment      one amount received, with its receipt number.
 *
 * What a pupil owes is always worked out — schedule total, less discount,
 * less paid — never stored. So when the bursar corrects "Books" from 12,000
 * to 10,000 on JSS 1's schedule, every JSS 1 balance is right the moment the
 * schedule is saved, without touching forty accounts. And `paid` on the
 * account moves only inside the same transaction that writes the payment, so
 * the two can never disagree.
 *
 * Sized for a school of 20,000 for fifty years: every read is one class for
 * one term, or one child — never the school — and nothing is recomputed from
 * history. Money is whole naira throughout; no fractions to round.
 */

/** `feeSchedules/{termId}_{classId}` — what a class pays this term. */
export interface FeeSchedule {
  id: string;
  termId: string;
  classId: string;
  className: string;
  items: FeeItem[];
  /** Sum of `items`, kept on the document so a list can show it without adding. */
  total: number;
  /** YYYY-MM-DD. Shown to families; after it an unpaid balance reads "overdue". */
  dueDate?: string;
  updatedAt: string;
  updatedBy: string;
}

/**
 * `fees/{termId}_{studentId}` — one pupil's account for one term.
 *
 * Created by the first payment or discount; a pupil with none simply owes the
 * whole schedule, and needs no document to say so.
 */
export interface FeeRecord {
  id: string;
  termId: string;
  termName: string;
  studentId: string;
  studentName: string;
  admissionNo: string;
  classId: string;
  /** Sum of recorded, not reversed, payments. Only moved in a transaction with a payment. */
  paid: number;
  /** Scholarship, sibling discount, staff child — taken off the schedule total. */
  discount: number;
  discountNote?: string;
  lastPaymentAt?: string;
  updatedAt: string;
}

export interface FeeItem {
  label: string;
  amount: number;
}

/** Worked out, never stored. See `feeStanding` in `src/lib/fees.ts`. */
export type FeeStatus = 'no-fees' | 'unpaid' | 'part-paid' | 'paid' | 'overpaid';

/* ------------------------------------------------------- school settings */

/** `settings/school` — one document */
/**
 * The school's own bank account, as printed on a fee notice.
 *
 * Three fields and no more. A Nigerian parent transferring school fees needs
 * the bank, the name on the account and the number; anything else — a sort
 * code, a SWIFT, a branch — is not asked for and would only be one more thing
 * to keep correct. `instructions` is the one free line, for a school that
 * wants "Use the pupil's admission number as the narration", which is the
 * sentence that saves the bursar the most work of any on this page.
 */
export interface SchoolBankAccount {
  bankName: string;
  accountName: string;
  /** Kept as a string: an account number has leading zeros and is never arithmetic. */
  accountNumber: string;
  /** One line of guidance to the parent, e.g. what to use as the narration. */
  instructions?: string;
}

export interface SchoolSettings {
  name: string;
  shortName: string;
  motto: string;
  logoURL: string;
  address: string;
  city: string;
  state: string;
  phone: string[];
  email: string;
  website: string;
  principalName: string;
  principalSignatureURL?: string;
  proprietorName: string;
  established: number;
  /**
   * @deprecated Superseded by `grading` below, which is per section.
   * Kept so settings written by an older build still load; `gradingPolicy()`
   * in `grading.ts` reads it as the fallback for both sections.
   */
  gradingScale: 'secondary' | 'primary';

  /**
   * How this school grades and ranks, decided per section.
   *
   * Two things vary between Nigerian schools and they vary independently, so
   * they are two settings rather than one:
   *
   *   - **The scale.** A primary school marks A to F. A secondary school uses
   *     the nine-point WAEC scale — A1, B2, B3, C4 — because that is what its
   *     pupils will meet in an external exam. A school running both needs both,
   *     which is why this is keyed by section and not set once for the school.
   *
   *   - **Whether an overall position is printed.** Many schools have stopped.
   *     Telling a parent their child came 20th of 24 does real damage and says
   *     almost nothing about the child. Position *within a subject* is a
   *     different thing — it is diagnostic, it tells a parent where to put the
   *     extra lesson — so that is never hidden.
   *
   * Optional because every school that existed before this did not have it.
   * `gradingPolicy()` fills the gap from the legacy field above rather than
   * leaving each screen to guess.
   */
  grading?: GradingPolicy;
  assessmentWeights: AssessmentWeights;

  /**
   * The school's own look.
   *
   * GetSchool is one product wearing whichever school's colours it is
   * deployed for. `logoURL` is a file in Storage, uploaded from Settings;
   * `brandPrimary` and `brandAccent` are hex colours that regenerate the whole
   * palette at runtime. Leaving them unset keeps the built-in green and gold.
   */
  brandPrimary?: string;
  brandAccent?: string;

  /**
   * Where a family pays the fees.
   *
   * One account, typed once by the office, and from then on it is printed on
   * the fee statement and shown to every parent in their own portal. It
   * replaces the thing that actually happens today, which is a bursar reading
   * an account number down the phone or writing it on the back of a receipt —
   * and a digit misheard there is a payment into somebody else's account.
   *
   * Nothing is charged online and nothing is verified here: this is the
   * school's own account details, reproduced, exactly as a school already
   * prints them on a fee notice. GetSchool never touches the money.
   *
   * Optional throughout, because a school that takes only cash should not be
   * made to invent one. Absent, every surface that would show it simply says
   * nothing — see `hasBankDetails` in `lib/fees.ts`.
   */
  bank?: SchoolBankAccount;

  /**
   * Let teachers draft lesson notes with GetSchool AI. Default on; read by the server,
   * not the browser, so switching it off actually stops the spending rather
   * than merely hiding the button.
   */
  aiLessonNotes?: boolean;

  /**
   * The colour the portal wears for everybody at this school who has not
   * picked their own: `charcoal`, `grey` or `blue`. Unset (or an old value)
   * means Charcoal. See `src/lib/accent.ts`.
   */
  interfaceColour?: string;
}

/* ------------------------------------------------------- the marketing site */

/*
 * Everything on getschool.app that is a picture, a film or an article is
 * content, not code. It is entered in Admin → Website and read by the public
 * pages, for one reason above all others: the front page shows real schools,
 * and a real school's photograph, name and words must be put there by a person
 * who has their permission — never invented by whoever is writing the markup.
 *
 * Which is also why every one of these collections starts empty and the
 * matching section simply does not render until something is in it. An empty
 * band of white is honest; a placeholder testimonial is not.
 */

/** `posts/{slug}` — one article. The doc id is the slug. */
export interface BlogPost {
  id: string;
  title: string;
  /** One or two sentences, used on the card and as the meta description. */
  excerpt: string;
  /** Markdown, rendered by the same parser the lesson notes use. */
  body: string;
  coverUrl: string;
  coverAlt?: string;
  category: string;
  authorName: string;
  authorRole?: string;
  /** ISO date. Also what the list is sorted by. */
  publishedAt: string;
  /** Worked out from the body on save, so the card can say "4 min read". */
  readMinutes: number;
  featured: boolean;
  published: boolean;
  updatedAt: string;
}

/* --------------------------------------------------------- lesson notes */

/**
 * `lessonNotes/{id}` — one week's note for one subject in one class.
 *
 * The body is markdown rather than a set of fields, and that is on purpose: a
 * lesson note is a document a head teacher signs, not a form. A teacher who
 * wants an extra section, a diagram description or a Yoruba translation of a
 * term should be able to type it, and no schema should be in the way.
 *
 * `source` is kept because a vetting head teacher is entitled to know whether
 * they are reading something a teacher wrote or something a teacher accepted.
 */
/**
 * A note and a plan are different documents.
 *
 * From the field report, and it is the distinction CloudNotte blurs:
 *
 *   > A lesson plan helps the teacher to know how to deliver the lesson to the
 *   > learners. While a lesson note is the note given to the learners.
 *
 * They are written differently, read by different people, and approved against
 * different things — a plan against pedagogy, a note against the topic. So
 * they are one collection with a `kind`, not one document pretending to be both.
 */
/**
 * How much the model writes.
 *
 * Not a quality dial — every level is written to the same standard. It is a
 * depth dial, and the honest reason it exists is that a Nursery 2 teacher and a
 * head of department preparing for an inspection want genuinely different
 * documents from the same topic.
 */
export type AiLevel = 'basic' | 'standard' | 'professional';

export const AI_LEVEL_LABEL: Record<AiLevel, string> = {
  basic: 'Basic',
  standard: 'Standard',
  professional: 'Professional',
};

export const AI_LEVEL_HINT: Record<AiLevel, string> = {
  basic: 'Short and plain. One page, the main points.',
  standard: 'The full Nigerian format. What a head teacher signs.',
  professional: 'Everything, plus extra help and prior knowledge. For an inspection.',
};

/**
 * How many drafts one teacher gets in a day.
 *
 * The real limit is `AI_DAILY_LIMIT` on the deployment, checked inside the
 * same transaction that authorises a draft. This copy exists only so the bar
 * on the teacher's screen has something to measure against, and it is the same
 * default the function uses. If the deployment raises the real one, raise this
 * with it; a bar that is slightly wrong is better than no bar, and the refusal
 * itself always comes from the server.
 */
export const AI_NOTES_PER_DAY = 20;

/**
 * Where a document is in the approval workflow.
 *
 * `rejected` carries a reason, and that is not optional in practice: a
 * rejection without one is a document the teacher resubmits unchanged, which is
 * the back-and-forth the report complains about.
 */
export type LessonStatus = 'draft' | 'awaiting-approval' | 'approved' | 'rejected';

/**
 * A lesson note belongs to a section and a subject. Not to a class.
 *
 * It used to carry `classId`, `className` and `week`, which meant the same
 * document — "Primary, Mathematics, adding two-digit numbers" — had to be
 * written again for Primary 1A, 1B and 1C, and again for every year group.
 * That is not what a lesson note is. It is a piece of teaching that a teacher
 * writes and a head approves as being of standard, and it is the same piece of
 * teaching whichever room it is delivered in.
 *
 * Subjects are already recorded per section — every Primary class is offered
 * the same subjects — so the section is the only thing that narrows what a
 * note can be about. Filing by class multiplied one document by the number of
 * classes and bought nothing.
 *
 * `week` went with it. There is no scheme of work any more; the teacher types
 * the topic, which is the only thing that identifies what the note teaches.
 */
/**
 * One document holds the plan AND the note, in that order.
 *
 * They used to be two documents behind a toggle, and that was backwards. A
 * class note is *derived* from the plan: the plan is where the objectives are
 * decided, and without them the model is guessing at what the lesson is
 * supposed to achieve. Writing them separately meant a teacher could produce a
 * note whose objectives had nothing to do with the plan the head approved.
 *
 * So the plan comes first and the note is generated from it. One topic, one
 * document, one approval.
 */
export interface LessonNote {
  id: string;
  termId: string;
  termName: string;
  /** Toddler, Nursery, Primary, Junior, Secondary. */
  section: SchoolSection;
  subjectId: string;
  subjectName: string;
  topic: string;
  subTopic?: string;
  duration: string;
  periods: string;

  /**
   * What the teacher typed to describe the lesson before anything was
   * generated. Kept because it is the only record of their own intention, and
   * because regenerating should not mean retyping it.
   */
  brief?: string;

  /** How much the model writes. */
  level: AiLevel;

  /** The lesson plan, in markdown. Written first; the note comes from it. */
  plan: string;

  /** The class note, in markdown. Generated from the plan. */
  body: string;

  status: LessonStatus;
  /**
   * Three ways in, per the report: write it, have it drafted, or photograph a
   * page you already have.
   */
  source: 'written' | 'ai-drafted' | 'ai-improved' | 'uploaded';
  teacherId: string;
  teacherName: string;
  createdAt: string;
  updatedAt: string;

  /* ------------------------------------------------------------ approval */

  /** Set when the teacher sends it up. Drives the reminder to the approver. */
  submittedAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  approvedByName?: string;
  /** What the teacher is shown when it comes back. Required on a rejection. */
  rejectionReason?: string;
}

/* --------------------------------------------------------------- documents */

/**
 * Who supplied a document, which decides who may remove it.
 *
 * `family` is what a parent uploads — the birth certificate, the immunisation
 * card, the last school's report. `school` is what the office issues — the
 * admission letter, a testimonial, a transfer certificate. A parent may delete
 * their own; nobody but the office may delete the school's, because a family
 * removing their child's admission letter from the school's own records is not
 * a thing that should be possible from a phone.
 */
export type DocumentOrigin = 'family' | 'school';

export interface StudentDocument {
  id: string;
  studentId: string;
  /** What it is, in the words the office uses. */
  title: string;
  origin: DocumentOrigin;
  /** Cloudinary delivery URL. */
  url: string;
  /** `application/pdf`, `image/jpeg` and so on — decides the icon and viewer. */
  mime: string;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
  uploadedByName: string;
}

/* --------------------------------------------------------------- questions */

/**
 * One question, in one of the two shapes a Nigerian test paper uses.
 *
 * Section A is objectives — a stem and four lettered options, one right. It
 * marks itself, which is what makes a practice test possible at all. Section B
 * is theory — a question and a model answer for the teacher to mark against.
 *
 * There is no fill-in-the-blank. A machine marking "photosynthesis" against
 * "Photosynthesis." or "photosynthesis process" is a machine telling a child
 * they are wrong when they are right, and that is worse than not offering it.
 */
export type Question =
  | {
      kind: 'objective';
      text: string;
      /** Exactly four, in A–D order. */
      options: string[];
      /** Index into `options`. */
      answer: number;
      /**
       * A diagram for the stem. Reserved: nothing uploads one yet, and a CBT
       * paper shows it when present. Cloudinary (`src/lib/cloudinary.ts`) is
       * where the upload will go when schools ask for it.
       */
      imageUrl?: string | null;
    }
  | {
      kind: 'theory';
      text: string;
      /** What a full-mark answer contains. Printed on the marking scheme only. */
      answer: string;
      marks: number;
      /** See the objective variant. */
      imageUrl?: string | null;
    };

/**
 * `questions/{id}` — a set of questions on one topic.
 *
 * Filed the same way a lesson note is: section + subject + topic, never a
 * class. A test on adding two-digit numbers is the same test in Primary 3A and
 * Primary 3B, and the questions do not change because the room did.
 *
 * Two ways out. The teacher saves a question paper and a separate marking
 * scheme and sets the test on paper; or, once the set is APPROVED, the office
 * opens a CBT sitting from it (`ExamSitting` below) and the class sits it on a
 * screen. Either way the marks reach the broadsheet the same way: a teacher
 * types them in from a sheet.
 *
 * The growth worry that kept CBT out — an attempt per pupil per paper, for
 * ever — is answered by a deletion rule rather than by not storing attempts:
 * every attempt is deleted thirty days after its sitting closes, leaving one
 * summary row. See `ExamAttempt.purgeAfter`.
 */
export interface QuestionSet {
  id: string;
  termId: string;
  termName: string;
  section: SchoolSection;
  subjectId: string;
  subjectName: string;
  topic: string;
  /**
   * The scheme of work this paper spans, when it is an end-of-term paper
   * rather than a class test.
   *
   * Stored, not held in memory. It lived only on a transient `wanted` field
   * the wizard attached to the draft, which meant a saved paper reopened from
   * the list had lost it — and pressing "Write more questions" then set a
   * class test on the literal topic string "Across the scheme of work".
   *
   * Empty or absent means a single-topic paper; `topic` above is then the
   * subject of it.
   */
  scheme?: string[];
  questions: Question[];
  /**
   * What the paper is called at the top — "First Term Examination",
   * "Mid-term Test". Absent on older sets, which print "<term> TEST".
   */
  examTitle?: string;
  /** Time allowed, printed on the paper — "1 hour 30 minutes". */
  duration?: string;
  teacherId: string;
  teacherName: string;
  createdAt: string;
  updatedAt: string;

  /* ------------------------------------------------------------ approval */

  /**
   * A test goes to the head before it goes to the children.
   *
   * The same journey a lesson note takes, and for a stronger reason: a lesson
   * note that is wrong wastes a period, while a test that is wrong is marked,
   * recorded, and turns into a position on a report card. The status is shared
   * with `LessonNote` so the approvals screen can hold both in one queue rather
   * than making an administrator check two places.
   *
   * Optional because every set written before this existed has no status. Those
   * are treated as drafts — see `questionSetStatus` in `db.ts`, which decides
   * that in one place rather than leaving every screen to guess.
   */
  status?: LessonStatus;
  submittedAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  approvedByName?: string;
  /** Required on a rejection. The teacher is shown exactly this. */
  rejectionReason?: string;
}

/* -------------------------------------------------------------------- CBT */

/**
 * Where a sitting is.
 *
 * `open` is a permission, not a clock: pupils can sign in while the sitting is
 * `open` AND the time is between `opensAt` and `closesAt`. So a sitting opened
 * on Monday for Wednesday is `open` and simply not yet reachable. `closed` is
 * the office ending it early (or after). `purged` is what the nightly purge
 * leaves behind: no attempts, no PINs, no paper, one `summary`.
 */
export type SittingStatus = 'open' | 'closed' | 'purged';

/** What survives a purge. Small on purpose — this is the only row kept for years. */
export interface SittingSummary {
  className: string;
  subjectName: string;
  /** The day it was sat, `YYYY-MM-DD`. */
  date: string;
  /** Pupils who signed in at least once. */
  sat: number;
  /** Pupils PINs were issued to. */
  roll: number;
  /** Objective marks plus any theory marks entered before the purge. */
  highest: number | null;
  lowest: number | null;
  average: number | null;
  outOf: number;
  purgedAt: string;
}

/**
 * `sittings/{id}` — one exam, for one class, from one approved question set.
 *
 * The paper is COPIED in at the moment the sitting is opened rather than read
 * from the question set each time. An approved set can still be edited by the
 * office, and a paper that changed under a class halfway through a sitting
 * would mark the first half of the room against one key and the second half
 * against another. The copy is removed by the purge.
 */
export interface ExamSitting {
  id: string;
  termId: string;
  termName: string;
  classId: string;
  /** The canonical level, like everywhere else — not the alias. */
  className: string;
  questionSetId: string;
  section: SchoolSection;
  subjectId: string;
  subjectName: string;
  topic: string;

  /** ISO instants. Pupils may start from `opensAt`; nobody may save after `closesAt`. */
  opensAt: string;
  closesAt: string;
  /** Each pupil's own clock, from their first sign-in, capped at `closesAt`. */
  durationMinutes: number;
  status: SittingStatus;

  /** The paper, frozen. Absent after the purge. */
  paper?: Question[];
  objectiveCount: number;
  theoryCount: number;
  /** One per objective. */
  objectiveMarks: number;
  /** Sum of the theory questions' marks. */
  theoryMarks: number;
  /** How many pupils PINs were issued to. */
  roll: number;

  /** Show the pupil their objective score when they submit. */
  showScore: boolean;
  /** Each pupil gets the questions, and each question's options, in their own order. */
  shuffle: boolean;

  /**
   * `closesAt` + 30 days. The purge reads this, and removes it when it
   * archives the sitting so the sitting never matches the nightly query again.
   */
  purgeAfter?: string;

  createdAt: string;
  createdBy: string;
  createdByName: string;
  closedAt?: string;
  closedBy?: string;

  /** Written by the purge, and then the only thing left. */
  summary?: SittingSummary;
}

/**
 * `sittings/{sittingId}/pins/{studentId}` — one pupil's way in.
 *
 * Office only. Kept apart from the sitting so a teacher, who may read the
 * sitting, cannot read the PINs and sign in as a pupil. `failedTries` is kept
 * by the server; five wrong PINs set `locked` and the office reissues.
 */
export interface SittingPin {
  id: string;
  studentId: string;
  admissionNo: string;
  /** `admissionNo`, upper-cased with spaces removed. What a sign-in is matched on. */
  admissionKey: string;
  /** "LASTNAME Firstname", the way the broadsheet prints it. */
  studentName: string;
  lastName: string;
  firstName: string;
  pin: string;
  failedTries: number;
  locked: boolean;
  issuedAt: string;
}

/**
 * `attempts/{sittingId}_{studentId}` — one pupil's go at one sitting.
 *
 * Written ONLY by `api/exam.ts`, which holds admin credentials and checks the
 * pupil's sitting token on every call. Staff read it; a teacher may write the
 * theory marks and nothing else (see `firestore.rules`).
 *
 * `answers` is keyed by the question's position in the sitting's `paper`, not
 * by where it appeared on the pupil's screen — the screen order is shuffled.
 * An objective answer is the option's original index (0–3); a theory answer is
 * the text typed.
 */
export interface ExamAttempt {
  id: string;
  sittingId: string;
  termId: string;
  classId: string;
  subjectId: string;
  studentId: string;
  admissionNo: string;
  studentName: string;
  answers: Record<string, number | string>;

  /** Objectives right. Recomputed by the server on every save. */
  score: number;
  objectiveMarks: number;

  /** Teacher's marks per theory question, keyed like `answers`. */
  theoryMarks?: Record<string, number>;
  /** Sum of `theoryMarks`; null until a teacher has marked at least one. */
  theoryScore?: number | null;
  markedBy?: string;
  markedByName?: string;
  markedAt?: string;

  startedAt: string;
  /** When this pupil's time runs out: start + duration, or the sitting's close. */
  deadline: string;
  lastSavedAt?: string;
  submittedAt?: string | null;
  /** Time ran out rather than the pupil pressing Submit. */
  autoSubmitted?: boolean;

  /** The sitting's `closesAt` + 30 days. */
  purgeAfter: string;
}

/**
 * `aiUsage/{uid}_{YYYY-MM-DD}` and `aiUsage/school_{YYYY-MM}`.
 *
 * Written only by the serverless function, which holds admin credentials.
 * Everyone can read their own row so the screen can say how many drafts are
 * left today before a teacher presses a button that will be refused.
 */
export interface AiUsage {
  id: string;
  uid?: string;
  name?: string;
  date?: string;
  month?: string;
  calls: number;
  inputTokens?: number;
  outputTokens?: number;
  updatedAt: string;
}

export interface AssessmentWeights {
  ca1: number;
  ca2: number;
  assignment: number;
  exam: number;
}

/**
 * `productEnquiries/{id}` — a school asking about GetSchool itself.
 *
 * Written by the public product page with no sign-in, the same way the school's
 * own admission form works. Kept apart from `admissionEnquiries` because they
 * are different businesses: one is a family asking a school for a place, the
 * other is a school asking us for software.
 */
export interface ProductEnquiry {
  id: string;
  /* The three things somebody has to type. Everything else is a slider. */
  schoolName: string;
  email: string;
  phone: string;
  /**
   * Who filled it in.
   *
   * Optional because the earliest form did not ask, and a document written by
   * it is still in the collection. The create-school wizard asks first now,
   * and `api/enquiry.ts` writes it, because the office is going to ring this
   * person and "hello, is that Ifunanya Memorial College" is a worse opening
   * than their name.
   */
  contactName?: string;

  /**
   * The six sliders.
   *
   * Every one is a band, not a number, and that is the point: a proprietor
   * filling this in on a phone does not know their exact roll, does not want
   * to open a dropdown six times, and abandons a form that asks them to. A
   * slider is one drag and it always has an answer, so the form arrives
   * complete rather than half-filled.
   *
   * Stored as the label rather than the index — "300 – 600 pupils" reads the
   * same in a year when the bands have been edited, and an index would not.
   */
  size: string;
  role: string;
  sections: string;
  usingNow: string;
  urgency: string;
  budget: string;

  note?: string;
  createdAt: string;
  status: 'new' | 'contacted' | 'trialling' | 'won' | 'closed';
}

/* --------------------------------------------------------- record locking */

/**
 * A lock is the ONLY thing that makes a record permanently uneditable.
 *
 * Publishing a result does not freeze it; submitting a score sheet does not
 * freeze it. A teacher who spots a mistake can always go back and fix it —
 * until a super administrator decides the record is final, at which point it
 * stops moving for everyone including administrators.
 */
export type LockScope =
  | 'term-scores'     // every score in a term
  | 'class-scores'    // one class's scores in a term
  | 'term-results'    // compiled results for a term
  | 'session'         // a whole academic session, promotions included
  | 'student';        // one student's whole record

export interface RecordLock {
  /** `${scope}:${key}` */
  id: string;
  scope: LockScope;
  /** termId, `${termId}_${classId}`, sessionId or studentId */
  key: string;
  label: string;
  locked: boolean;
  lockedBy: string;
  lockedByName: string;
  lockedAt: string;
  reason?: string;
  /** set when a super admin has reopened a previously locked record */
  unlockedBy?: string;
  unlockedByName?: string;
  unlockedAt?: string;
}

/** Why a given record can or cannot be edited right now. */
export interface Editability {
  editable: boolean;
  /** shown to the person, in plain words */
  reason: string;
  /** true when only a super admin could change this */
  lockedPermanently: boolean;
  lock?: RecordLock;
}

/* --------------------------------------------------------------- promotion */

/**
 * `stats/school` — counts kept by trigger instead of by counting.
 *
 * The dashboard used to answer "how many students" by reading every student
 * document. At 10,000 pupils that is 10,000 reads to draw one number.
 */
export interface SchoolStats {
  students: number;
  teachers: number;
  updatedAt?: string;
}

