/**
 * The curricula themselves.
 *
 * Thirteen national systems, read from the ministry or the examining body,
 * and five regional templates for the countries the national data does not
 * cover. Every one of the 54 countries in `countries.ts` points at something
 * in here, and every one of them is editable by the school afterwards — this
 * is a starting point, not a ruling.
 *
 * HOW TO ADD A COUNTRY'S REAL CURRICULUM
 *
 * Copy the nearest regional template, rename the year groups to what that
 * country calls them, correct the subject list, set `basis: 'national'` and
 * name the `examBoard`. Then point the country at it in `countries.ts`. The
 * five sections never change; see the note in `types.ts` for why.
 *
 * SUBJECT CODES
 *
 * Three or four letters, unique within one curriculum, and they become the
 * subject document's id (`sub-<code>`). They are never shown to a user, so
 * they stay in English even in the French curricula — a French school sees
 * "Mathématiques", and the document underneath is `sub-mth`. Keeping the
 * codes stable across curricula is what lets a school change country later
 * without every subject becoming a new document.
 */

import type { Curriculum } from './types';

/* ====================================================== shared ladders */

/** Nursery through senior secondary, the Anglophone West African shape. */
const WAEC_CLASSES = (primary: (n: number) => string, junior: (n: number) => string, senior: (n: number) => string) => [
  { level: 'Toddler 1', section: 'Toddler' as const },
  { level: 'Toddler 2', section: 'Toddler' as const },
  { level: 'Nursery 1', section: 'Nursery' as const },
  { level: 'Nursery 2', section: 'Nursery' as const },
  { level: 'Nursery 3', section: 'Nursery' as const },
  ...[1, 2, 3, 4, 5, 6].map((n) => ({ level: primary(n), section: 'Grade' as const })),
  ...[1, 2, 3].map((n) => ({ level: junior(n), section: 'Junior' as const })),
  ...[1, 2, 3].map((n) => ({ level: senior(n), section: 'Secondary' as const })),
];

/** Maternelle, élémentaire, collège, lycée — the French-system shape. */
const FRANCOPHONE_CLASSES = [
  { level: 'Crèche', section: 'Toddler' as const },
  { level: 'Petite Section', section: 'Nursery' as const },
  { level: 'Moyenne Section', section: 'Nursery' as const },
  { level: 'Grande Section', section: 'Nursery' as const },
  { level: 'CI', section: 'Grade' as const },
  { level: 'CP', section: 'Grade' as const },
  { level: 'CE1', section: 'Grade' as const },
  { level: 'CE2', section: 'Grade' as const },
  { level: 'CM1', section: 'Grade' as const },
  { level: 'CM2', section: 'Grade' as const },
  { level: '6ème', section: 'Junior' as const },
  { level: '5ème', section: 'Junior' as const },
  { level: '4ème', section: 'Junior' as const },
  { level: '3ème', section: 'Junior' as const },
  { level: '2nde', section: 'Secondary' as const },
  { level: '1ère', section: 'Secondary' as const },
  { level: 'Terminale', section: 'Secondary' as const },
];

/** Grade 1 to Grade 12 straight through, the East and Southern African shape. */
const GRADE_CLASSES = (prePrimary: string[]) => [
  { level: 'Playgroup', section: 'Toddler' as const },
  ...prePrimary.map((level) => ({ level, section: 'Nursery' as const })),
  ...[1, 2, 3, 4, 5, 6].map((n) => ({ level: `Grade ${n}`, section: 'Grade' as const })),
  ...[7, 8, 9].map((n) => ({ level: `Grade ${n}`, section: 'Junior' as const })),
  ...[10, 11, 12].map((n) => ({ level: `Grade ${n}`, section: 'Secondary' as const })),
];

/* ============================================= subjects used repeatedly */

const EARLY = ['Toddler', 'Nursery'] as const;
const ALL = ['Toddler', 'Nursery', 'Grade', 'Junior', 'Secondary'] as const;

/* ===================================================== West Africa */

