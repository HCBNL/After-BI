import { courseFor, yearName } from './curricula';
import { getTrack, subjectIsLive } from '../lib/track';
// Fixed catalogue: countries, classes and subjects. Topics live in Firestore.

// Where students live is in src/data/countries.js (it sets the price). The subject names below can differ by country (alias).

/*
 * The six years. Preplon stores JS1–SS3 and shows them as Year 7 to Year 12 in every curriculum (one name,
 * never "Key Stage 3, Year 7 · JS1"). The public curriculum pages still explain each school system's own names.
 * `ngName` and `ngLong` are always the Nigerian names.
 */
const year = (id, level, ngLong) => ({
  id, level, ngName: id, ngLong,
  // One name everywhere in the app, whatever the curriculum: Year 7 to Year 12
  get name() { return yearName(id); },
  get long() { return yearName(id); },
});
export const CLASSES = [
  year('JS1', 'junior', 'Junior Secondary 1'),
  year('JS2', 'junior', 'Junior Secondary 2'),
  year('JS3', 'junior', 'Junior Secondary 3'),
  year('SS1', 'senior', 'Senior Secondary 1'),
  year('SS2', 'senior', 'Senior Secondary 2'),
  year('SS3', 'senior', 'Senior Secondary 3'),
];

// color = cover colour, glyph = large mark on the cover art
// alias = the name shown to students in that country; aka = other names, shown behind the (i) on the subject page
export const SUBJECTS = [
  { id: 'math', name: 'Mathematics', levels: ['junior', 'senior'], color: '#1e6fd9', glyph: '\u2211',
    aka: [['General Mathematics', 'Nigeria, senior secondary'], ['Mathematics (Core)', 'Ghana, Sierra Leone, Liberia and The Gambia (WASSCE core)']] },
  { id: 'eng', name: 'English Language', levels: ['junior', 'senior'], color: '#e8115b', glyph: 'Aa',
    aka: [['English Studies', 'Nigeria, junior secondary'], ['English Language', 'WASSCE in all five WAEC countries']] },
  { id: 'bsc', name: 'Intermediate Science', levels: ['junior'], color: '#148a08', glyph: '\u269b',
    alias: { GH: 'Science', GM: 'Science', SL: 'Integrated Science', LR: 'Integrated Science' },
    aka: [['Basic Science', 'Nigeria, before the 2025/26 curriculum'], ['Science', 'Ghana (JHS) and The Gambia'], ['Integrated Science', 'Sierra Leone, Liberia, and Ghana WASSCE core']] },
  { id: 'btech', name: 'Basic Technology', levels: ['junior'], color: '#8d67ab', glyph: '\u2699',
    aka: [['Career Technology', 'Ghana (covers technology and home skills)']] },
  { id: 'sst', name: 'Social and Citizenship Studies', levels: ['junior'], color: '#e1118c', glyph: '\u2638',
    alias: { GH: 'Social Studies', SL: 'Social Studies', LR: 'Social Studies', GM: 'Social and Environmental Studies' },
    aka: [['Social Studies', 'Nigeria before 2025/26; Ghana, Sierra Leone, Liberia'], ['Social and Environmental Studies', 'The Gambia'], ['Civic Education', 'Nigeria before 2025/26 (now part of this subject)']] },
  { id: 'civ', name: 'Citizenship and Heritage Studies', levels: ['junior', 'senior'], color: '#477d95', glyph: '\u2696',
    alias: { GH: 'Social Studies', SL: 'Social Studies', LR: 'Social Studies' },
    aka: [['Civic Education', 'Nigeria before 2025/26 and WASSCE (Nigeria)'], ['Social Studies', 'Ghana, Sierra Leone and Liberia (WASSCE core)'], ['Heritage Studies', 'short name used by some schools']] },
  { id: 'hist', name: 'Nigerian History', levels: ['junior', 'senior'], color: '#7d4b1f', glyph: '\u231b',
    alias: { GH: 'History', SL: 'History', LR: 'History', GM: 'History' },
    aka: [['History', 'Ghana, Sierra Leone, Liberia and The Gambia']] },
  { id: 'bus', name: 'Business Studies', levels: ['junior'], color: '#af2896', glyph: '\u20a6' },
  { id: 'agric', name: 'Agricultural Science', levels: ['junior', 'senior'], color: '#27856a', glyph: '\u2618',
    aka: [['Agriculture', 'Nigeria, senior secondary (2025/26 curriculum)']] },
  { id: 'comp', name: 'Digital Technologies', levels: ['junior', 'senior'], color: '#503750', glyph: '</>',
    alias: { GH: 'Computing' },
    aka: [['Computer Studies', 'Nigeria before 2025/26'], ['Computing', 'Ghana'], ['ICT', 'older name in several WAEC countries'], ['Data Processing', 'WASSCE (Nigeria)']] },
  { id: 'cca', name: 'Cultural and Creative Arts', levels: ['junior'], color: '#e91429', glyph: '\u266b',
    alias: { GH: 'Creative Arts and Design' },
    aka: [['Creative Arts and Design', 'Ghana']] },
  { id: 'phe', name: 'Physical and Health Education', levels: ['junior'], color: '#dc148c', glyph: '\u2665',
    aka: [['Physical Education', 'senior secondary'], ['Health Education', 'senior secondary']] },
  { id: 'home', name: 'Home Economics', levels: ['junior'], color: '#d84000', glyph: '\u2302',
    aka: [['Food and Nutrition', 'senior secondary'], ['Home Management', 'senior secondary']] },
  { id: 'crs', name: 'Christian Religious Studies', levels: ['junior', 'senior'], color: '#7358ff', glyph: '\u271d',
    aka: [['CRS', 'short name'], ['CRK (Christian Religious Knowledge)', 'older name'], ['Religious and Moral Education', 'Ghana (covers several religions)']] },
  { id: 'irs', name: 'Islamic Studies', levels: ['junior', 'senior'], color: '#006450', glyph: '\u262a',
    aka: [['IS', 'short name'], ['Islamic Religious Studies (IRS)', 'Nigeria before 2025/26 and WASSCE'], ['Religious and Moral Education', 'Ghana (covers several religions)']] },
  { id: 'fre', name: 'French', levels: ['junior', 'senior'], color: '#0d73ec', glyph: 'Fr' },
  { id: 'arab', name: 'Arabic', levels: ['junior', 'senior'], color: '#2b6f5e', glyph: '\u0639',
    aka: [['Arabic Language', 'optional in Nigeria and Ghana']] },
  { id: 'chi', name: 'Chinese', levels: ['junior', 'senior'], color: '#c8102e', glyph: '\u4e2d',
    aka: [['Mandarin', 'standard Chinese (Putonghua)'], ['Chinese Language', 'optional foreign language, like French and Arabic']] },
  { id: 'fmath', name: 'Further Mathematics', levels: ['senior'], color: '#2d46b9', glyph: '\u222b',
    alias: { GH: 'Elective Mathematics' },
    aka: [['Elective Mathematics', 'Ghana WASSCE'], ['Additional Mathematics', 'Ghana new SHS curriculum']] },
  { id: 'phy', name: 'Physics', levels: ['senior'], color: '#e13300', glyph: '\u03bb' },
  { id: 'chem', name: 'Chemistry', levels: ['senior'], color: '#1e3264', glyph: '\u2697' },
  { id: 'bio', name: 'Biology', levels: ['senior'], color: '#608108', glyph: '\u2766' },
  { id: 'econ', name: 'Economics', levels: ['senior'], color: '#ba5d07', glyph: '%' },
  { id: 'gov', name: 'Government', levels: ['senior'], color: '#8c1932', glyph: '\u2691' },
  // Geography is a junior subject in Cambridge and British schools only; in Nigeria it starts in SS1
  { id: 'geo', name: 'Geography', levels: ['junior', 'senior'], ngLevels: ['senior'], color: '#0b6e4f', glyph: '\u25d0' },
  { id: 'lit', name: 'Literature in English', levels: ['senior'], color: '#a56752', glyph: '\u275d',
    aka: [['English Literature', 'Nigeria 2025/26 curriculum'], ['Literature', 'short name']] },
  { id: 'acct', name: 'Financial Accounting', levels: ['senior'], color: '#148a08', glyph: '\u00b1',
    aka: [['Accounting', 'Nigeria 2025/26 curriculum'], ['Principles of Accounts', 'some WAEC countries']] },
  { id: 'comm', name: 'Commerce', levels: ['senior'], color: '#e8115b', glyph: '\u21c4' },
  { id: 'mkt', name: 'Marketing', levels: ['senior'], color: '#c4410c', glyph: '\u2197' },
  { id: 'td', name: 'Technical Drawing', levels: ['senior'], color: '#535353', glyph: '\u25b3' },
  { id: 'art', name: 'Visual Art', levels: ['senior'], color: '#bc5900', glyph: '\u273f',
    aka: [['Visual Arts', 'Nigeria 2025/26 curriculum'], ['Fine Art', 'older name']] },
  // Cambridge and British subjects with no Nigerian match. `ng: false` keeps them off the Nigerian track.
  { id: 'csci', name: 'Combined Science', levels: ['senior'], color: '#2e7d32', glyph: '\u269b', ng: false, from: ['phy', 'chem', 'bio'], seniorOnly: ['SS1', 'SS2'],
    aka: [['Co-ordinated Sciences', 'Cambridge IGCSE (double award)'], ['Combined Science: Trilogy', 'GCSE in England']] },
  { id: 'mus', review: true, name: 'Music', levels: ['junior', 'senior'], color: '#6a1b9a', glyph: '\u266a', ng: false },
  { id: 'well', review: true, name: 'Wellbeing', levels: ['junior'], color: '#00897b', glyph: '\u2600', ng: false,
    aka: [['PSHE', 'personal, social, health and economic education, England']] },
  { id: 'spa', review: true, name: 'Spanish', levels: ['junior', 'senior'], color: '#c62828', glyph: 'Es', ng: false },
  { id: 'ger', review: true, name: 'German', levels: ['junior', 'senior'], color: '#424242', glyph: 'De', ng: false },
  { id: 'soc', review: true, name: 'Sociology', levels: ['senior'], color: '#5d4037', glyph: '\u2689', ng: false },
  { id: 'psy', review: true, name: 'Psychology', levels: ['senior'], color: '#ad1457', glyph: '\u03a8', ng: false, seniorOnly: ['SS3'] },
  { id: 'env', review: true, name: 'Environmental Management', levels: ['senior'], color: '#33691e', glyph: '\u2618', ng: false, seniorOnly: ['SS1', 'SS2'] },
];

