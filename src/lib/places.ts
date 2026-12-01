/**
 * Where a school is, picked from a list rather than typed.
 *
 * WHY THIS EXISTS
 *
 * A field staff member typing a location by hand produces "Lagos", "lagos",
 * "Lag", "Lagos State", "Ikeja Lagos" and "L.S." for the same place, and
 * nobody finds out until somebody tries to count how many schools are in
 * Lagos and gets six answers. The cost is not the typing, it is that the
 * data can never be grouped, filtered or reported on afterwards — and a CRM
 * whose rows cannot be grouped by place is a notebook.
 *
 * So the country and its first-level division are CHOSEN, always, from the
 * lists below. What stays free text is the part no list can hold: the school's
 * own name, and its street address and neighbourhood. That is the line: the
 * administrative place is a code, everything below it is prose.
 *
 * THE COUNTRY LIST IS NOT HERE, DELIBERATELY
 *
 * `lib/curricula/countries.ts` already holds every African Union member with
 * its ISO code, its English and French names and the curriculum its schools
 * start from. A second list of countries would drift from it within a month.
 * This file adds one thing to that list — what the divisions inside each
 * country are called and what they are — keyed by the same ISO code.
 *
 * WHAT A DIVISION IS CALLED VARIES, AND THAT MATTERS
 *
 * Nigeria has States, Kenya has Counties, Ghana and Tanzania have Regions,
 * South Africa and Rwanda have Provinces, Benin has Departments. Labelling a
 * Kenyan county "State" is the kind of small wrongness that tells a user the
 * product was not built for them, so the noun travels with the list.
 *
 * NOT EVERY COUNTRY IS COVERED, AND THE GAP IS HONEST
 *
 * Fifty-four countries, several of which have redrawn their regions in the
 * last few years. A list that is confidently wrong is worse than no list: it
 * puts a school in a province that was dissolved. So the countries below are
 * the ones whose divisions are settled and verifiable; everywhere else the
 * form asks for the division as text and says what it wants. Adding a country
 * is one entry here and nothing else — no screen changes.
 */

import { COUNTRIES } from './curricula/countries';

export interface Divisions {
  /** What one of them is called, in the singular: "State", "County". */
  noun: string;
  /** The same, in French — the form is bilingual and a label is not data. */
  frenchNoun: string;
  /** Every one of them, alphabetically. */
  list: readonly string[];
}

/* Re-exported so a screen needs one import for the whole subject. */
export { COUNTRIES };