const NIGERIA: Curriculum = {
  id: 'ng',
  name: 'Nigeria — NERDC',
  language: 'en',
  basis: 'national',
  examBoard: 'WAEC / NECO',
  note: 'The nine-year Basic Education curriculum, then senior secondary by stream.',
  classes: WAEC_CLASSES((n) => `Grade ${n}`, (n) => `JSS ${n}`, (n) => `SS ${n}`),
  subjects: [
    { code: 'ENG', name: 'English Language', category: 'Core', sections: [...ALL] },
    { code: 'MTH', name: 'Mathematics', category: 'Core', sections: [...ALL] },
    { code: 'CIV', name: 'Civic Education', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'CMP', name: 'Computer Studies', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'CRS', name: 'Christian Religious Studies', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'IRS', name: 'Islamic Religious Studies', category: 'Elective', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'NLG', name: 'Nigerian Language', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'PHE', name: 'Physical & Health Education', category: 'Non-Academic', sections: [...ALL] },
    { code: 'CCA', name: 'Cultural & Creative Arts', category: 'Non-Academic', sections: ['Toddler', 'Nursery', 'Grade', 'Junior'] },
    { code: 'QTR', name: 'Quantitative Reasoning', category: 'Core', sections: ['Toddler', 'Nursery', 'Grade'] },
    { code: 'VBR', name: 'Verbal Reasoning', category: 'Core', sections: ['Toddler', 'Nursery', 'Grade'] },
    { code: 'BST', name: 'Basic Science & Technology', category: 'Core', sections: ['Grade'] },
    { code: 'NVA', name: 'National Values', category: 'Core', sections: ['Grade'] },
    { code: 'BSC', name: 'Basic Science', category: 'Core', sections: ['Junior'] },
    { code: 'BTC', name: 'Basic Technology', category: 'Core', sections: ['Junior'] },
    { code: 'SOS', name: 'Social Studies', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'BUS', name: 'Business Studies', category: 'Core', sections: ['Junior'] },
    { code: 'HEC', name: 'Home Economics', category: 'Vocational', sections: ['Junior'] },
    { code: 'AGR', name: 'Agricultural Science', category: 'Vocational', sections: ['Junior', 'Secondary'] },
    { code: 'FRE', name: 'French', category: 'Elective', sections: ['Junior', 'Secondary'] },
    { code: 'PHY', name: 'Physics', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'CHE', name: 'Chemistry', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'BIO', name: 'Biology', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'FMT', name: 'Further Mathematics', category: 'Elective', sections: ['Secondary'], streams: ['Science'] },
    { code: 'LIT', name: 'Literature-in-English', category: 'Core', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'GOV', name: 'Government', category: 'Core', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'HIS', name: 'History', category: 'Elective', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'GEO', name: 'Geography', category: 'Elective', sections: ['Secondary'], streams: ['Arts', 'Science'] },
    { code: 'ECO', name: 'Economics', category: 'Core', sections: ['Secondary'], streams: ['Commercial', 'Arts'] },
    { code: 'FAC', name: 'Financial Accounting', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
    { code: 'COM', name: 'Commerce', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
  ],
};

const GHANA: Curriculum = {
  id: 'gh',
  name: 'Ghana — GES / NaCCA',
  language: 'en',
  basis: 'national',
  examBoard: 'WAEC (BECE / WASSCE)',
  note: 'Standards-based at basic level, the Common Core at Basic 7 to 9, then SHS.',
  classes: WAEC_CLASSES((n) => `Basic ${n}`, (n) => `Basic ${n + 6}`, (n) => `SHS ${n}`),
  subjects: [
    { code: 'ENG', name: 'English Language', category: 'Core', sections: [...ALL] },
    { code: 'MTH', name: 'Mathematics', category: 'Core', sections: [...ALL] },
    { code: 'GHL', name: 'Ghanaian Language', category: 'Core', sections: ['Nursery', 'Grade', 'Junior'] },
    { code: 'SCI', name: 'Science', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'SOS', name: 'Social Studies', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'RME', name: 'Religious & Moral Education', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'CMP', name: 'Computing', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'CRT', name: 'Creative Arts & Design', category: 'Non-Academic', sections: ['Nursery', 'Grade', 'Junior'] },
    { code: 'CTC', name: 'Career Technology', category: 'Vocational', sections: ['Junior'] },
    { code: 'PHE', name: 'Physical & Health Education', category: 'Non-Academic', sections: [...ALL] },
    { code: 'FRE', name: 'French', category: 'Elective', sections: ['Junior', 'Secondary'] },
    { code: 'ARB', name: 'Arabic', category: 'Elective', sections: ['Junior', 'Secondary'] },
    /* Senior high: the core every stream sits, then the electives by stream. */
    { code: 'CMA', name: 'Core Mathematics', category: 'Core', sections: ['Secondary'], streams: ['Arts', 'Commercial'] },
    { code: 'GSC', name: 'General Science', category: 'Core', sections: ['Secondary'], streams: ['Arts', 'Commercial'] },
    { code: 'AMT', name: 'Additional Mathematics', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'PHY', name: 'Physics', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'CHE', name: 'Chemistry', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'BIO', name: 'Biology', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'ELM', name: 'Elective Mathematics', category: 'Elective', sections: ['Secondary'], streams: ['Science'] },
    { code: 'LIT', name: 'Literature-in-English', category: 'Core', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'GOV', name: 'Government', category: 'Core', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'HIS', name: 'History', category: 'Elective', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'GEO', name: 'Geography', category: 'Elective', sections: ['Secondary'], streams: ['Arts', 'Science'] },
    { code: 'ECO', name: 'Economics', category: 'Core', sections: ['Secondary'], streams: ['Commercial', 'Arts'] },
    { code: 'FAC', name: 'Financial Accounting', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
    { code: 'COM', name: 'Cost Accounting', category: 'Elective', sections: ['Secondary'], streams: ['Commercial'] },
    { code: 'BMG', name: 'Business Management', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
  ],
};

/* ===================================================== East Africa */

const KENYA: Curriculum = {
  id: 'ke',
  name: 'Kenya — CBC (KICD)',
  language: 'en',
  basis: 'national',
  examBoard: 'KNEC',
  note: 'Competency-Based Curriculum: learning areas rather than subjects, rationalised in 2024.',
  classes: GRADE_CLASSES(['PP1', 'PP2']),
  subjects: [
    { code: 'ENG', name: 'English', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'KIS', name: 'Kiswahili', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'MTH', name: 'Mathematics', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'LNG', name: 'Language Activities', category: 'Core', sections: [...EARLY] },
    { code: 'MTA', name: 'Mathematics Activities', category: 'Core', sections: [...EARLY] },
    { code: 'ENV', name: 'Environmental Activities', category: 'Core', sections: ['Toddler', 'Nursery', 'Grade'] },
    { code: 'CRA', name: 'Creative Activities', category: 'Non-Academic', sections: [...EARLY] },
    { code: 'IND', name: 'Indigenous Language', category: 'Core', sections: ['Grade'] },
    { code: 'REL', name: 'Religious Education', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'AGN', name: 'Agriculture and Nutrition', category: 'Core', sections: ['Grade'] },
    { code: 'SOS', name: 'Social Studies', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'SCT', name: 'Science and Technology', category: 'Core', sections: ['Grade'] },
    { code: 'CRT', name: 'Creative Arts', category: 'Non-Academic', sections: ['Grade', 'Junior'] },
    { code: 'ISC', name: 'Integrated Science', category: 'Core', sections: ['Junior'] },
    { code: 'AGR', name: 'Agriculture', category: 'Core', sections: ['Junior'] },
    { code: 'PTS', name: 'Pre-Technical Studies', category: 'Core', sections: ['Junior'] },
    { code: 'PHE', name: 'Sports and Physical Education', category: 'Non-Academic', sections: ['Junior', 'Secondary'] },
    { code: 'PHY', name: 'Physics', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'CHE', name: 'Chemistry', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'BIO', name: 'Biology', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'HIS', name: 'History and Citizenship', category: 'Core', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'GEO', name: 'Geography', category: 'Core', sections: ['Secondary'], streams: ['Arts', 'Science'] },
    { code: 'LIT', name: 'Literature in English', category: 'Core', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'BUS', name: 'Business Studies', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
    { code: 'CMP', name: 'Computer Studies', category: 'Elective', sections: ['Junior', 'Secondary'] },
  ],
};

const UGANDA: Curriculum = {
  id: 'ug',
  name: 'Uganda — NCDC',
  language: 'en',
  basis: 'national',
  examBoard: 'UNEB (PLE / UCE / UACE)',
  note: 'Seven years of primary, then O-Level and A-Level.',
  classes: [
    { level: 'Baby Class', section: 'Toddler' },
    { level: 'Middle Class', section: 'Nursery' },
    { level: 'Top Class', section: 'Nursery' },
    ...[1, 2, 3, 4, 5, 6, 7].map((n) => ({ level: `P${n}`, section: 'Grade' as const })),
    ...[1, 2, 3, 4].map((n) => ({ level: `S${n}`, section: 'Junior' as const })),
    ...[5, 6].map((n) => ({ level: `S${n}`, section: 'Secondary' as const })),
  ],
  subjects: [
    { code: 'ENG', name: 'English', category: 'Core', sections: [...ALL] },
    { code: 'MTH', name: 'Mathematics', category: 'Core', sections: [...ALL] },
    { code: 'SCI', name: 'Science', category: 'Core', sections: ['Grade'] },
    { code: 'SOS', name: 'Social Studies', category: 'Core', sections: ['Grade'] },
    { code: 'RED', name: 'Religious Education', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'LLG', name: 'Local Language', category: 'Core', sections: ['Nursery', 'Grade'] },
    { code: 'PHE', name: 'Physical Education', category: 'Non-Academic', sections: [...ALL] },
    { code: 'PHY', name: 'Physics', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'CHE', name: 'Chemistry', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'BIO', name: 'Biology', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'HIS', name: 'History', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Arts'] },
    { code: 'GEO', name: 'Geography', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Arts', 'Science'] },
    { code: 'LIT', name: 'Literature in English', category: 'Elective', sections: ['Junior', 'Secondary'], streams: ['Arts'] },
    { code: 'KIS', name: 'Kiswahili', category: 'Elective', sections: ['Junior', 'Secondary'] },
    { code: 'ENT', name: 'Entrepreneurship', category: 'Vocational', sections: ['Junior', 'Secondary'], streams: ['Commercial'] },
    { code: 'ICT', name: 'ICT', category: 'Core', sections: ['Junior', 'Secondary'] },
    { code: 'AGR', name: 'Agriculture', category: 'Vocational', sections: ['Junior', 'Secondary'] },
  ],
};

const TANZANIA: Curriculum = {
  id: 'tz',
  name: 'Tanzania — TIE',
  language: 'en',
  basis: 'national',
  examBoard: 'NECTA',
  note: 'Kiswahili-medium primary, English-medium secondary. Standard I–VII, then Form 1–6.',
  classes: [
    { level: 'Chekechea', section: 'Toddler' },
    { level: 'Pre-Primary 1', section: 'Nursery' },
    { level: 'Pre-Primary 2', section: 'Nursery' },
    ...['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'].map((n) => ({ level: `Standard ${n}`, section: 'Grade' as const })),
    ...[1, 2, 3, 4].map((n) => ({ level: `Form ${n}`, section: 'Junior' as const })),
    ...[5, 6].map((n) => ({ level: `Form ${n}`, section: 'Secondary' as const })),
  ],
  subjects: [
    { code: 'KIS', name: 'Kiswahili', category: 'Core', sections: [...ALL] },
    { code: 'ENG', name: 'English', category: 'Core', sections: [...ALL] },
    { code: 'MTH', name: 'Mathematics', category: 'Core', sections: [...ALL] },
    { code: 'SCI', name: 'Science and Technology', category: 'Core', sections: ['Grade'] },
    { code: 'SOS', name: 'Social Studies', category: 'Core', sections: ['Grade'] },
    { code: 'CIV', name: 'Civics and Moral Education', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'VOC', name: 'Vocational Skills', category: 'Vocational', sections: ['Grade'] },
    { code: 'PHE', name: 'Physical Education', category: 'Non-Academic', sections: [...ALL] },
    { code: 'PHY', name: 'Physics', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'CHE', name: 'Chemistry', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'BIO', name: 'Biology', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'HIS', name: 'History', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Arts'] },
    { code: 'GEO', name: 'Geography', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Arts', 'Science'] },
    { code: 'LIT', name: 'Literature in English', category: 'Elective', sections: ['Junior', 'Secondary'], streams: ['Arts'] },
    { code: 'COM', name: 'Commerce', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Commercial'] },
    { code: 'FAC', name: 'Book-keeping', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Commercial'] },
    { code: 'ICT', name: 'Information and Computer Studies', category: 'Elective', sections: ['Junior', 'Secondary'] },
  ],
};

const RWANDA: Curriculum = {
  id: 'rw',
  name: 'Rwanda — REB (CBC)',
  language: 'en',
  basis: 'national',
  examBoard: 'NESA',
  note: 'English-medium, competence-based. P1–P6, then O-Level S1–S3 and A-Level S4–S6.',
  classes: [
    /* As Cameroon: the crèche year is the Toddler section, and Nursery 1
       stays with the other nursery years. */
    { level: 'Crèche', section: 'Toddler' },
    { level: 'Nursery 1', section: 'Nursery' },
    { level: 'Nursery 2', section: 'Nursery' },
    { level: 'Nursery 3', section: 'Nursery' },
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ level: `P${n}`, section: 'Grade' as const })),
    ...[1, 2, 3].map((n) => ({ level: `S${n}`, section: 'Junior' as const })),
    ...[4, 5, 6].map((n) => ({ level: `S${n}`, section: 'Secondary' as const })),
  ],
  subjects: [
    { code: 'ENG', name: 'English', category: 'Core', sections: [...ALL] },
    { code: 'KIN', name: 'Kinyarwanda', category: 'Core', sections: [...ALL] },
    { code: 'MTH', name: 'Mathematics', category: 'Core', sections: [...ALL] },
    { code: 'SET', name: 'Science and Elementary Technology', category: 'Core', sections: ['Grade'] },
    { code: 'SOS', name: 'Social Studies', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'FRE', name: 'French', category: 'Elective', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'KIS', name: 'Kiswahili', category: 'Elective', sections: ['Junior', 'Secondary'] },
    { code: 'ICT', name: 'ICT', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'PHE', name: 'Physical Education and Sports', category: 'Non-Academic', sections: [...ALL] },
    { code: 'PHY', name: 'Physics', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'CHE', name: 'Chemistry', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'BIO', name: 'Biology', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'HIS', name: 'History', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Arts'] },
    { code: 'GEO', name: 'Geography', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Arts', 'Science'] },
    { code: 'LIT', name: 'Literature in English', category: 'Elective', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'ENT', name: 'Entrepreneurship', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Commercial'] },
  ],
};

/* ================================================== Southern Africa */

const SOUTH_AFRICA: Curriculum = {
  id: 'za',
  name: 'South Africa — CAPS',
  language: 'en',
  basis: 'national',
  examBoard: 'NSC (Matric) / IEB',
  note: 'Grade R to 12: Foundation, Intermediate, Senior and FET phases.',
  classes: [
    { level: 'Pre-Grade R', section: 'Toddler' },
    { level: 'Grade R', section: 'Nursery' },
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ level: `Grade ${n}`, section: 'Grade' as const })),
    ...[7, 8, 9].map((n) => ({ level: `Grade ${n}`, section: 'Junior' as const })),
    ...[10, 11, 12].map((n) => ({ level: `Grade ${n}`, section: 'Secondary' as const })),
  ],
  subjects: [
    { code: 'HLG', name: 'Home Language', category: 'Core', sections: [...ALL] },
    { code: 'FAL', name: 'First Additional Language', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'MTH', name: 'Mathematics', category: 'Core', sections: [...ALL] },
    { code: 'MLT', name: 'Mathematical Literacy', category: 'Elective', sections: ['Secondary'] },
    { code: 'LFS', name: 'Life Skills', category: 'Core', sections: ['Nursery', 'Grade'] },
    { code: 'NSC', name: 'Natural Sciences', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'SOS', name: 'Social Sciences', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'TEC', name: 'Technology', category: 'Core', sections: ['Junior'] },
    { code: 'EMS', name: 'Economic & Management Sciences', category: 'Core', sections: ['Junior'] },
    { code: 'CRT', name: 'Creative Arts', category: 'Non-Academic', sections: ['Grade', 'Junior'] },
    { code: 'LFO', name: 'Life Orientation', category: 'Core', sections: ['Junior', 'Secondary'] },
    { code: 'PHY', name: 'Physical Sciences', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'BIO', name: 'Life Sciences', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'GEO', name: 'Geography', category: 'Elective', sections: ['Secondary'], streams: ['Arts', 'Science'] },
    { code: 'HIS', name: 'History', category: 'Elective', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'ACC', name: 'Accounting', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
    { code: 'BST', name: 'Business Studies', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
    { code: 'ECO', name: 'Economics', category: 'Core', sections: ['Secondary'], streams: ['Commercial', 'Arts'] },
    { code: 'ITC', name: 'Information Technology', category: 'Elective', sections: ['Secondary'] },
    { code: 'AGR', name: 'Agricultural Sciences', category: 'Vocational', sections: ['Secondary'] },
  ],
};

/* ======================================================= Francophone */

/** The subjects common to the French-system curricula below. */
const FRANCOPHONE_SUBJECTS: Curriculum['subjects'] = [
  { code: 'FRA', name: 'Français', category: 'Core', sections: [...ALL] },
  { code: 'MTH', name: 'Mathématiques', category: 'Core', sections: [...ALL] },
  { code: 'ENG', name: 'Anglais', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
  { code: 'EVE', name: "Éveil et découverte du monde", category: 'Core', sections: [...EARLY] },
  { code: 'HGE', name: 'Histoire-Géographie', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
  { code: 'SVT', name: 'Sciences de la Vie et de la Terre', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
  { code: 'PCH', name: 'Physique-Chimie', category: 'Core', sections: ['Junior', 'Secondary'] },
  { code: 'ECM', name: 'Éducation Civique et Morale', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
  { code: 'EPS', name: 'Éducation Physique et Sportive', category: 'Non-Academic', sections: [...ALL] },
  { code: 'ART', name: 'Éducation Artistique', category: 'Non-Academic', sections: ['Nursery', 'Grade', 'Junior'] },
  { code: 'INF', name: 'Informatique', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
  { code: 'ARB', name: 'Arabe', category: 'Elective', sections: ['Grade', 'Junior', 'Secondary'] },
  { code: 'PHI', name: 'Philosophie', category: 'Core', sections: ['Secondary'] },
  { code: 'MTS', name: 'Mathématiques (série S)', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
  { code: 'LIT', name: 'Littérature', category: 'Core', sections: ['Secondary'], streams: ['Arts'] },
  { code: 'ECO', name: 'Sciences Économiques et Sociales', category: 'Core', sections: ['Secondary'], streams: ['Commercial', 'Arts'] },
  { code: 'CPT', name: 'Comptabilité', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
];

const SENEGAL: Curriculum = {
  id: 'sn',
  name: 'Sénégal — Curriculum de l’Éducation de Base',
  language: 'fr',
  basis: 'national',
  examBoard: 'CFEE / BFEM / Baccalauréat',
  note: 'Élémentaire (CI–CM2), moyen (6ème–3ème, BFEM), secondaire (2nde–Terminale, Bac).',
  classes: FRANCOPHONE_CLASSES,
  subjects: FRANCOPHONE_SUBJECTS,
};

const IVORY_COAST: Curriculum = {
  id: 'ci',
  name: 'Côte d’Ivoire — Programmes Éducatifs',
  language: 'fr',
  basis: 'national',
  examBoard: 'CEPE / BEPC / Baccalauréat',
  note: 'Primaire (CP1–CM2), collège (6ème–3ème, BEPC), lycée (2nde–Terminale, Bac).',
  classes: [
    { level: 'Crèche', section: 'Toddler' },
    { level: 'Petite Section', section: 'Nursery' },
    { level: 'Moyenne Section', section: 'Nursery' },
    { level: 'Grande Section', section: 'Nursery' },
    { level: 'CP1', section: 'Grade' },
    { level: 'CP2', section: 'Grade' },
    { level: 'CE1', section: 'Grade' },
    { level: 'CE2', section: 'Grade' },
    { level: 'CM1', section: 'Grade' },
    { level: 'CM2', section: 'Grade' },
    { level: '6ème', section: 'Junior' },
    { level: '5ème', section: 'Junior' },
    { level: '4ème', section: 'Junior' },
    { level: '3ème', section: 'Junior' },
    { level: '2nde', section: 'Secondary' },
    { level: '1ère', section: 'Secondary' },
    { level: 'Terminale', section: 'Secondary' },
  ],
  subjects: FRANCOPHONE_SUBJECTS,
};

/* ========================================================= Cameroon */

const CAMEROON_EN: Curriculum = {
  id: 'cm-en',
  name: 'Cameroon — Anglophone subsystem',
  language: 'en',
  basis: 'national',
  examBoard: 'GCE Board (O/L and A/L)',
  note: 'Nursery, Class 1–6, Form 1–5, then Lower and Upper Sixth.',
  classes: [
    /* Crèche in Toddler, and all three nursery years in Nursery. A school
       that does not run a crèche must not lose Nursery 1 with it. */
    { level: 'Crèche', section: 'Toddler' },
    { level: 'Nursery 1', section: 'Nursery' },
    { level: 'Nursery 2', section: 'Nursery' },
    { level: 'Nursery 3', section: 'Nursery' },
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ level: `Class ${n}`, section: 'Grade' as const })),
    ...[1, 2, 3, 4, 5].map((n) => ({ level: `Form ${n}`, section: 'Junior' as const })),
    { level: 'Lower Sixth', section: 'Secondary' },
    { level: 'Upper Sixth', section: 'Secondary' },
  ],
  subjects: [
    { code: 'ENG', name: 'English Language', category: 'Core', sections: [...ALL] },
    { code: 'MTH', name: 'Mathematics', category: 'Core', sections: [...ALL] },
    { code: 'FRE', name: 'French', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'SCI', name: 'Science', category: 'Core', sections: ['Grade'] },
    { code: 'SOS', name: 'Social Studies', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'CIV', name: 'Citizenship Education', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'RED', name: 'Religious Studies', category: 'Elective', sections: ['Grade', 'Junior'] },
    { code: 'ICT', name: 'Computer Science', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'PHE', name: 'Physical Education', category: 'Non-Academic', sections: [...ALL] },
    { code: 'PHY', name: 'Physics', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'CHE', name: 'Chemistry', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'BIO', name: 'Biology', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'FMT', name: 'Further Mathematics', category: 'Elective', sections: ['Secondary'], streams: ['Science'] },
    { code: 'LIT', name: 'Literature in English', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Arts'] },
    { code: 'HIS', name: 'History', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Arts'] },
    { code: 'GEO', name: 'Geography', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Arts', 'Science'] },
    { code: 'ECO', name: 'Economics', category: 'Core', sections: ['Secondary'], streams: ['Commercial', 'Arts'] },
    { code: 'FAC', name: 'Accounting', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
    { code: 'COM', name: 'Commerce', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Commercial'] },
  ],
};

const CAMEROON_FR: Curriculum = {
  id: 'cm-fr',
  name: 'Cameroun — sous-système francophone',
  language: 'fr',
  basis: 'national',
  examBoard: 'CEP / BEPC / Baccalauréat',
  note: 'Maternelle, SIL–CM2, 6ème–3ème (BEPC), 2nde–Terminale (Bac).',
  classes: [
    { level: 'Crèche', section: 'Toddler' },
    { level: 'Petite Section', section: 'Nursery' },
    { level: 'Moyenne Section', section: 'Nursery' },
    { level: 'Grande Section', section: 'Nursery' },
    { level: 'SIL', section: 'Grade' },
    { level: 'CP', section: 'Grade' },
    { level: 'CE1', section: 'Grade' },
    { level: 'CE2', section: 'Grade' },
    { level: 'CM1', section: 'Grade' },
    { level: 'CM2', section: 'Grade' },
    { level: '6ème', section: 'Junior' },
    { level: '5ème', section: 'Junior' },
    { level: '4ème', section: 'Junior' },
    { level: '3ème', section: 'Junior' },
    { level: '2nde', section: 'Secondary' },
    { level: '1ère', section: 'Secondary' },
    { level: 'Terminale', section: 'Secondary' },
  ],
  subjects: FRANCOPHONE_SUBJECTS,
};

/* ====================================================== North Africa */

const EGYPT: Curriculum = {
  id: 'eg',
  name: 'Egypt — Ministry of Education',
  language: 'en',
  basis: 'national',
  examBoard: 'Thanaweya Amma',
  note: 'Primary 1–6, Preparatory 1–3, Secondary 1–3. Arabic-medium national schools.',
  classes: [
    { level: 'Nursery', section: 'Toddler' },
    { level: 'KG1', section: 'Nursery' },
    { level: 'KG2', section: 'Nursery' },
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ level: `Primary ${n}`, section: 'Grade' as const })),
    ...[1, 2, 3].map((n) => ({ level: `Preparatory ${n}`, section: 'Junior' as const })),
    ...[1, 2, 3].map((n) => ({ level: `Secondary ${n}`, section: 'Secondary' as const })),
  ],
  subjects: [
    { code: 'ARA', name: 'Arabic', category: 'Core', sections: [...ALL] },
    { code: 'ENG', name: 'English', category: 'Core', sections: [...ALL] },
    { code: 'MTH', name: 'Mathematics', category: 'Core', sections: [...ALL] },
    { code: 'SCI', name: 'Science', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'SOS', name: 'Social Studies', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'RED', name: 'Religious Education', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'FRE', name: 'French', category: 'Elective', sections: ['Junior', 'Secondary'] },
    { code: 'ICT', name: 'Computer Science', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'PHE', name: 'Physical Education', category: 'Non-Academic', sections: [...ALL] },
    { code: 'PHY', name: 'Physics', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'CHE', name: 'Chemistry', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'BIO', name: 'Biology', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'GEO', name: 'Geography', category: 'Core', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'HIS', name: 'History', category: 'Core', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'PHI', name: 'Philosophy and Logic', category: 'Elective', sections: ['Secondary'], streams: ['Arts'] },
  ],
};

const MOROCCO: Curriculum = {
  id: 'ma',
  name: 'Maroc — Ministère de l’Éducation Nationale',
  language: 'fr',
  basis: 'national',
  examBoard: 'Baccalauréat marocain',
  note: 'Primaire 1–6, collège 1–3, lycée (tronc commun, 1ère et 2ème année du Bac).',
  classes: [
    { level: 'Crèche', section: 'Toddler' },
    { level: 'Préscolaire 1', section: 'Nursery' },
    { level: 'Préscolaire 2', section: 'Nursery' },
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ level: `Primaire ${n}`, section: 'Grade' as const })),
    ...[1, 2, 3].map((n) => ({ level: `Collège ${n}`, section: 'Junior' as const })),
    { level: 'Tronc Commun', section: 'Secondary' },
    { level: '1ère Bac', section: 'Secondary' },
    { level: '2ème Bac', section: 'Secondary' },
  ],
  subjects: [
    { code: 'ARA', name: 'Langue Arabe', category: 'Core', sections: [...ALL] },
    { code: 'FRA', name: 'Français', category: 'Core', sections: [...ALL] },
    { code: 'MTH', name: 'Mathématiques', category: 'Core', sections: [...ALL] },
    { code: 'ENG', name: 'Anglais', category: 'Core', sections: ['Junior', 'Secondary'] },
    { code: 'EIS', name: 'Éducation Islamique', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'HGE', name: 'Histoire-Géographie', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'SVT', name: 'Sciences de la Vie et de la Terre', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'PCH', name: 'Physique-Chimie', category: 'Core', sections: ['Junior', 'Secondary'] },
    { code: 'INF', name: 'Informatique', category: 'Core', sections: ['Junior', 'Secondary'] },
    { code: 'EPS', name: 'Éducation Physique et Sportive', category: 'Non-Academic', sections: [...ALL] },
    { code: 'PHI', name: 'Philosophie', category: 'Core', sections: ['Secondary'] },
    { code: 'ECO', name: 'Sciences Économiques', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
    { code: 'CPT', name: 'Comptabilité', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
  ],
};

/* ================================================= regional templates */

/*
 * For the countries whose published curriculum this file cannot honestly
 * claim to have. Every one is `basis: 'regional'`, which the interface shows
 * as "a starting point to edit" rather than as the national curriculum.
 */

const ANGLOPHONE: Curriculum = {
  id: 'anglophone',
  name: 'Anglophone template',
  language: 'en',
  basis: 'regional',
  note: 'A common English-medium structure. Rename the year groups and correct the subjects to match your school.',
  classes: WAEC_CLASSES((n) => `Primary ${n}`, (n) => `JSS ${n}`, (n) => `SSS ${n}`),
  subjects: [
    { code: 'ENG', name: 'English Language', category: 'Core', sections: [...ALL] },
    { code: 'MTH', name: 'Mathematics', category: 'Core', sections: [...ALL] },
    { code: 'SCI', name: 'Science', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'SOS', name: 'Social Studies', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'RED', name: 'Religious Education', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'CMP', name: 'Computer Studies', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'CRT', name: 'Creative Arts', category: 'Non-Academic', sections: ['Nursery', 'Grade', 'Junior'] },
    { code: 'PHE', name: 'Physical & Health Education', category: 'Non-Academic', sections: [...ALL] },
    { code: 'FRE', name: 'French', category: 'Elective', sections: ['Junior', 'Secondary'] },
    { code: 'AGR', name: 'Agricultural Science', category: 'Vocational', sections: ['Junior', 'Secondary'] },
    { code: 'PHY', name: 'Physics', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'CHE', name: 'Chemistry', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'BIO', name: 'Biology', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'LIT', name: 'Literature in English', category: 'Core', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'HIS', name: 'History', category: 'Elective', sections: ['Secondary'], streams: ['Arts'] },
    { code: 'GEO', name: 'Geography', category: 'Elective', sections: ['Secondary'], streams: ['Arts', 'Science'] },
    { code: 'ECO', name: 'Economics', category: 'Core', sections: ['Secondary'], streams: ['Commercial', 'Arts'] },
    { code: 'FAC', name: 'Accounting', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
    { code: 'COM', name: 'Commerce', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
  ],
};

const FRANCOPHONE: Curriculum = {
  id: 'francophone',
  name: 'Modèle francophone',
  language: 'fr',
  basis: 'regional',
  note: 'Une structure francophone courante. Renommez les niveaux et corrigez les matières selon votre établissement.',
  classes: FRANCOPHONE_CLASSES,
  subjects: FRANCOPHONE_SUBJECTS,
};

const LUSOPHONE: Curriculum = {
  id: 'lusophone',
  name: 'Lusophone template',
  language: 'en',
  basis: 'regional',
  note: 'A Portuguese-medium structure. Rename the year groups and correct the subjects to match your school.',
  classes: [
    { level: 'Creche', section: 'Toddler' },
    { level: 'Pré-escolar 1', section: 'Nursery' },
    { level: 'Pré-escolar 2', section: 'Nursery' },
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ level: `Classe ${n}`, section: 'Grade' as const })),
    ...[7, 8, 9].map((n) => ({ level: `Classe ${n}`, section: 'Junior' as const })),
    ...[10, 11, 12].map((n) => ({ level: `Classe ${n}`, section: 'Secondary' as const })),
  ],
  subjects: [
    { code: 'POR', name: 'Língua Portuguesa', category: 'Core', sections: [...ALL] },
    { code: 'MTH', name: 'Matemática', category: 'Core', sections: [...ALL] },
    { code: 'ENG', name: 'Inglês', category: 'Core', sections: ['Junior', 'Secondary'] },
    { code: 'FRA', name: 'Francês', category: 'Elective', sections: ['Junior', 'Secondary'] },
    { code: 'EST', name: 'Estudo do Meio', category: 'Core', sections: ['Grade'] },
    { code: 'HIS', name: 'História', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Arts'] },
    { code: 'GEO', name: 'Geografia', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Arts', 'Science'] },
    { code: 'BIO', name: 'Biologia', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'QUI', name: 'Química', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'FIS', name: 'Física', category: 'Core', sections: ['Secondary'], streams: ['Science'] },
    { code: 'INF', name: 'Informática', category: 'Core', sections: ['Junior', 'Secondary'] },
    { code: 'EPS', name: 'Educação Física', category: 'Non-Academic', sections: [...ALL] },
    { code: 'EMC', name: 'Educação Moral e Cívica', category: 'Core', sections: ['Grade', 'Junior'] },
  ],
};

const NORTH_AFRICA: Curriculum = {
  id: 'north-africa',
  name: 'North African template',
  language: 'fr',
  basis: 'regional',
  note: 'An Arabic and French structure. Rename the year groups and correct the subjects to match your school.',
  classes: [
    { level: 'Crèche', section: 'Toddler' },
    { level: 'Préscolaire 1', section: 'Nursery' },
    { level: 'Préscolaire 2', section: 'Nursery' },
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ level: `Primaire ${n}`, section: 'Grade' as const })),
    ...[1, 2, 3].map((n) => ({ level: `Collège ${n}`, section: 'Junior' as const })),
    ...[1, 2, 3].map((n) => ({ level: `Secondaire ${n}`, section: 'Secondary' as const })),
  ],
  subjects: [
    { code: 'ARA', name: 'Langue Arabe', category: 'Core', sections: [...ALL] },
    { code: 'FRA', name: 'Français', category: 'Core', sections: [...ALL] },
    { code: 'MTH', name: 'Mathématiques', category: 'Core', sections: [...ALL] },
    { code: 'ENG', name: 'Anglais', category: 'Core', sections: ['Junior', 'Secondary'] },
    { code: 'EIS', name: 'Éducation Islamique', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'HGE', name: 'Histoire-Géographie', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'SVT', name: 'Sciences de la Vie et de la Terre', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'PCH', name: 'Physique-Chimie', category: 'Core', sections: ['Junior', 'Secondary'] },
    { code: 'INF', name: 'Informatique', category: 'Core', sections: ['Junior', 'Secondary'] },
    { code: 'EPS', name: 'Éducation Physique et Sportive', category: 'Non-Academic', sections: [...ALL] },
    { code: 'PHI', name: 'Philosophie', category: 'Core', sections: ['Secondary'] },
  ],
};

const EAST_AFRICA: Curriculum = {
  id: 'east-africa',
  name: 'East African template',
  language: 'en',
  basis: 'regional',
  note: 'A common East African structure. Rename the year groups and correct the subjects to match your school.',
  classes: GRADE_CLASSES(['Pre-Primary 1', 'Pre-Primary 2']),
  subjects: [
    { code: 'ENG', name: 'English', category: 'Core', sections: [...ALL] },
    { code: 'KIS', name: 'Kiswahili', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'MTH', name: 'Mathematics', category: 'Core', sections: [...ALL] },
    { code: 'SCI', name: 'Science', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'SOS', name: 'Social Studies', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'RED', name: 'Religious Education', category: 'Core', sections: ['Grade', 'Junior'] },
    { code: 'ICT', name: 'ICT', category: 'Core', sections: ['Grade', 'Junior', 'Secondary'] },
    { code: 'AGR', name: 'Agriculture', category: 'Vocational', sections: ['Junior', 'Secondary'] },
    { code: 'PHE', name: 'Physical Education', category: 'Non-Academic', sections: [...ALL] },
    { code: 'PHY', name: 'Physics', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'CHE', name: 'Chemistry', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'BIO', name: 'Biology', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Science'] },
    { code: 'HIS', name: 'History', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Arts'] },
    { code: 'GEO', name: 'Geography', category: 'Core', sections: ['Junior', 'Secondary'], streams: ['Arts', 'Science'] },
    { code: 'ECO', name: 'Economics', category: 'Core', sections: ['Secondary'], streams: ['Commercial', 'Arts'] },
    { code: 'BUS', name: 'Business Studies', category: 'Core', sections: ['Secondary'], streams: ['Commercial'] },
  ],
};

/* ====================================================== the registry */

export const CURRICULA: Curriculum[] = [
  NIGERIA,
  GHANA,
  KENYA,
  UGANDA,
  TANZANIA,
  RWANDA,
  SOUTH_AFRICA,
  SENEGAL,
  IVORY_COAST,
  CAMEROON_EN,
  CAMEROON_FR,
  EGYPT,
  MOROCCO,
  ANGLOPHONE,
  FRANCOPHONE,
  LUSOPHONE,
  NORTH_AFRICA,
  EAST_AFRICA,
];

/** The one every existing school already follows, and the fallback. */
export const DEFAULT_CURRICULUM_ID = 'ng';
