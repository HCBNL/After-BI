/*
 * Preplon's three curricula, in one place: Nigerian, Cambridge and British, plus the Blend of all three.
 *
 * Every topic in the library carries `cur`, the curricula it covers (['ng'], ['ng','cam','uk'], ['cam','uk'] …),
 * and may carry `area`, the syllabus area it sits in for each curriculum ({ cam: 'Algebra', uk: 'Algebra' }).
 * Tags come from library/curricula/<subject>.json (existing topics) and from the topics themselves (new topics),
 * and are merged into the built index by scripts/build-library.mjs.
 *
 * Wording rule: Preplon is "aligned to" these curricula. Never "official", "approved" or "endorsed".
 * Cambridge IGCSE and the exam boards' names are trademarks of their owners; the Cambridge shield is never used.
 */

export const TRACKS = [
  { id: 'ng', name: 'Nigerian', flag: '🇳🇬', long: 'Nigerian curriculum', exams: 'BECE, WAEC, NECO and JAMB',
    about: 'Junior and Senior Secondary, JS1 to SS3, following the national curriculum used in Nigerian schools.' },
  { id: 'cam', name: 'Cambridge', flag: '🌍', long: 'Cambridge curriculum', exams: 'Checkpoint, IGCSE and AS Level',
    about: 'Cambridge Lower Secondary (Stages 7 to 9), then IGCSE and AS Level, as taught in Cambridge schools around the world.' },
  { id: 'uk', name: 'British', flag: '🇬🇧', long: 'British curriculum', exams: 'GCSE, International GCSE and AS Level',
    about: 'The National Curriculum in England: Key Stage 3 (Years 7 to 9), then GCSE and AS Level.' },
  { id: 'blend', name: 'Blend', flag: '🇳🇬 🌍 🇬🇧', long: 'Nigerian, Cambridge and British', exams: 'Every exam above',
    about: 'Everything from all three curricula, with each topic marked by the curricula it covers.' },
];
export const TRACK_IDS = TRACKS.map((t) => t.id);
export const trackOf = (id) => TRACKS.find((t) => t.id === id) || TRACKS[0];

/** Each student's track: their choice, or Nigerian for students in Nigeria and Blend for everyone else. */
export function defaultTrack(profile) {
  if (profile && TRACK_IDS.includes(profile.curriculum)) return profile.curriculum;
  return !profile || !profile.country || profile.country === 'NG' ? 'ng' : 'blend';
}

/* How each curriculum names the six years. Preplon stores JS1–SS3; these are only labels. */
const YEARS = {
  JS1: { ng: 'JS1', cam: 'Stage 7', uk: 'Year 7', camLong: 'Lower Secondary, Stage 7', ukLong: 'Key Stage 3, Year 7', age: '11–12' },
  JS2: { ng: 'JS2', cam: 'Stage 8', uk: 'Year 8', camLong: 'Lower Secondary, Stage 8', ukLong: 'Key Stage 3, Year 8', age: '12–13' },
  JS3: { ng: 'JS3', cam: 'Stage 9', uk: 'Year 9', camLong: 'Lower Secondary, Stage 9', ukLong: 'Key Stage 3, Year 9', age: '13–14' },
  SS1: { ng: 'SS1', cam: 'IGCSE 1', uk: 'Year 10', camLong: 'Upper Secondary, IGCSE year 1', ukLong: 'Key Stage 4, Year 10 (GCSE)', age: '14–15' },
  SS2: { ng: 'SS2', cam: 'IGCSE 2', uk: 'Year 11', camLong: 'Upper Secondary, IGCSE year 2', ukLong: 'Key Stage 4, Year 11 (GCSE)', age: '15–16' },
  SS3: { ng: 'SS3', cam: 'AS Level', uk: 'Year 12', camLong: 'Advanced, AS Level', ukLong: 'Key Stage 5, Year 12 (AS Level)', age: '16–17' },
};
const NG_LONG = { JS1: 'Junior Secondary 1', JS2: 'Junior Secondary 2', JS3: 'Junior Secondary 3', SS1: 'Senior Secondary 1', SS2: 'Senior Secondary 2', SS3: 'Senior Secondary 3' };

