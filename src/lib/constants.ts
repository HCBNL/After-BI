import type { SchoolSection, SchoolSettings, Stream } from '@/types';
import { ASSESSMENT_WEIGHTS } from './grading';

/**
 * How to reach GetSchool itself — not any school on it.
 *
 * One constant rather than the string typed into each page, because it appears
 * on the footer, in the demo confirmation, and on anything that has to say
 * "write to us" — and an address that is right in three places and stale in the
 * fourth is worse than no address at all.
 */
export const SUPPORT_EMAIL = 'info@getschool.app';

/**
 * GetSchool's own WhatsApp line (0915 957 6184), in the international form a
 * wa.me link needs. Behind the green floating button on the website and in
 * the staff portal. The website uses the address in Owner → Website instead
 * when one is set there.
 */
export const SUPPORT_WHATSAPP = '2349159576184';

/**
 * What the app shows for the ~200 ms before `settings/school` arrives.
 *
 * Not a sample school, and nothing reads it once the real settings load: the
 * only job of these values is to stop the first paint being a page of blanks.
 * Everything real is typed by an administrator in Settings → Brand, and a fresh
 * project that has never been set up shows exactly this — placeholder-shaped,
 * so it is obvious it has not been filled in yet.
 */
export const SCHOOL: SchoolSettings = {
  name: 'Your School',
  shortName: 'SCH',
  motto: '',
  logoURL: '',
  address: '',
  city: '',
  state: '',
  phone: [],
  email: '',
  website: 'getschool.app',
  principalName: '',
  proprietorName: '',
  established: new Date().getFullYear(),
  gradingScale: 'secondary',
  assessmentWeights: ASSESSMENT_WEIGHTS,
};

/**
 * Every class level a school runs, in progression order. Seventeen of them,
 * and not one letter after any of them.
 *
 * NO ARMS. NOT ANYWHERE.
 *
 * Nursery 1A, Nursery 1B, Primary 3C. They are gone, and this list is the
 * reason they cannot come back: a class is a year group, the year group is the
 * whole of its identity, and every screen in the app reads from here.
 *
 * Most Nigerian schools do not stream at all, and the ones that do are running
 * a register, not a curriculum — an arm changes which room a child sits in and
 * nothing about what they are taught, what they are marked on, or what goes on
 * their report card. Carrying it through the data model bought nothing and
 * cost a great deal: thirty-eight chips on the staff onboarding form, a class
 * list nobody could scan, and a nursery-and-primary school being offered
 * "SS 3B" on the screen where it admits a three-year-old.
 *
 * `mergeArms()` in db.ts folds any that survive from an older build back into
 * their year group, pupils and all.
 */
export const CLASS_LEVELS: { level: string; section: SchoolSection; order: number }[] = [
  { level: 'Toddler 1', section: 'Toddler', order: 1 },
  { level: 'Toddler 2', section: 'Toddler', order: 2 },
  { level: 'Nursery 1', section: 'Nursery', order: 3 },
  { level: 'Nursery 2', section: 'Nursery', order: 4 },
  { level: 'Nursery 3', section: 'Nursery', order: 5 },
  { level: 'Grade 1', section: 'Grade', order: 6 },
  { level: 'Grade 2', section: 'Grade', order: 7 },
  { level: 'Grade 3', section: 'Grade', order: 8 },
  { level: 'Grade 4', section: 'Grade', order: 9 },
  { level: 'Grade 5', section: 'Grade', order: 10 },
  { level: 'Grade 6', section: 'Grade', order: 11 },
  { level: 'JSS 1', section: 'Junior', order: 12 },
  { level: 'JSS 2', section: 'Junior', order: 13 },
  { level: 'JSS 3', section: 'Junior', order: 14 },
  { level: 'SS 1', section: 'Secondary', order: 15 },
  { level: 'SS 2', section: 'Secondary', order: 16 },
  { level: 'SS 3', section: 'Secondary', order: 17 },
];

export const SECTIONS: SchoolSection[] = [
  'Toddler',
  'Nursery',
  'Grade',
  'Junior',
  'Secondary',
];


export const STREAMS: Stream[] = ['Science', 'Arts', 'Commercial'];

export const HOUSES = ['Red', 'Blue', 'Green', 'Yellow'] as const;

export const NIGERIAN_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno',
  'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT', 'Gombe', 'Imo',
  'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa',
  'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba',
  'Yobe', 'Zamfara',
];

