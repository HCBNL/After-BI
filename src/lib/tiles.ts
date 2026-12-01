/**
 * Everything a person can do, as one flat catalogue.
 *
 * The home screen is a grid of tiles, the way a banking app's home is. That
 * shape only works if there is a single list of actions that both the grid and
 * the "All actions" sheet read from — the moment those two drift, a teacher
 * finds a tile that does not appear in the full list, or worse, an action that
 * exists in the app and cannot be reached from anywhere.
 *
 * So: one `ACTIONS` array. Roles filter it, `GROUP_ORDER` sections it, and
 * nothing else in the app hard-codes a destination.
 *
 * Ordering inside a group is not alphabetical, it is frequency. A class teacher
 * opens the register every single morning and the broadsheet three times a
 * year, and the array says so — the register is the first thing in a teacher's
 * Daily section for that reason, not by accident.
 */

import {
  BadgeCheck,
  BookMarked,
  BookOpenCheck,
  CalendarCheck,
  FileBarChart,
  FileQuestion,
  FileSpreadsheet,
  Building2,
  FileText,
  Globe,
  GraduationCap,
  Inbox,
  Library,
  Megaphone,
  LayoutGrid,
  MonitorCheck,
  Banknote,
  NotebookPen,
  Settings,
  Sparkles,
  MessageSquare,
  Table2,
  UserCog,
  UsersRound,
  KeyRound,
  Users,
  Wallet,
  type LucideIcon,
  FileSignature,
  IdCard,
  Handshake,
  BriefcaseBusiness,
  Landmark,
  Award,
} from 'lucide-react';
import type { Role } from '@/types';

/**
 * Groups exist for the "All actions" sheet, which is a long list and needs
 * headings. The grid ignores them.
 */
export type ActionGroup =
  | 'Daily'
  | 'Academics'
  | 'People'
  | 'School'
  /*
   * The platform owner's two. Nobody else ever sees either.
   *
   * Split because they are two different jobs done on two different days:
   * `Platform` is running the business — who is on it, what they pay, what
   * they are spending — and `Content` is what the public and every school
   * actually see. Six items under one heading is a list, not a section.
   */
  | 'Platform'
  | 'Content'
;

/**
 * The categories, in the order they are shown everywhere.
 *
 * One list, read by the desktop rail, the phone's menu sheet and the All
 * actions page, so the three cannot drift into three different shapes of the
 * same app — which is exactly what happened when the rail read a per-person
 * tile order and the menu read groups.
 */
export const GROUP_ORDER: ActionGroup[] = ['Daily', 'Academics', 'People', 'School', 'Platform', 'Content'];

export interface AppAction {
  /** Stable across releases — a saved tile order refers to these. */
  id: string;
  /** What the tile says. Two words at most; it sits under a 44px icon. */
  label: string;
  /** Sentence for the "All actions" sheet, and the tile's accessible name. */
  description: string;
  icon: LucideIcon;
  to: string;
  roles: Role[];
  group: ActionGroup;
  /** Marks a destination that is not built yet, so the grid can dim it. */
  soon?: boolean;
}

const ADMINS: Role[] = ['superadmin', 'admin'];

/* -------------------------------------------------------------- catalogue */