/** The one class name the app shows, whatever the curriculum: Year 7 (JS1) to Year 12 (SS3). */
export const yearName = (classId) => YEARS[classId]?.uk || classId || '';

/** Short class name in a track: "JS2", "Stage 8", "Year 8"; Blend shows "Year 8 · JS2". */
export function className(classId, track = 'ng') {
  const y = YEARS[classId];
  if (!y) return classId || '';
  if (track === 'blend') return `${y.uk} · ${y.ng}`;
  return y[track] || y.ng;
}
/** Long class name: "Junior Secondary 2", "Lower Secondary, Stage 8", "Key Stage 3, Year 8". */
export function classLong(classId, track = 'ng') {
  const y = YEARS[classId];
  if (!y) return classId || '';
  if (track === 'cam') return y.camLong;
  if (track === 'uk') return y.ukLong;
  if (track === 'blend') return `${y.ukLong} · ${y.ng}`;
  return NG_LONG[classId];
}
export const classAge = (classId) => YEARS[classId]?.age || '';
/** "ages 11 to 12", shown beside a year in the class pickers */
export const classAges = (classId) => (YEARS[classId]?.age ? `ages ${YEARS[classId].age.replace('–', ' to ')}` : '');

/** The exams a class leads to, in each track. */
export const EXAMS = {
  ng: { JS3: 'BECE', SS3: 'WAEC, NECO and JAMB' },
  cam: { JS3: 'Cambridge Lower Secondary Checkpoint', SS2: 'IGCSE', SS3: 'AS Level' },
  uk: { SS2: 'GCSE and International GCSE', SS3: 'AS Level' },
};

/* The exam filters offered in Test setup for each track. `classes` limits where each one shows. */
export const EXAM_FILTERS = [
  { id: 'bece', label: 'BECE', track: 'ng', classes: ['JS1', 'JS2', 'JS3'] },
  { id: 'waec', label: 'WAEC, NECO, JAMB', track: 'ng', classes: ['SS1', 'SS2', 'SS3'] },
  { id: 'checkpoint', label: 'Checkpoint', track: 'cam', classes: ['JS1', 'JS2', 'JS3'] },
  { id: 'igcse', label: 'IGCSE', track: 'cam', classes: ['SS1', 'SS2'] },
  { id: 'ks3', label: 'Key Stage 3', track: 'uk', classes: ['JS1', 'JS2', 'JS3'] },
  { id: 'gcse', label: 'GCSE', track: 'uk', classes: ['SS1', 'SS2'] },
  { id: 'as', label: 'AS Level', track: 'both', classes: ['SS3'] },
];

/**
 * The courses each Preplon subject matches in Cambridge and British schools, by stage:
 * j = Years 7–9, s = Years 10–11 (IGCSE/GCSE), a = Year 12 (AS Level). A missing entry means none.
 */
