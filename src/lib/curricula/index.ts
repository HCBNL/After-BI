/**
 * Looking a curriculum up, and never failing to find one.
 *
 * Every function here returns something usable. A school whose stored
 * country code is a typo, or whose curriculum was removed from a later
 * build, gets Nigeria's — which is what every school created before this
 * existed already has, so the fallback is also the migration.
 */

import type { Country, Curriculum, CurriculumClass, CurriculumSubject } from './types';
import { COUNTRIES, DEFAULT_COUNTRY } from './countries';
import { CURRICULA, DEFAULT_CURRICULUM_ID } from './presets';

export type { Country, Curriculum, CurriculumClass, CurriculumSubject };
export { COUNTRIES, DEFAULT_COUNTRY, CURRICULA, DEFAULT_CURRICULUM_ID };

const byId = new Map(CURRICULA.map((c) => [c.id, c]));
const byCountry = new Map(COUNTRIES.map((c) => [c.code, c]));

/** The curriculum with this id, or Nigeria's. Never undefined. */
export function curriculumById(id: string | undefined): Curriculum {
  return (id && byId.get(id)) || byId.get(DEFAULT_CURRICULUM_ID)!;
}

export function countryByCode(code: string | undefined): Country | undefined {
  return code ? byCountry.get(code.toUpperCase()) : undefined;
}

/**
 * What a school in this country starts from.
 *
 * The country's first listed curriculum, unless one is named — which is how
 * a Cameroonian school picks its subsystem.
 */
export function curriculumFor(countryCode: string | undefined, curriculumId?: string): Curriculum {
  if (curriculumId) return curriculumById(curriculumId);
  const country = countryByCode(countryCode);
  return curriculumById(country?.curricula[0]);
}

/** The curricula a school in this country may choose between. */
export function curriculaFor(countryCode: string | undefined): Curriculum[] {
  const country = countryByCode(countryCode);
  if (!country) return [curriculumById(DEFAULT_CURRICULUM_ID)];
  return country.curricula.map((id) => curriculumById(id));
}

/** Countries, sorted for a picker, in the reader's language. */
export function countryOptions(lang: 'en' | 'fr' = 'en'): { code: string; label: string }[] {
  return COUNTRIES.map((c) => ({ code: c.code, label: lang === 'fr' ? c.frenchName : c.name })).sort((a, b) =>
    a.label.localeCompare(b.label, lang),
  );
}

