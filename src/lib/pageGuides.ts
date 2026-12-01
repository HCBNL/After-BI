/**
 * What the (i) at the top right of a page says.
 *
 * It replaces the old first-time tour. A page with a few things worth knowing
 * gets a short story here (slides that play on their own, tap to move on,
 * hold to pause); every other page gets one card made from its own
 * description. Keyed by the page's address, so the guide is the same in
 * English and French and each role's home has its own.
 *
 * KEEP IT TRUE: every sentence names a real thing on that screen. When a
 * screen changes, its slides change in the same commit. The text passes
 * through t(), so every sentence needs its French in dictionaries/fr.ts.
 */

export interface GuideSlide {
  title: string;
  body: string;
}

/* Said on every home screen, after that role's own slides. */
const EVERY_HOME: GuideSlide[] = [
  {
    title: 'Getting around',
    body: 'On a phone, the bar at the bottom: Home brings you back here and Menu opens everything else. On a laptop, the menu down the left. Ctrl K searches it and Ctrl B folds it.',
  },
  {
    title: 'The flower button',
    body: 'Bottom right: language, light or dark mode, your home screen and, on a laptop, full screen.',
  },
  {
    title: 'Help on every page',
    body: 'Every screen has this (i) at the top right. Tap it for a short guide to that page.',
  },
];

const OFFICE_HOME: GuideSlide[] = [
  {
    title: 'Your school at a glance',
    body: 'Your shortcuts or your three numbers sit on the red panel: the roll, the report cards built this term, and what is waiting for you to approve. Choose which in Home screen, inside the flower button.',
  },
  {
    title: 'Start with Set up school',
    body: 'If the school is new, it is the whole thing in order: the term, classes, subjects, teachers, sign-ins, students and the schemes of work. Each one needs the one before it, and the list ticks itself off.',
  },
  {
    title: 'What needs you',
    body: 'Your To do list comes from the school’s records and ticks itself off as the work gets done.',
  },
];

const TEACHER_HOME: GuideSlide[] = [
  {
    title: 'The register comes first',
    body: 'It is the first shortcut because it is the one thing that has to happen this morning. Everyone starts present: you tap only the children who are away. Then marks, lesson notes and your scheme of work.',
  },
  {
    title: 'What needs you',
    body: 'Your To do list comes from the school’s records and ticks itself off as the work gets done.',
  },
];

const FAMILY_HOME: GuideSlide[] = [
  {
    title: 'Your child, at a glance',
    body: 'Their attendance this term, the report cards you can read, and the children on this account.',
  },
  {
    title: 'No code to enter',
    body: 'The report card opens the moment the school publishes it. Attendance shows which days your child was away. My children is where you correct a phone number or a blood group.',
  },
];

const OWNER_HOME: GuideSlide[] = [
  {
    title: 'The platform, in three numbers',
    body: 'How many schools are on it, what they are worth a month, and how many GetSchool AI credits are left across all of them.',
  },
  {
    title: 'Two jobs, in two sections',
    body: 'Platform is the business: the schools, enquiries, pricing and credits. Content is what everybody sees: the notice above every home screen, the website and the blog.',
  },
  {
    title: 'New schools',
    body: 'Every Create school request lands in Enquiries with a name, school, phone and email. The team calls each one within 24 hours.',
  },
];

const FIELD_HOME: GuideSlide[] = [
  {
    title: 'Your office',
    body: 'HR for your pay and clock in, CRM for the schools you are following up, Company info and your cards.',
  },
  {
    title: 'Your showcase',
    body: 'Sample report cards, lesson notes, test papers and proposals to show a school what GetSchool does.',
  },
];

export const PAGE_GUIDES: Record<string, GuideSlide[]> = {
  '/portal/admin': [...OFFICE_HOME, ...EVERY_HOME],
  '/portal/teacher': [...TEACHER_HOME, ...EVERY_HOME],
  '/portal/family': [...FAMILY_HOME, ...EVERY_HOME],
  '/portal/owner': [...OWNER_HOME, ...EVERY_HOME],
  '/portal/field': [...FIELD_HOME, ...EVERY_HOME],
  '/portal/admin/setup': [
    {
      title: 'In order, top to bottom',
      body: 'The term, classes, subjects, teachers, sign-ins, students, then the schemes of work. Each step needs the one before it.',
    },
    {
      title: 'It ticks itself off',
      body: 'Nothing here is ticked by hand. A step is done when the school’s records say it is.',
    },
  ],
  '/portal/teacher/take-register': [
    {
      title: 'Everyone starts present',
      body: 'Tap only the children who are not here: once for absent, again for late.',
    },
    {
      title: 'Sending is final',
      body: 'A sent register cannot be changed. Only a super administrator can amend it.',
    },
  ],
  '/portal/owner/enquiries': [
    {
      title: 'Every request, in one place',
      body: 'Create school requests and walkthrough bookings from the website land here, whether or not the email went through.',
    },
    {
      title: 'Call within 24 hours',
      body: 'Each school was told the team would call within 24 hours. The phone number is on every row.',
    },
  ],
};

/** The slides for a page: its own story, or one card from its description. */
export function guideSlides(path: string, title: string, description?: string): GuideSlide[] {
  const key = path.length > 1 ? path.replace(/\/+$/, '') : path;
  return PAGE_GUIDES[key] ?? (description ? [{ title, body: description }] : []);
}