export const COURSES = {
  math: { cam: { j: 'Lower Secondary Mathematics', s: 'IGCSE Mathematics', a: 'AS Mathematics' }, uk: { j: 'KS3 Mathematics', s: 'GCSE Mathematics', a: 'AS Mathematics' } },
  fmath: { cam: { s: 'IGCSE Additional Mathematics', a: 'AS Further Mathematics' }, uk: { s: 'GCSE Further Mathematics', a: 'AS Further Mathematics' } },
  // AS English Language is a different course (language study); Preplon's SS3 English is WASSCE revision, so it stays Nigerian
  eng: { cam: { j: 'Lower Secondary English', s: 'IGCSE First Language English and English as a Second Language' }, uk: { j: 'KS3 English', s: 'GCSE English Language' } },
  lit: { cam: { s: 'IGCSE Literature in English', a: 'AS Literature in English' }, uk: { s: 'GCSE English Literature', a: 'AS English Literature' } },
  bsc: { cam: { j: 'Lower Secondary Science' }, uk: { j: 'KS3 Science' } },
  phy: { cam: { s: 'IGCSE Physics', a: 'AS Physics' }, uk: { s: 'GCSE Physics', a: 'AS Physics' } },
  chem: { cam: { s: 'IGCSE Chemistry', a: 'AS Chemistry' }, uk: { s: 'GCSE Chemistry', a: 'AS Chemistry' } },
  bio: { cam: { s: 'IGCSE Biology', a: 'AS Biology' }, uk: { s: 'GCSE Biology', a: 'AS Biology' } },
  csci: { cam: { s: 'IGCSE Combined Science and Co-ordinated Sciences' }, uk: { s: 'GCSE Combined Science' } },
  comp: { cam: { j: 'Lower Secondary Computing and Digital Literacy', s: 'IGCSE Computer Science and ICT', a: 'AS Computer Science' }, uk: { j: 'KS3 Computing', s: 'GCSE Computer Science', a: 'AS Computer Science' } },
  btech: { cam: { j: 'Design and Technology' }, uk: { j: 'KS3 Design and Technology' } },
  td: { cam: { s: 'IGCSE Design and Technology' }, uk: { s: 'GCSE Design and Technology' } },
  sst: { cam: { j: 'Lower Secondary Global Perspectives' }, uk: { j: 'KS3 Citizenship' } },
  // Junior Global Perspectives and Citizenship are taught through Social and Citizenship Studies (sst) above
  civ: { cam: { s: 'IGCSE Global Perspectives' }, uk: { s: 'GCSE Citizenship Studies' } },
  hist: { cam: { j: 'Lower Secondary Humanities (History)', s: 'IGCSE History', a: 'AS History' }, uk: { j: 'KS3 History', s: 'GCSE History', a: 'AS History' } },
  geo: { cam: { j: 'Lower Secondary Humanities (Geography)', s: 'IGCSE Geography', a: 'AS Geography' }, uk: { j: 'KS3 Geography', s: 'GCSE Geography', a: 'AS Geography' } },
  econ: { cam: { s: 'IGCSE Economics', a: 'AS Economics' }, uk: { s: 'GCSE Economics', a: 'AS Economics' } },
  bus: { cam: { j: 'Business (introductory)' }, uk: { j: 'Business (introductory)' } },
  comm: { cam: { s: 'IGCSE Business Studies', a: 'AS Business' }, uk: { s: 'GCSE Business', a: 'AS Business' } },
  mkt: { cam: { s: 'IGCSE Business Studies (marketing)', a: 'AS Business (marketing)' }, uk: { s: 'GCSE Business (marketing)', a: 'AS Business (marketing)' } },
  acct: { cam: { s: 'IGCSE Accounting', a: 'AS Accounting' } },
  agric: { cam: { j: 'Agriculture (introductory)', s: 'IGCSE Agriculture' } },
  // Government has no course here: SS3 Government is Nigerian constitutional history, which AS Politics does not cover
  fre: { cam: { j: 'Lower Secondary Modern Foreign Language', s: 'IGCSE French' }, uk: { j: 'KS3 Languages (French)', s: 'GCSE French' } },
  arab: { cam: { j: 'Lower Secondary Modern Foreign Language', s: 'IGCSE Arabic' }, uk: { j: 'KS3 Languages (Arabic)', s: 'GCSE Arabic' } },
  chi: { cam: { j: 'Lower Secondary Modern Foreign Language', s: 'IGCSE Mandarin Chinese' }, uk: { j: 'KS3 Languages (Mandarin)', s: 'GCSE Chinese' } },
  spa: { cam: { j: 'Lower Secondary Modern Foreign Language', s: 'IGCSE Spanish' }, uk: { j: 'KS3 Languages (Spanish)', s: 'GCSE Spanish' } },
  ger: { cam: { j: 'Lower Secondary Modern Foreign Language', s: 'IGCSE German' }, uk: { j: 'KS3 Languages (German)', s: 'GCSE German' } },
  crs: { cam: { s: 'IGCSE Religious Studies' }, uk: { j: 'KS3 Religious Education', s: 'GCSE Religious Studies' } },
  irs: { cam: { s: 'IGCSE Islamiyat' }, uk: { j: 'KS3 Religious Education', s: 'GCSE Religious Studies' } },
  cca: { cam: { j: 'Lower Secondary Art & Design' }, uk: { j: 'KS3 Art and Design' } },
  art: { cam: { s: 'IGCSE Art & Design', a: 'AS Art & Design' }, uk: { s: 'GCSE Art and Design', a: 'AS Art and Design' } },
  phe: { cam: { j: 'Lower Secondary Physical Education' }, uk: { j: 'KS3 Physical Education' } },
  home: { cam: { j: 'Food and Nutrition (introductory)' }, uk: { j: 'KS3 Cooking and Nutrition' } },
  mus: { cam: { j: 'Lower Secondary Music', s: 'IGCSE Music' }, uk: { j: 'KS3 Music', s: 'GCSE Music' } },
  well: { cam: { j: 'Lower Secondary Wellbeing' }, uk: { j: 'PSHE' } },
  soc: { cam: { s: 'IGCSE Sociology', a: 'AS Sociology' }, uk: { s: 'GCSE Sociology', a: 'AS Sociology' } },
  psy: { cam: { a: 'AS Psychology' }, uk: { a: 'AS Psychology' } },
  env: { cam: { s: 'IGCSE Environmental Management' } },
};