export const ACTIONS: AppAction[] = [
  /* --------------------------------------------------------------- platform */
  /*
   * The owner's four. They are in the same catalogue as everything else, and
   * that is the point: the tile grid, the menu sheet and the bottom bar all
   * read this array, so the platform console gets the shape of the rest of the
   * app for free rather than growing its own navigation that drifts from it.
   *
   * `roles: ['owner']` keeps them out of every school. An administrator cannot
   * see them because `actionsForRole` never returns them, and could not reach
   * them anyway — `firestore.rules` refuses every one of the collections
   * behind them to anybody but the owner.
   */
  {
    id: 'owner-wallet',
    label: 'API balance',
    description: 'What is left of the Anthropic credit the schools are spending, and when it runs out.',
    icon: Wallet,
    to: 'wallet',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    id: 'owner-schools',
    label: 'Schools',
    description: 'Every school on the platform: size, subscription, credits, and the way in.',
    icon: Building2,
    to: 'schools',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    /*
     * First of the owner's tiles after Schools, because it is the only one
     * with a queue behind it. Everything else on this console is a thing to
     * change when you feel like it; this is a list of people waiting for a
     * call.
     */
    id: 'owner-enquiries',
    label: 'Enquiries',
    description: 'Schools that asked about GetSchool, from the wizard and the calendar. Filed even when the email fails.',
    icon: Inbox,
    to: 'enquiries',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    id: 'owner-crm',
    label: 'CRM',
    description: 'Every school your field staff visited, what each one said, and what happens next. Search by person or school.',
    icon: Handshake,
    to: 'crm',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    id: 'owner-hr',
    label: 'HR',
    description: 'Staff salaries, resumption dates, holidays, clock-ins, and the payroll for any month.',
    icon: BriefcaseBusiness,
    to: 'hr',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    id: 'owner-company',
    label: 'Company info',
    description: 'GetSchool’s bank account and company details, each a tap to copy.',
    icon: Landmark,
    to: 'company',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    id: 'owner-proposals',
    label: 'Proposals',
    description: 'Write a school a three-page proposal on GetSchool paper and download it as a PDF.',
    icon: FileSignature,
    to: 'proposals',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    id: 'owner-notices',
    label: 'Notices',
    description: 'The moving line above every home screen, on every school, until the day you set.',
    icon: Megaphone,
    to: 'notices',
    roles: ['owner'],
    group: 'Content',
  },
  {
    id: 'owner-pricing',
    label: 'Pricing',
    description: 'Plans in naira, per pupil per term, and what every school on the platform pays.',
    icon: Wallet,
    to: 'pricing',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    id: 'owner-field-staff',
    label: 'Field staff',
    description: 'Accounts for your people who visit schools. They get a demo dashboard, proposals and their own ID card.',
    icon: UsersRound,
    to: 'field-staff',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    id: 'owner-ai',
    label: 'GetSchool AI',
    description: 'How a credit is spent, what the ceilings are, and where each school stands.',
    icon: Sparkles,
    to: 'ai',
    roles: ['owner'],
    group: 'Platform',
  },
  {
    id: 'owner-website',
    label: 'Website',
    description: 'The walkthrough videos, partners and social links on getschool.app.',
    icon: Globe,
    to: 'website',
    roles: ['owner'],
    group: 'Content',
  },
  {
    id: 'owner-certificates',
    label: 'Certificates',
    description: 'Design degree and course certificates, then export them as PDF or PNG.',
    icon: Award,
    to: 'certificates',
    roles: ['owner'],
    group: 'Content',
  },
  {
    id: 'owner-blog',
    label: 'Blog',
    description: 'Write, publish and take down articles on getschool.app/blog.',
    icon: FileText,
    to: 'blog',
    roles: ['owner'],
    group: 'Content',
  },

  /* ------------------------------------------------------------- academics */
  /*
   * First in the teacher's list, above the lesson notes, because it is the one
   * thing in the product that has to happen at a particular time or it cannot
   * happen at all. The reminder in `RegisterNag.tsx` points here.
   */
  {
    id: 'register',
    label: 'Register',
    description: 'Mark this morning. Everyone starts present; you only tap who is away.',
    icon: CalendarCheck,
    to: '/portal/teacher/register',
    roles: ['teacher'],
    group: 'Daily',
  },
  {
    id: 'scores',
    label: 'Enter scores',
    description: 'Key in tests and exam marks, one subject at a time, totalled for you.',
    icon: Table2,
    to: '/portal/teacher/scores',
    roles: ['teacher'],
    group: 'Daily',
  },
  /*
   * After scores, because that is the order of the work: marks first, the
   * office compiles, then the sentence that goes under them.
   */
  {
    id: 'remarks',
    label: 'Remarks & ratings',
    description: 'Your remark and the psychomotor and affective ratings on each report card.',
    icon: MessageSquare,
    to: '/portal/teacher/remarks',
    roles: ['teacher'],
    group: 'Academics',
  },
  {
    id: 'lesson-notes-teacher',
    label: 'Lesson notes',
    description: 'The plan and the class note, drafted for you and sent for approval.',
    icon: NotebookPen,
    to: '/portal/teacher/lesson-notes',
    roles: ['teacher'],
    group: 'Daily',
  },
  {
    id: 'admin-lesson-notes',
    label: 'Lesson notes',
    description: 'Every note and plan this term, by class, subject and week.',
    icon: NotebookPen,
    to: '/portal/admin/lesson-notes',
    roles: ADMINS,
    group: 'Academics',
  },
  {
    id: 'questions',
    label: 'Question bank',
    description: 'Set a test with GetSchool AI or type your own, with diagrams. Used for printed papers and CBT.',
    icon: FileQuestion,
    to: '/portal/teacher/questions',
    roles: ['teacher'],
    group: 'Academics',
  },
  {
    id: 'admin-questions',
    label: 'Question bank',
    description: 'Every test set this term, by section and subject.',
    icon: FileQuestion,
    to: '/portal/admin/questions',
    roles: ADMINS,
    group: 'Academics',
  },
  /*
   * CBT sits right after the question bank because it is the question bank's
   * other exit: an approved set is printed, or it is sat on screen.
   */
  {
    id: 'cbt',
    label: 'CBT exams',
    description: 'Open a computer-based sitting from an approved test, print PIN slips and the score sheet.',
    icon: MonitorCheck,
    to: '/portal/admin/cbt',
    roles: ADMINS,
    group: 'Academics',
  },
  {
    id: 'cbt-teacher',
    label: 'CBT exams',
    description: 'Mark theory answers from a CBT sitting and print the score sheet in broadsheet order.',
    icon: MonitorCheck,
    to: '/portal/teacher/cbt',
    roles: ['teacher'],
    group: 'Academics',
  },
  /*
   * Filled once at the start of term, and then it feeds the question bank —
   * which is why it sits in Academics next to it rather than in Daily.
   */
  {
    id: 'scheme',
    label: 'Scheme of work',
    description: 'What you teach each fortnight. Lesson notes can pick a topic from it by week.',
    icon: BookMarked,
    to: '/portal/teacher/scheme',
    roles: ['teacher'],
    group: 'Academics',
  },
  {
    id: 'admin-register',
    label: 'Registers',
    description: 'Any class, any day. A super administrator can amend one that was sent in error.',
    icon: CalendarCheck,
    to: '/portal/admin/register',
    roles: ADMINS,
    group: 'Daily',
  },
  {
    id: 'admin-scheme',
    label: 'Schemes of work',
    description: 'What each teacher plans to cover this term, by subject and year group.',
    icon: BookMarked,
    to: '/portal/admin/scheme',
    roles: ADMINS,
    group: 'Academics',
  },
  {
    id: 'my-classes',
    label: 'My classes',
    description: 'The classes and subjects allocated to you this term.',
    icon: GraduationCap,
    to: '/portal/teacher/classes',
    roles: ['teacher'],
    group: 'Academics',
  },

  /* ---------------------------------------------------------------- admin */
  {
    id: 'students',
    label: 'Students',
    description: 'Every child on the roll: admit, edit, move a class, view a full record.',
    icon: Users,
    to: '/portal/admin/students',
    roles: ADMINS,
    group: 'People',
  },
  {
    id: 'id-cards',
    label: 'ID cards',
    description: 'Make a student ID card as a PDF: pick a student, add a photo, print. Nothing is saved.',
    icon: IdCard,
    to: '/portal/admin/id-cards',
    roles: ADMINS,
    group: 'People',
  },
  {
    id: 'staff',
    label: 'Teachers',
    description: 'Staff records, and which classes and subjects each teacher takes.',
    icon: UserCog,
    to: '/portal/admin/staff',
    roles: ADMINS,
    group: 'People',
  },
  {
    id: 'families',
    label: 'Families',
    description: 'A household at a time: the children on one sign-in, and the parent\u2019s details.',
    icon: UsersRound,
    to: '/portal/admin/families',
    roles: ADMINS,
    group: 'People',
  },
  {
    id: 'accounts',
    label: 'Sign-ins',
    description: 'Sign-ins for teachers and families, and the passwords to hand over.',
    icon: KeyRound,
    to: '/portal/admin/accounts',
    roles: ADMINS,
    group: 'People',
  },
  {
    id: 'classes',
    label: 'Classes',
    description: 'Year groups and the subjects taught in each.',
    icon: LayoutGrid,
    to: '/portal/admin/classes',
    roles: ADMINS,
    group: 'School',
  },
  /*
   * Added because the seeded list was frozen. Every school's curriculum has
   * something the default does not — Igbo in Enugu, Hausa in Kano, Catering
   * Craft in a technical college — and a subject that cannot be added is a
   * mark that cannot be entered.
   */
  {
    id: 'subjects',
    label: 'Subjects',
    description: 'What this school teaches. Add Igbo, French, or anything your workshop runs.',
    icon: Library,
    to: '/portal/admin/subjects',
    roles: ADMINS,
    group: 'School',
  },
  /*
   * The office entering marks itself.
   *
   * It sits immediately above the broadsheet because that is the order of
   * the work and because the two were never meant to be done by people in
   * different buildings: marks go in, the sheet compiles them, the report
   * card prints. The office could already do the second and third of those
   * and not the first, which is the gap a head teacher filled by keeping a
   * teacher's password.
   */
  {
    id: 'office-scores',
    label: 'Enter scores',
    description: 'Key marks into any class’s sheet yourself — a subject with no teacher, a correction, or the whole term.',
    icon: Table2,
    to: '/portal/admin/scores',
    roles: ADMINS,
    group: 'Academics',
  },
  {
    id: 'broadsheet',
    label: 'Broadsheet',
    description: 'The whole class on one sheet. Compile, check, then publish.',
    icon: FileSpreadsheet,
    to: '/portal/admin/results',
    roles: ADMINS,
    group: 'Academics',
  },
  {
    id: 'office-remarks',
    label: 'Remarks & ratings',
    description: 'The class teacher’s remark and the psychomotor and affective ratings, for any class.',
    icon: MessageSquare,
    to: '/portal/admin/remarks',
    roles: ADMINS,
    group: 'Academics',
  },
  /*
   * Taking a register, as distinct from `admin-register`, which is the
   * super administrator amending one already sent. A school whose teacher
   * is absent still has to mark the morning.
   */
  {
    id: 'office-take-register',
    label: 'Take a register',
    description: 'Mark this morning for any class, the same way a teacher does.',
    icon: CalendarCheck,
    to: '/portal/admin/take-register',
    roles: ADMINS,
    group: 'Daily',
  },
  /*
   * For the family that will not use the portal or email and asks for the card
   * on WhatsApp. Next to the broadsheet and publishing because it is the last
   * step of the same job.
   */
  {
    id: 'report-cards',
    label: 'Report cards',
    description: 'Any child’s report card as a PDF — send it on WhatsApp, print it, or hand it over.',
    icon: FileText,
    to: '/portal/admin/report-cards',
    roles: ADMINS,
    group: 'Academics',
  },
  /*
   * Money the bursar handles every day in the first weeks of term, so it sits
   * in Daily. Families see the same figures under their own School fees.
   */
  {
    id: 'fees',
    label: 'School fees',
    description: 'Set each class’s fees, record payments, issue receipts and see the day’s collections.',
    icon: Banknote,
    to: '/portal/admin/fees',
    roles: ADMINS,
    group: 'Daily',
  },
  {
    id: 'publish-results',
    label: 'Publish results',
    description: 'Release a term’s report cards to parents and students.',
    icon: BadgeCheck,
    to: '/portal/admin/results?step=publish',
    roles: ADMINS,
    group: 'Academics',
  },
  {
    id: 'approvals',
    label: 'Approvals',
    description: 'Lesson notes and tests waiting for you to read and approve.',
    icon: BookOpenCheck,
    to: '/portal/admin/approvals',
    roles: ADMINS,
    group: 'Daily',
  },
  {
    id: 'ai-credits',
    label: 'GetSchool AI',
    description: 'Credits and usage, and Ask GetSchool AI: step-by-step help with anything in the app.',
    icon: Sparkles,
    to: '/portal/admin/ai',
    roles: ADMINS,
    group: 'School',
  },
  /*
   * First in the School section, because on day one it is the only thing that
   * matters and after that it quietly ticks itself off.
   */
  {
    id: 'setup',
    label: 'Set up school',
    description: 'The whole setup in order: term, classes, subjects, teachers, students, schemes.',
    icon: BadgeCheck,
    to: '/portal/admin/setup',
    roles: ADMINS,
    group: 'School',
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'School details, session and term, crest, colours and grading.',
    icon: Settings,
    to: '/portal/admin/settings',
    roles: ADMINS,
    group: 'School',
  },

  /* --------------------------------------------------------------- family */
  /*
   * One tile where there were two. `parent-results` and `student-results`
   * pointed at two components that differed by a child switcher and an email
   * button; the account they belonged to is now one account.
   */
  {
    id: 'family-results',
    label: 'Results',
    description: 'Your child’s report card, term by term. Switch children at the top.',
    icon: FileBarChart,
    to: '/portal/family/results',
    roles: ['pg'],
    group: 'Daily',
  },
  {
    id: 'family-attendance',
    label: 'Attendance',
    description: 'Which days your child was in school, and which days they were not.',
    icon: CalendarCheck,
    to: '/portal/family/attendance',
    roles: ['pg'],
    group: 'Daily',
  },
  {
    id: 'family-fees',
    label: 'School fees',
    description: 'What this term costs, what has been paid, and a receipt for every payment.',
    icon: Banknote,
    to: '/portal/family/fees',
    roles: ['pg'],
    group: 'Daily',
  },
  {
    id: 'family-children',
    label: 'My children',
    description: 'Their photograph, class, and the medical details the school should have.',
    icon: Users,
    to: '/portal/family/children',
    roles: ['pg'],
    group: 'Daily',
  },

  /* --------------------------------------------------------------- shared */

  /*
   * The notice board, and the one tile in the catalogue that four roles share.
   *
   * `to` is the bare leaf, which is what `resolveTo` is for: the same screen
   * lives under `/portal/admin`, `/portal/teacher` and `/portal/family`, and
   * writing it three times would be three places to forget. The owner is
   * absent on purpose — `owner-notices` above is a different screen doing a
   * different job, writing the platform's notices rather than reading a
   * school's.
   *
   * Grouped under `Daily` rather than `School`. It is not administration; it
   * is the thing a parent opens when the bell has a dot on it, which is the
   * same shelf as results and attendance.
   */
  {
    id: 'school-notices',
    label: 'Notices',
    description: 'Messages from the school office — meetings, closures, reminders. Everyone sees the same board.',
    icon: Megaphone,
    to: 'notices',
    roles: ['superadmin', 'admin', 'teacher', 'pg'],
    group: 'Daily',
  },
  /*
   * GetSchool AI — Guide. Ask how to do anything; get numbered steps with a
   * button to each screen, and a read of what looks wrong in the school.
   */
  {
    id: 'ai-guide',
    label: 'GetSchool AI',
    description: 'Credits and your drafts, and Ask GetSchool AI: step-by-step help with anything in the app.',
    icon: Sparkles,
    to: 'guide',
    // The same two-tab screen as the office's (AdminAi), with the teacher's own usage.
    roles: ['teacher'],
    group: 'Daily',
  },
];