/* The name a subject goes by in Cambridge and British schools, where it differs from the Nigerian name. */
const INTL_NAMES = {
  bsc: 'Science', hist: 'History', comp: 'Computing', sst: 'Global Perspectives', civ: 'Citizenship',
  btech: 'Design and Technology', td: 'Design and Technology (Drawing)', cca: 'Art and Design', art: 'Art and Design',
  home: 'Food and Nutrition', bus: 'Business', comm: 'Business Studies', acct: 'Accounting', crs: 'Religious Studies (Christianity)',
  irs: 'Religious Studies (Islam)', phe: 'Physical Education', fmath: 'Additional and Further Mathematics', lit: 'English Literature', agric: 'Agriculture',
};
SUBJECTS.forEach((s) => { if (INTL_NAMES[s.id]) s.intlName = INTL_NAMES[s.id]; });

export const classById = (id) => CLASSES.find((c) => c.id === id);
export const subjectById = (id) => SUBJECTS.find((s) => s.id === id);
/**
 * Subjects for a class in a curriculum track (see src/data/curricula.js). The track defaults to the signed-in
 * student's (set by AuthContext); 'all' lists every subject, for the owner console.
 *   ng    the Nigerian subjects
 *   cam   subjects with a Cambridge course for that year;  uk   the same for British courses
 *   blend everything from all three
 */