const stageOf = (classId) => (/^JS/.test(classId) ? 'j' : classId === 'SS3' ? 'a' : 's');
/** The course a subject matches for a class in a track, e.g. ('math','SS2','cam') → "IGCSE Mathematics". */
export function courseFor(subjectId, classId, track) {
  const c = COURSES[subjectId]?.[track];
  return (c && c[stageOf(classId)]) || null;
}

/**
 * Syllabus areas, in Preplon's own words. A topic's `area` names one of these, so a student can see where it
 * sits ("Algebra", "Forces and motion") and the console can show what each curriculum still needs.
 */
const BUSINESS = {
  cam: ['Understanding business activity', 'People in business', 'Marketing', 'Operations management', 'Financial information and decisions', 'External influences on business'],
  uk: ['Business in the real world', 'Influences on business', 'Business operations', 'Human resources', 'Marketing', 'Finance'],
};
const LANGUAGE = {
  cam: ['Grammar', 'Everyday activities', 'Personal and social life', 'The world around us', 'The world of work', 'The international world'],
  uk: ['Grammar', 'People and lifestyle', 'Popular culture', 'Communication and the world around us'],
};
const RELIGION = (texts) => ({
  cam: ['Beliefs and teachings', 'Practices', texts, 'Ethics and contemporary issues'].filter(Boolean),
  uk: ['Beliefs and teachings', 'Practices', 'Themes: relationships, ethics and society'],
});
const ART = {
  cam: ['Drawing and painting', 'Printmaking and textiles', 'Three-dimensional design', 'Graphic communication', 'Art history and critical study'],
  uk: ['Drawing and painting', 'Printmaking and textiles', 'Three-dimensional design', 'Graphic communication', 'Art history and critical study'],
};
export const AREAS = {
  math: { cam: ['Number', 'Algebra', 'Geometry and measure', 'Statistics and probability'],
    uk: ['Number', 'Algebra', 'Ratio, proportion and rates of change', 'Geometry and measures', 'Probability', 'Statistics'] },
  fmath: { cam: ['Functions', 'Equations and inequalities', 'Calculus', 'Trigonometry', 'Vectors', 'Series and binomial expansion', 'Statistics and probability', 'Mechanics'],
    uk: ['Algebra and functions', 'Coordinate geometry', 'Calculus', 'Trigonometry', 'Matrices and vectors', 'Statistics', 'Mechanics'] },
  eng: { cam: ['Reading', 'Writing', 'Speaking and listening', 'Grammar and vocabulary'],
    uk: ['Reading', 'Writing', 'Grammar and vocabulary', 'Spoken English'] },
  lit: { cam: ['Poetry', 'Prose', 'Drama', 'Unseen texts'], uk: ['Poetry', 'Prose', 'Drama', 'Unseen texts'] },
  bsc: { cam: ['Biology', 'Chemistry', 'Physics', 'Earth and space', 'Thinking and working scientifically'],
    uk: ['Biology', 'Chemistry', 'Physics', 'Working scientifically'] },
  phy: { cam: ['Motion, forces and energy', 'Thermal physics', 'Waves', 'Electricity and magnetism', 'Nuclear physics', 'Space physics'],
    uk: ['Forces', 'Energy', 'Waves', 'Electricity', 'Magnetism and electromagnetism', 'Particle model of matter', 'Atomic structure', 'Space physics'] },
  chem: { cam: ['States of matter', 'Atoms, elements and compounds', 'Stoichiometry', 'Electrochemistry', 'Chemical energetics', 'Chemical reactions', 'Acids, bases and salts', 'The Periodic Table', 'Metals', 'Chemistry of the environment', 'Organic chemistry', 'Experimental techniques'],
    uk: ['Atomic structure and the periodic table', 'Bonding and structure', 'Quantitative chemistry', 'Chemical changes', 'Energy changes', 'Rates of reaction', 'Organic chemistry', 'Chemical analysis', 'The atmosphere', 'Using resources'] },
  bio: { cam: ['Characteristics and classification', 'Cells', 'Movement into and out of cells', 'Biological molecules', 'Enzymes', 'Plant nutrition', 'Human nutrition', 'Transport', 'Disease and immunity', 'Gas exchange and respiration', 'Coordination and response', 'Reproduction', 'Inheritance and variation', 'Organisms and their environment', 'Biotechnology'],
    uk: ['Cell biology', 'Organisation', 'Infection and response', 'Bioenergetics', 'Homeostasis and response', 'Inheritance, variation and evolution', 'Ecology'] },
  comp: { cam: ['Computational thinking and programming', 'Data representation', 'Hardware and networks', 'Digital literacy', 'Data and databases'],
    uk: ['Algorithms and programming', 'Data representation', 'Computer systems and networks', 'Online safety and ethics'] },
  hist: { cam: ['Ancient and medieval worlds', 'Empires, trade and revolutions', 'The twentieth century', 'African history', 'Historical skills'],
    uk: ['Medieval Britain', 'Early modern Britain', 'Industry and empire', 'The twentieth century', 'World history', 'Historical skills'] },
  geo: { cam: ['Population and settlement', 'The natural environment', 'Economic development', 'Geographical skills'],
    uk: ['Physical geography', 'Human geography', 'Environment and resources', 'Geographical skills'] },
  econ: { cam: ['The basic economic problem', 'Allocation of resources', 'Microeconomic decision-makers', 'Government and the macroeconomy', 'Economic development', 'International trade'],
    uk: ['How markets work', 'Market failure', 'The national economy', 'International trade', 'Government policy'] },
  civ: { cam: ['Global issues', 'Research and evidence', 'Argument and evaluation', 'Collaboration and reflection'],
    uk: ['Democracy and government', 'Rights, law and justice', 'Active citizenship', 'Personal finance'] },
  bus: BUSINESS,
  comm: BUSINESS,
  mkt: BUSINESS,
  acct: { cam: ['Fundamentals of accounting', 'Sources and recording of data', 'Verification of accounting records', 'Accounting procedures', 'Financial statements', 'Analysis and interpretation', 'Accounting principles and policies'] },
  fre: LANGUAGE,
  arab: LANGUAGE,
  chi: LANGUAGE,
  spa: LANGUAGE,
  ger: LANGUAGE,
  crs: RELIGION('Sacred texts and history'),
  irs: { cam: ["The Qur'an", 'Life of the Prophet', 'Hadith', 'The early Muslim community', 'Beliefs and practices'], uk: RELIGION().uk },
  cca: ART,
  art: ART,
  phe: { cam: ['Fitness and health', 'Games and sports', 'Athletics', 'Dance and movement', 'Safety and first aid'],
    uk: ['Fitness and health', 'Games and sports', 'Athletics', 'Dance and movement', 'Safety and first aid'] },
  home: { cam: ['Nutrition and health', 'Food preparation and cooking', 'Food safety and hygiene', 'Food science and choice'],
    uk: ['Nutrition and health', 'Cooking skills', 'Food safety', 'Food choice and provenance'] },
  agric: { cam: ['Soils', 'Crop production', 'Animal production', 'Farm management and economics', 'Agriculture and the environment'] },
  btech: { cam: ['Designing', 'Materials', 'Systems and control', 'Technical drawing'],
    uk: ['Designing', 'Making and materials', 'Systems and control', 'Technical knowledge'] },
  mus: { cam: ['Listening and appraising', 'Theory and notation', 'Performing and composing', 'World and popular music'],
    uk: ['Listening and appraising', 'Theory and notation', 'Performing and composing', 'World and popular music'] },
  well: { cam: ['Physical health', 'Emotional wellbeing', 'Relationships', 'Staying safe'],
    uk: ['Health and wellbeing', 'Relationships', 'Living in the wider world'] },
  soc: { cam: ['Research methods', 'Identity and socialisation', 'Family', 'Education', 'Crime and social control', 'Social inequality', 'Media'],
    uk: ['Research methods', 'Socialisation and culture', 'Families', 'Education', 'Crime and deviance', 'Social stratification'] },
  psy: { cam: ['Approaches and research methods', 'Biological psychology', 'Cognitive psychology', 'Social psychology', 'Developmental psychology'],
    uk: ['Approaches and research methods', 'Biological psychology', 'Cognitive psychology', 'Social psychology', 'Developmental psychology'] },
  env: { cam: ['Rocks and minerals', 'Energy and the environment', 'Agriculture and the environment', 'Water and its management', 'Oceans and fisheries', 'Managing natural hazards', 'The atmosphere and human activities', 'Natural ecosystems and human activity'] },
  td: { cam: ['Geometrical drawing', 'Projection and pictorial drawing', 'Sections and developments', 'Graphic conventions and CAD'],
    uk: ['Geometrical drawing', 'Projection and pictorial drawing', 'Sections and developments', 'Graphic conventions and CAD'] },
};