/* ----------------------------------------------------------------- lookup */

const BY_ID = new Map(ACTIONS.map((a) => [a.id, a]));

/** The action a page is named after, for its (i) artwork. */
export function actionByLabel(label: string): AppAction | undefined {
  return ACTIONS.find((a) => a.label === label);
}

export function actionById(id: string): AppAction | undefined {
  return BY_ID.get(id);
}

/** The portal root for a role, used to resolve the relative shared routes. */
export const PORTAL_ROOT: Record<Role, string> = {
  owner: '/portal/owner',
  superadmin: '/portal/admin',
  admin: '/portal/admin',
  teacher: '/portal/teacher',
  pg: '/portal/family',
  agent: '/portal/field',
};

/**
 * Announcements and the calendar exist under all four portals at the same leaf
 * path, so the catalogue stores the leaf and this resolves it. Anything that
 * already starts with a slash is absolute and passes through.
 */
export function resolveTo(action: AppAction, role: Role): string {
  return action.to.startsWith('/') ? action.to : `${PORTAL_ROOT[role]}/${action.to}`;
}

export function actionsForRole(role: Role): AppAction[] {
  return ACTIONS.filter((a) => a.roles.includes(role));
}

/**
 * What the home screen's grid shows, which is everything above except Notices.
 *
 * Notices is a bell on the panel now — see `NoticesButton` in HomeHero.tsx for
 * why. It is only lifted out of the HOME grid: the menu sheet and All actions
 * still list it, because those are the complete index of the app and a thing
 * missing from an index is a thing nobody finds.
 *
 * The owner's Notices tile goes too: the bell at the top of the owner's home
 * opens the same screen, and without it the owner's eight tiles sit in one
 * row on a laptop.
 */
