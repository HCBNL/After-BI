/**
 * Every country in Africa, and the curriculum a school there starts from.
 *
 * All 54 members of the African Union, alphabetically. A country whose own
 * curriculum is in `presets.ts` points at it; the rest point at the regional
 * template closest to how their schools are actually organised, which the
 * interface labels as a starting point rather than as the national
 * curriculum. The difference is in `Curriculum.basis`, and it is shown.
 *
 * WHY THE LIST IS COMPLETE EVEN THOUGH THE DATA IS NOT
 *
 * A picker that holds twelve countries tells a proprietor in Malawi that the
 * product is not for them. A picker that holds all of them, with an honest
 * label on the ones we have not researched, tells them the truth and lets
 * them get on with it. The template is a scaffold they edit in ten minutes;
 * an absent country is a closed door.
 *
 * `frenchName` is here because the French edition of the site needs the list
 * in French, and a country's name is the one string no dictionary should be
 * asked to carry — it belongs beside the country.
 */

import type { Country } from './types';

export const COUNTRIES: Country[] = [
  { code: 'DZ', name: 'Algeria', frenchName: 'Algérie', curricula: ['north-africa'] },
  { code: 'AO', name: 'Angola', frenchName: 'Angola', curricula: ['lusophone'] },
  { code: 'BJ', name: 'Benin', frenchName: 'Bénin', curricula: ['francophone'] },
  { code: 'BW', name: 'Botswana', frenchName: 'Botswana', curricula: ['anglophone'] },
  { code: 'BF', name: 'Burkina Faso', frenchName: 'Burkina Faso', curricula: ['francophone'] },
  { code: 'BI', name: 'Burundi', frenchName: 'Burundi', curricula: ['francophone', 'east-africa'] },
  { code: 'CV', name: 'Cabo Verde', frenchName: 'Cabo Verde', curricula: ['lusophone'] },
  { code: 'CM', name: 'Cameroon', frenchName: 'Cameroun', curricula: ['cm-en', 'cm-fr'] },
  { code: 'CF', name: 'Central African Republic', frenchName: 'République centrafricaine', curricula: ['francophone'] },
  { code: 'TD', name: 'Chad', frenchName: 'Tchad', curricula: ['francophone'] },
  { code: 'KM', name: 'Comoros', frenchName: 'Comores', curricula: ['francophone'] },
  { code: 'CG', name: 'Congo (Republic)', frenchName: 'Congo (République)', curricula: ['francophone'] },
  { code: 'CD', name: 'Congo (DR)', frenchName: 'Congo (RD)', curricula: ['francophone'] },
  { code: 'CI', name: "Côte d'Ivoire", frenchName: "Côte d'Ivoire", curricula: ['ci'] },
  { code: 'DJ', name: 'Djibouti', frenchName: 'Djibouti', curricula: ['francophone'] },
  { code: 'EG', name: 'Egypt', frenchName: 'Égypte', curricula: ['eg'] },
  { code: 'GQ', name: 'Equatorial Guinea', frenchName: 'Guinée équatoriale', curricula: ['lusophone', 'francophone'] },
  { code: 'ER', name: 'Eritrea', frenchName: 'Érythrée', curricula: ['east-africa'] },
  { code: 'SZ', name: 'Eswatini', frenchName: 'Eswatini', curricula: ['anglophone'] },
  { code: 'ET', name: 'Ethiopia', frenchName: 'Éthiopie', curricula: ['east-africa'] },
  { code: 'GA', name: 'Gabon', frenchName: 'Gabon', curricula: ['francophone'] },
  { code: 'GM', name: 'Gambia', frenchName: 'Gambie', curricula: ['anglophone'] },
  { code: 'GH', name: 'Ghana', frenchName: 'Ghana', curricula: ['gh'] },
  { code: 'GN', name: 'Guinea', frenchName: 'Guinée', curricula: ['francophone'] },
  { code: 'GW', name: 'Guinea-Bissau', frenchName: 'Guinée-Bissau', curricula: ['lusophone'] },
  { code: 'KE', name: 'Kenya', frenchName: 'Kenya', curricula: ['ke'] },
  { code: 'LS', name: 'Lesotho', frenchName: 'Lesotho', curricula: ['anglophone'] },
  { code: 'LR', name: 'Liberia', frenchName: 'Libéria', curricula: ['anglophone'] },
  { code: 'LY', name: 'Libya', frenchName: 'Libye', curricula: ['north-africa'] },
  { code: 'MG', name: 'Madagascar', frenchName: 'Madagascar', curricula: ['francophone'] },
  { code: 'MW', name: 'Malawi', frenchName: 'Malawi', curricula: ['anglophone'] },
  { code: 'ML', name: 'Mali', frenchName: 'Mali', curricula: ['francophone'] },
  { code: 'MR', name: 'Mauritania', frenchName: 'Mauritanie', curricula: ['north-africa'] },
  { code: 'MU', name: 'Mauritius', frenchName: 'Maurice', curricula: ['anglophone', 'francophone'] },
  { code: 'MA', name: 'Morocco', frenchName: 'Maroc', curricula: ['ma'] },
  { code: 'MZ', name: 'Mozambique', frenchName: 'Mozambique', curricula: ['lusophone'] },
  { code: 'NA', name: 'Namibia', frenchName: 'Namibie', curricula: ['anglophone'] },
  { code: 'NE', name: 'Niger', frenchName: 'Niger', curricula: ['francophone'] },
  { code: 'NG', name: 'Nigeria', frenchName: 'Nigéria', curricula: ['ng'] },
  { code: 'RW', name: 'Rwanda', frenchName: 'Rwanda', curricula: ['rw'] },
  { code: 'ST', name: 'São Tomé and Príncipe', frenchName: 'Sao Tomé-et-Principe', curricula: ['lusophone'] },
  { code: 'SN', name: 'Senegal', frenchName: 'Sénégal', curricula: ['sn'] },
  { code: 'SC', name: 'Seychelles', frenchName: 'Seychelles', curricula: ['anglophone', 'francophone'] },
  { code: 'SL', name: 'Sierra Leone', frenchName: 'Sierra Leone', curricula: ['anglophone'] },
  { code: 'SO', name: 'Somalia', frenchName: 'Somalie', curricula: ['east-africa'] },
  { code: 'ZA', name: 'South Africa', frenchName: 'Afrique du Sud', curricula: ['za'] },
  { code: 'SS', name: 'South Sudan', frenchName: 'Soudan du Sud', curricula: ['east-africa'] },
  { code: 'SD', name: 'Sudan', frenchName: 'Soudan', curricula: ['north-africa'] },
  { code: 'TZ', name: 'Tanzania', frenchName: 'Tanzanie', curricula: ['tz'] },
  { code: 'TG', name: 'Togo', frenchName: 'Togo', curricula: ['francophone'] },
  { code: 'TN', name: 'Tunisia', frenchName: 'Tunisie', curricula: ['north-africa'] },
  { code: 'UG', name: 'Uganda', frenchName: 'Ouganda', curricula: ['ug'] },
  { code: 'ZM', name: 'Zambia', frenchName: 'Zambie', curricula: ['anglophone'] },
  { code: 'ZW', name: 'Zimbabwe', frenchName: 'Zimbabwe', curricula: ['anglophone'] },
];

/** The country a school is in unless it says otherwise. */
export const DEFAULT_COUNTRY = 'NG';
