/**
 * What a national curriculum looks like to this app.
 *
 * THE ONE CONSTRAINT EVERYTHING HERE OBEYS
 *
 * Every country's ladder maps onto the five sections the product already
 * has — Toddler, Nursery, Grade, Junior, Secondary. That is not laziness: the
 * grading policy, the report card, the stream picker, the broadsheet and the
 * permission table are all written against those five, and a sixth would mean
 * touching every one of them.
 *
 * What changes per country is the NAMES of the year groups inside a section
 * and the subjects taught there. Ghana's Junior section holds Basic 7 to
 * Basic 9, Kenya's holds Grade 7 to Grade 9, Senegal's holds 6ème to 3ème.
 * Same shape, different words, which is exactly the part a school notices.
 *
 * WHAT `basis` IS FOR, AND WHY IT IS HONEST TO HAVE IT
 *
 * Some of these are the national curriculum, read from the ministry or the
 * examining body. Others are a regional template — a reasonable Anglophone
 * or Francophone starting point for a country whose published curriculum is
 * not something this file can claim to have. The difference matters to the
 * person setting a school up, so it is carried in the data and shown in the
 * interface rather than smoothed over. A guess presented as a fact is worse
 * than an empty box.
 */

import type { SchoolSection } from '@/types';

/** One year group, named the way that country names it. */
export interface CurriculumClass {
  /** "Basic 7", "Grade 10", "6ème", "JSS 1". */
  level: string;
  section: SchoolSection;
}

/** One subject, and where in the school it is taught. */
export interface CurriculumSubject {
  /** Three or four letters, unique within the curriculum. Becomes the doc id. */
  code: string;
  name: string;
  category: 'Core' | 'Elective' | 'Vocational' | 'Non-Academic';
  sections: SchoolSection[];
  /** Senior-secondary streams this belongs to. Absent means all of them. */
  streams?: string[];
}

export interface Curriculum {
  id: string;
  /** What a proprietor would call it: "Ghana (GES / WAEC)". */
  name: string;
  /**
   * The language the school is most likely to run in.
   *
   * Used to preselect the interface language when the school is created, not
   * to force it: a French-medium school in Cameroon and an English-medium one
   * sit under the same flag, and the office changes it in one tap.
   */
  language: 'en' | 'fr';
  /**
   * Whether this is the national curriculum or a regional starting point.
   *
   * `national` — taken from the ministry or the examining body.
   * `regional` — a template for the region, to be edited. Say so on screen.
   */
  basis: 'national' | 'regional';
  /** The examining body at the end of secondary, where there is one. */
  examBoard?: string;
  classes: CurriculumClass[];
  subjects: CurriculumSubject[];
  /** One line shown under the picker. */
  note?: string;
}

/** A country, and the curricula a school there might follow. */
export interface Country {
  /** ISO 3166-1 alpha-2. */
  code: string;
  name: string;
  /** The name in French, for the French edition of the site. */
  frenchName: string;
  /**
   * Curriculum ids, best match first.
   *
   * More than one where a country genuinely runs more than one system —
   * Cameroon's Anglophone and Francophone subsystems are the clear case, and
   * a school there picks the one it teaches.
   */
  curricula: string[];
}