export const subjectsForClass = (classId, track = getTrack()) => {
  const c = classById(classId);
  if (!c) return [];
  const atLevel = SUBJECTS.filter((s) => s.levels.includes(c.level) && (!s.seniorOnly || s.seniorOnly.includes(classId)));
  if (track === 'all') return atLevel;
  return forTrack(atLevel.filter(subjectIsLive), classId, track);
};
const forTrack = (atLevel, classId, track) => {
  const lvl = classById(classId)?.level;
  const inNg = (s) => s.ng !== false && (!s.ngLevels || s.ngLevels.includes(lvl));
  const inIntl = (s, k) => !!courseFor(s.id, classId, k);
  if (track === 'cam' || track === 'uk') return atLevel.filter((s) => inIntl(s, track));
  if (track === 'blend') return atLevel.filter((s) => inNg(s) || inIntl(s, 'cam') || inIntl(s, 'uk'));
  return atLevel.filter(inNg);
};
/** A subject's name for the student: their country's name for it on the Nigerian track, the international name otherwise. */
export const subjectName = (subject, country, track = getTrack()) => {
  if (!subject) return '';
  if (track !== 'ng' && track !== 'all' && subject.intlName) return subject.intlName;
  return (subject.alias && subject.alias[country]) || subject.name || '';
};

// WAEC style grading
export function grade(score) {
  if (score >= 75) return 'A1';
  if (score >= 70) return 'B2';
  if (score >= 65) return 'B3';
  if (score >= 60) return 'C4';
  if (score >= 55) return 'C5';
  if (score >= 50) return 'C6';
  if (score >= 45) return 'D7';
  if (score >= 40) return 'E8';
  return 'F9';
}

export const PASS_MARK = 70;
export const FREE_PER_TOPIC = 10;
export const FREE_TOTAL = 50;

export function levelFromXp(xp = 0) {
  return Math.floor(Math.sqrt(xp / 100)) + 1;
}
export function xpForLevel(level) {
  return Math.pow(level - 1, 2) * 100;
}