/** True when a topic belongs to the student's track. Untagged topics are Nigerian. Blend shows everything. */
export function topicInTrack(topic, track) {
  if (!track || track === 'blend') return true;
  return (topic.cur || ['ng']).includes(track);
}

/** Badges for a list of curricula: [{ id, flag, name }]. */
export const badgesFor = (cur) => TRACKS.filter((t) => t.id !== 'blend' && (cur || ['ng']).includes(t.id));

/** Extra words a topic is found by in Search: its curricula, course names and areas. */
export function searchWordsFor(topic) {
  const cur = topic.cur || ['ng'];
  const words = [];
  for (const k of cur) {
    words.push(trackOf(k).name);
    const c = courseFor(topic.subjectId, topic.classId, k);
    if (c) words.push(c);
    if (topic.area?.[k]) words.push(topic.area[k]);
    words.push(className(topic.classId, k));
  }
  if (cur.includes('uk')) words.push(/^JS/.test(topic.classId) ? 'KS3' : topic.classId === 'SS3' ? 'A Level' : 'GCSE');
  if (cur.includes('cam')) words.push(/^JS/.test(topic.classId) ? 'Checkpoint' : topic.classId === 'SS3' ? 'A Level' : 'IGCSE');
  return words.join(' ').toLowerCase();
}

/** Where a certificate is kept on the profile: "JS2" for Nigerian, "JS2.cam", "JS2.uk" or "JS2.blend" otherwise. */
export const certKey = (classId, track = 'ng') => (track === 'ng' ? classId : `${classId}.${track}`);