const OFF_THE_HOME_GRID = new Set(['school-notices', 'owner-notices']);

export function homeShortcuts(role: Role): AppAction[] {
  return actionsForRole(role).filter((a) => !OFF_THE_HOME_GRID.has(a.id));
}

/* --------------------------------------------------------------- defaults */

/** How many tiles the grid shows before "All actions" takes over. */

/* ------------------------------------------------------------- bottom bar */

/**
 * Five slots, and the fifth is always the full menu.
 *
 * A bottom bar that tries to hold every section ends up with six-point labels
 * nobody reads. Two role-specific destinations, home, everything else behind
 * `Menu`, and the person. That is the shape the reference app uses and it is
 * the right one: the bar is for the things you reach for without thinking.
 */
export interface BarSlot {
  /** An action id, or one of the two built-ins. */
  id: string;
  label: string;
}

export const BAR: Record<Role, BarSlot[]> = {
  /*
   * The owner had none, and so had no navigation at all: one screen, reached
   * by signing in, with everything else behind a row of tabs on it.
   */
  owner: [
    { id: 'home', label: 'Home' },
    { id: 'owner-schools', label: 'Schools' },
    /* Notices moved into the menu. A list of people waiting for a call earns
       a thumb-reachable slot more than a scrolling banner does. */
    { id: 'owner-enquiries', label: 'Enquiries' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  superadmin: [
    { id: 'home', label: 'Home' },
    { id: 'students', label: 'Students' },
    { id: 'broadsheet', label: 'Results' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  admin: [
    { id: 'home', label: 'Home' },
    { id: 'students', label: 'Students' },
    { id: 'broadsheet', label: 'Results' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  teacher: [
    { id: 'home', label: 'Home' },
    { id: 'register', label: 'Register' },
    { id: 'scores', label: 'Scores' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  /*
   * Attendance takes the bar slot rather than Children, because it is what a
   * parent checks weekly and Children is what they open twice a term. Children
   * is still one tap away in the menu and on the shortcuts grid.
   */
  pg: [
    { id: 'home', label: 'Home' },
    { id: 'family-results', label: 'Results' },
    { id: 'family-attendance', label: 'Attendance' },
    { id: 'menu', label: 'Menu' },
    { id: 'profile', label: 'Profile' },
  ],
  /* Field staff have their own shell (FieldShell) with its own navigation. */
  agent: [],
};

/* ---------------------------------------------------------- laptop rail */

/**
 * What the laptop's rail lists, per role: the main jobs, not every job.
 *
 * The rail used to be four closed headings under Home, which on a laptop left
 * a tall white column with almost nothing in it. It now shows each section
 * open with its main jobs listed, and it must never scroll — a navigation you
 * have to scroll is one you stop reading. So this is a shortlist, in the same
 * frequency order as the catalogue, and everything else stays one click away
 * in All actions.
 *
 * `extra` marks the few that only show on a screen tall enough for them (see
 * `.rail-extra` in index.css), so a 768px laptop gets the short list and a
 * 1080px monitor the fuller one, and neither scrolls.
 */
export interface RailPick {
  id: string;
  extra?: boolean;
}

const OFFICE_RAIL: RailPick[] = [
  { id: 'office-take-register' },
  { id: 'admin-register', extra: true },
  { id: 'fees' },
  { id: 'approvals' },
  { id: 'office-scores' },
  { id: 'broadsheet' },
  { id: 'office-remarks', extra: true },
  { id: 'report-cards' },
  { id: 'admin-lesson-notes' },
  { id: 'cbt', extra: true },
  { id: 'admin-scheme', extra: true },
  { id: 'students' },
  { id: 'id-cards', extra: true },
  { id: 'staff' },
  { id: 'accounts', extra: true },
  { id: 'classes' },
  { id: 'ai-credits' },
  { id: 'settings', extra: true },
];

export const RAIL: Record<Role, RailPick[]> = {
  owner: [
    { id: 'owner-schools' },
    { id: 'owner-enquiries' },
    { id: 'owner-crm' },
    { id: 'owner-proposals' },
    { id: 'owner-pricing' },
    { id: 'owner-field-staff' },
    { id: 'owner-hr' },
    { id: 'owner-company' },
    { id: 'owner-ai' },
    { id: 'owner-notices' },
    { id: 'owner-website' },
    { id: 'owner-blog' },
    { id: 'owner-certificates' },
  ],
  superadmin: OFFICE_RAIL,
  admin: OFFICE_RAIL,
  teacher: [
    { id: 'ai-guide' },
    { id: 'register' },
    { id: 'scores' },
    { id: 'lesson-notes-teacher' },
    { id: 'remarks' },
    { id: 'questions' },
    { id: 'cbt-teacher', extra: true },
    { id: 'scheme' },
    { id: 'my-classes' },
  ],
  pg: [{ id: 'family-results' }, { id: 'family-attendance' }, { id: 'family-fees' }, { id: 'family-children' }],
  agent: [],
};

/** The rail's shortlist, grouped under the sections it belongs to, in section order. */
export function railFor(role: Role): { group: ActionGroup; items: { action: AppAction; extra: boolean }[] }[] {
  /*
   * EVERY action, not a shortlist. The All actions page is gone, so the rail
   * is the complete index on a laptop (the menu sheet is on a phone). The
   * picks in RAIL keep their order at the top of each group; anything not
   * picked follows in catalogue order. The rail scrolls, so nothing is hidden.
   */
  const picked = RAIL[role]
    .map((pick) => actionById(pick.id))
    .filter((a): a is AppAction => Boolean(a && a.roles.includes(role)));
  const seen = new Set(picked.map((a) => a.id));
  const picks = [...picked, ...actionsForRole(role).filter((a) => !seen.has(a.id))].map((action) => ({ action, extra: false }));
  return GROUP_ORDER.map((group) => ({ group, items: picks.filter((pick) => pick.action.group === group) })).filter(
    (section) => section.items.length > 0,
  );
}

/* ------------------------------------------------------ the saved ordering */