export const DIVISIONS: Record<string, Divisions> = {
  NG: {
    noun: 'State',
    frenchNoun: 'État',
    list: [
      'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno',
      'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'Federal Capital Territory',
      'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara',
      'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers',
      'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
    ],
  },
  GH: {
    noun: 'Region',
    frenchNoun: 'Région',
    list: [
      'Ahafo', 'Ashanti', 'Bono', 'Bono East', 'Central', 'Eastern', 'Greater Accra',
      'North East', 'Northern', 'Oti', 'Savannah', 'Upper East', 'Upper West', 'Volta',
      'Western', 'Western North',
    ],
  },
  KE: {
    noun: 'County',
    frenchNoun: 'Comté',
    list: [
      'Baringo', 'Bomet', 'Bungoma', 'Busia', 'Elgeyo-Marakwet', 'Embu', 'Garissa',
      'Homa Bay', 'Isiolo', 'Kajiado', 'Kakamega', 'Kericho', 'Kiambu', 'Kilifi',
      'Kirinyaga', 'Kisii', 'Kisumu', 'Kitui', 'Kwale', 'Laikipia', 'Lamu', 'Machakos',
      'Makueni', 'Mandera', 'Marsabit', 'Meru', 'Migori', 'Mombasa', 'Murang’a',
      'Nairobi', 'Nakuru', 'Nandi', 'Narok', 'Nyamira', 'Nyandarua', 'Nyeri', 'Samburu',
      'Siaya', 'Taita-Taveta', 'Tana River', 'Tharaka-Nithi', 'Trans Nzoia', 'Turkana',
      'Uasin Gishu', 'Vihiga', 'Wajir', 'West Pokot',
    ],
  },
  UG: {
    /*
     * Regions, not districts. Uganda has over 140 districts and the number
     * changes most years; the four regions are stable, and they are the unit
     * a sales territory is actually drawn in.
     */
    noun: 'Region',
    frenchNoun: 'Région',
    list: ['Central', 'Eastern', 'Northern', 'Western'],
  },
  TZ: {
    noun: 'Region',
    frenchNoun: 'Région',
    list: [
      'Arusha', 'Dar es Salaam', 'Dodoma', 'Geita', 'Iringa', 'Kagera', 'Katavi', 'Kigoma',
      'Kilimanjaro', 'Lindi', 'Manyara', 'Mara', 'Mbeya', 'Morogoro', 'Mtwara', 'Mwanza',
      'Njombe', 'Pemba North', 'Pemba South', 'Pwani', 'Rukwa', 'Ruvuma', 'Shinyanga',
      'Simiyu', 'Singida', 'Songwe', 'Tabora', 'Tanga', 'Zanzibar North', 'Zanzibar South',
      'Zanzibar Urban/West',
    ],
  },
  RW: {
    noun: 'Province',
    frenchNoun: 'Province',
    list: ['Eastern', 'Kigali', 'Northern', 'Southern', 'Western'],
  },
  ZA: {
    noun: 'Province',
    frenchNoun: 'Province',
    list: [
      'Eastern Cape', 'Free State', 'Gauteng', 'KwaZulu-Natal', 'Limpopo', 'Mpumalanga',
      'North West', 'Northern Cape', 'Western Cape',
    ],
  },
  CM: {
    noun: 'Region',
    frenchNoun: 'Région',
    list: [
      'Adamawa', 'Centre', 'East', 'Far North', 'Littoral', 'North', 'North West', 'South',
      'South West', 'West',
    ],
  },
  ZM: {
    noun: 'Province',
    frenchNoun: 'Province',
    list: [
      'Central', 'Copperbelt', 'Eastern', 'Luapula', 'Lusaka', 'Muchinga', 'North-Western',
      'Northern', 'Southern', 'Western',
    ],
  },
  ZW: {
    noun: 'Province',
    frenchNoun: 'Province',
    list: [
      'Bulawayo', 'Harare', 'Manicaland', 'Mashonaland Central', 'Mashonaland East',
      'Mashonaland West', 'Masvingo', 'Matabeleland North', 'Matabeleland South', 'Midlands',
    ],
  },
  BW: {
    noun: 'District',
    frenchNoun: 'District',
    list: [
      'Central', 'Chobe', 'Ghanzi', 'Kgalagadi', 'Kgatleng', 'Kweneng', 'North East',
      'North West', 'South East', 'Southern',
    ],
  },
  NA: {
    noun: 'Region',
    frenchNoun: 'Région',
    list: [
      'Erongo', 'Hardap', 'ǁKaras', 'Kavango East', 'Kavango West', 'Khomas', 'Kunene',
      'Ohangwena', 'Omaheke', 'Omusati', 'Oshana', 'Oshikoto', 'Otjozondjupa', 'Zambezi',
    ],
  },
  MW: {
    noun: 'District',
    frenchNoun: 'District',
    list: [
      'Balaka', 'Blantyre', 'Chikwawa', 'Chiradzulu', 'Chitipa', 'Dedza', 'Dowa', 'Karonga',
      'Kasungu', 'Likoma', 'Lilongwe', 'Machinga', 'Mangochi', 'Mchinji', 'Mulanje',
      'Mwanza', 'Mzimba', 'Neno', 'Nkhata Bay', 'Nkhotakota', 'Nsanje', 'Ntcheu',
      'Ntchisi', 'Phalombe', 'Rumphi', 'Salima', 'Thyolo', 'Zomba',
    ],
  },
  SN: {
    noun: 'Region',
    frenchNoun: 'Région',
    list: [
      'Dakar', 'Diourbel', 'Fatick', 'Kaffrine', 'Kaolack', 'Kédougou', 'Kolda', 'Louga',
      'Matam', 'Saint-Louis', 'Sédhiou', 'Tambacounda', 'Thiès', 'Ziguinchor',
    ],
  },
  CI: {
    noun: 'District',
    frenchNoun: 'District',
    list: [
      'Abidjan', 'Bas-Sassandra', 'Comoé', 'Denguélé', 'Gôh-Djiboua', 'Lacs', 'Lagunes',
      'Montagnes', 'Sassandra-Marahoué', 'Savanes', 'Vallée du Bandama', 'Woroba',
      'Yamoussoukro', 'Zanzan',
    ],
  },
  SL: {
    noun: 'Province',
    frenchNoun: 'Province',
    list: ['Eastern', 'North West', 'Northern', 'Southern', 'Western Area'],
  },
  LR: {
    noun: 'County',
    frenchNoun: 'Comté',
    list: [
      'Bomi', 'Bong', 'Gbarpolu', 'Grand Bassa', 'Grand Cape Mount', 'Grand Gedeh',
      'Grand Kru', 'Lofa', 'Margibi', 'Maryland', 'Montserrado', 'Nimba', 'River Cess',
      'River Gee', 'Sinoe',
    ],
  },
  GM: {
    noun: 'Region',
    frenchNoun: 'Région',
    list: ['Banjul', 'Central River', 'Kanifing', 'Lower River', 'North Bank', 'Upper River', 'West Coast'],
  },
  TG: {
    noun: 'Region',
    frenchNoun: 'Région',
    list: ['Centrale', 'Kara', 'Maritime', 'Plateaux', 'Savanes'],
  },
  BJ: {
    noun: 'Department',
    frenchNoun: 'Département',
    list: [
      'Alibori', 'Atacora', 'Atlantique', 'Borgou', 'Collines', 'Couffo', 'Donga', 'Littoral',
      'Mono', 'Ouémé', 'Plateau', 'Zou',
    ],
  },
  EG: {
    noun: 'Governorate',
    frenchNoun: 'Gouvernorat',
    list: [
      'Alexandria', 'Aswan', 'Asyut', 'Beheira', 'Beni Suef', 'Cairo', 'Dakahlia', 'Damietta',
      'Faiyum', 'Gharbia', 'Giza', 'Ismailia', 'Kafr El Sheikh', 'Luxor', 'Matrouh', 'Minya',
      'Monufia', 'New Valley', 'North Sinai', 'Port Said', 'Qalyubia', 'Qena', 'Red Sea',
      'Sharqia', 'Sohag', 'South Sinai', 'Suez',
    ],
  },
  MA: {
    noun: 'Region',
    frenchNoun: 'Région',
    list: [
      'Béni Mellal-Khénifra', 'Casablanca-Settat', 'Dakhla-Oued Ed-Dahab', 'Drâa-Tafilalet',
      'Fès-Meknès', 'Guelmim-Oued Noun', 'Laâyoune-Sakia El Hamra', 'Marrakesh-Safi',
      'Oriental', 'Rabat-Salé-Kénitra', 'Souss-Massa', 'Tanger-Tetouan-Al Hoceima',
    ],
  },
};

/** The country a school sells in, by default, until somebody picks another. */
export const DEFAULT_PLACE_COUNTRY = 'NG';

/** The divisions of a country, or null where the list is not settled. */
export const divisionsOf = (code: string | undefined): Divisions | null =>
  (code && DIVISIONS[code]) || null;

/** A country's English name, or the code itself if it is not one we know. */
export function countryName(code: string | undefined): string {
  if (!code) return '';
  return COUNTRIES.find((c) => c.code === code)?.name ?? code;
}

/**
 * "Lagos, Nigeria" — the place, for a list or a row.
 *
 * Empty when neither is set, rather than a lone comma: a row that reads ", "
 * is how a reader learns to stop trusting a column.
 */
export function placeLabel(countryCode?: string, division?: string): string {
  return [division, countryName(countryCode)].filter(Boolean).join(', ');
}
