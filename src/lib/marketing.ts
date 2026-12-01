/**
 * The front door's content, in one place.
 *
 * WHY THE COPY IS DATA AND NOT JSX
 *
 * The product page is one long argument made in about a dozen moves, and when
 * every move is written inline the page becomes a thousand lines of markup
 * with sentences buried in it. Nobody edits that. Here the words sit in
 * ordinary arrays, so changing a feature heading or adding a question to the
 * wizard is a one line edit that cannot break a layout.
 *
 * WHAT IS DELIBERATELY ABSENT
 *
 * Numbers we cannot stand behind. No "2,000 schools", no "98% satisfaction",
 * no invented testimonial with a head teacher's name under it. The proof band
 * states things that are true of the software itself, and the stories band is
 * fed by real articles the owner publishes, so an empty blog shows an empty
 * band rather than a fiction. A claim on a marketing page is a promise the
 * support inbox has to keep.
 */

import { SUPPORT_EMAIL } from './constants';

/* ===================================================================== nav */

/**
 * The header links: four destinations, named as a visitor would say them.
 *
 * Real pages, never bare anchors, so they work from every page that draws the
 * header. The same four names are used in the footer, the sitemap and the
 * JSON-LD graph (`src/lib/seo.ts`), because a sitelink's label is taken from
 * a site's own anchor text.
 */
/** The phone menu's first row. */
export const HOME_LINK = { label: 'Home', href: '/' };

export const NAV: { label: string; href: string }[] = [
  { label: 'Features', href: '/features' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'Partners', href: '/partners' },
  { label: 'Blog', href: '/blog' },
  { label: 'About', href: '/about' },
];

/* ============================================================= the socials */

/**
 * The channels the footer draws, in order, whether or not the console has
 * been filled in.
 *
 * WHY THE PLACEHOLDERS ARE HERE AT ALL
 *
 * The row used to be built purely from `site/home`, so a fresh deployment
 * showed no social icons and the footer looked like a company with no
 * presence anywhere. These are the accounts that exist or are being opened;
 * a `#` marks one that has no address yet, and it renders as a plain icon
 * rather than a link, because a link that goes nowhere is worse than an icon
 * that waits.
 *
 * Anything set in Owner → Website overrules the row below, so the moment a
 * real address exists it can be pasted in the console without a deploy.
 */
export const SOCIAL_DEFAULTS: { key: SocialKey; label: string; href: string }[] = [
  /*
   * WhatsApp has no default address, and leads anyway.
   *
   * It was missing from this list entirely, and because the footer draws the
   * row by walking this list rather than the channels the console actually
   * holds, a WhatsApp link pasted in Owner → Website could never appear — the
   * field saved it, the site simply never looked. See `SiteFooter`.
   *
   * No placeholder here on purpose: a WhatsApp link is a real phone number or
   * a wa.me invite, so there is no plausible address to ship as a default the
   * way there is for a named account. Empty means the icon waits until the
   * console has one, which is exactly the behaviour wanted.
   */
  { key: 'whatsapp', label: 'WhatsApp', href: '' },
  { key: 'instagram', label: 'Instagram', href: 'https://www.instagram.com/getschool.app' },
  { key: 'x', label: 'X', href: 'https://x.com/getschool_app' },
  { key: 'facebook', label: 'Facebook', href: 'https://www.facebook.com/share/1DTRXgYE49/' },
  { key: 'tiktok', label: 'TikTok', href: 'https://www.tiktok.com/@getschool.app' },
  { key: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/company/getshool/' },
];

/*
 * TikTok in, YouTube out.
 *
 * A channel in this list is a promise that something is posted there. An
 * unused YouTube icon in the footer sends a proprietor to an empty page, which
 * is worse than not offering it — so the key is removed rather than left
 * pointing at a placeholder.
 */
export type SocialKey = 'whatsapp' | 'facebook' | 'instagram' | 'x' | 'tiktok' | 'linkedin';

/* ============================================================== the features */

export interface Feature {
  /** The small label over the heading. Kept short: it is read as a category. */
  eyebrow: string;
  /**
   * The feature page this card is the summary of, when there is one.
   *
   * Five of the six cards have a page of their own under `/features`, and the
   * card links to it under the page's own short name. That link is not a
   * courtesy: the stacked links under a search result are built out of a
   * site's internal linking, and a front page that describes five destinations
   * without linking to any of them has described nothing.
   *
   * The sixth card, the one about the network, has no page because it is a
   * property of the whole product rather than a thing the product does.
   */
  page?: string;
  title: string;
  /** Two sentences at most. The detail lives behind "See what is inside". */
  body: string;
  /** Revealed by the disclosure. Each line is one concrete capability. */
  detail: string[];
  /**
   * The picture at the head of the card, and the drawing behind it.
   *
   * `art` names both: the photograph is uploaded in Owner → Website, and the
   * same name selects the drawn panel in `FeatureArt` that is used if the file
   * is missing. One name, so a card can never end up with one feature's
   * picture over another feature's words.
   */
  art: FeatureArt;
}

export type FeatureArt = 'office' | 'results' | 'notes' | 'register' | 'family' | 'offline';

/* ===================================================================== faq */

export const FAQ: { q: string; a: string }[] = [
  {
    q: 'What is GetSchool and how does it work?',
    a: 'GetSchool is a school management platform powered by GetSchool AI. The office sets the school up once, adds classes, subjects, staff and pupils, and from then on teachers enter marks and take the register from their phones while the office publishes results and report cards. GetSchool AI drafts the lesson notes, schemes of work and question papers that used to take a teacher an evening. Parents get their own login for the whole household. Everything runs in a browser and installs to a phone like an app.',
  },
  {
    q: 'Which levels of school does it cover?',
    a: 'Toddler and nursery through primary, junior secondary and senior secondary. Seventeen class levels in progression order, with the grading scale set per school, so a nursery reports on a nursery scale and a secondary school reports on a WAEC style one. Schools across Africa run it: the terms, the scale and the currency are all set by your own office.',
  },
  {
    q: 'Do we need internet in every classroom?',
    a: 'No. The app installs to the phone and screens open from a local cache, so a teacher can open a register or a score sheet on a weak connection. What needs the network is saving, and a save that fails is reported rather than silently lost.',
  },
  {
    q: 'How do parents receive results?',
    a: 'No scratch card. When a result is published, it appears in the family’s portal straight away: class, term, average, position and the full report card.',
  },
  {
    q: 'What does GetSchool AI actually do?',
    a: 'It drafts. A teacher enters a topic and it returns a lesson note, a scheme of work or a question paper for that subject and class, in the school’s own format, in about a minute. The teacher edits it and submits it, and an administrator approves it exactly as before. It writes nothing to a child’s record, it reads no marks, and it publishes nothing by itself. The office buys credits and can cap them, so it cannot run up a bill on its own.',
  },
  {
    q: 'Who can see our school’s data?',
    a: 'Only your school. Records are separated per school at the database level, not merely hidden by the interface, and a teacher only reaches the classes they are assigned to. Parents see their own children and nothing else. Nobody at GetSchool reads a child’s marks.',
  },
  {
    q: 'How do we start, and what does it cost?',
    a: 'Create the school here and you can set it up the same day. Pricing depends on the size of the roll, so tell us what your school runs and we will come back with the figure that applies to you, in your own currency, along with a walkthrough set up on a school your size.',
  },
];

/* ============================================================= the wizard */

export type StepKind =
  | 'text'
  | 'email'
  | 'tel'
  | 'choice'
  | 'multi-choice'
  | 'search-choice'
  | 'longtext';

export interface WizardStep {
  id: string;
  /** Two or three words, for the review list at the end of the wizard. */
  label: string;
  /** The one question on the screen. Written as somebody would ask it aloud. */
  question: string;
  /** A line under it, when the question needs a reason rather than a rule. */
  hint?: string;
  kind: StepKind;
  placeholder?: string;
  options?: readonly string[];
  optional?: boolean;
  autoComplete?: string;
  maxLength?: number;
}

/**
 * Four questions, one at a time: name, school, phone, email. That is all the
 * team needs to call back within 24 hours; everything else is asked on the
 * call. The answers are filed for the owner under Enquiries.
 */
export const WIZARD_STEPS: readonly WizardStep[] = [
  {
    id: 'contactName',
    label: 'Your name',
    question: 'First, what is your name?',
    hint: 'So we know who we are speaking to when we call.',
    kind: 'text',
    placeholder: 'Chinelo Okafor',
    autoComplete: 'name',
    maxLength: 120,
  },
  {
    id: 'schoolName',
    label: 'School',
    question: 'What is the school called?',
    hint: 'As it appears on your letterhead.',
    kind: 'text',
    placeholder: 'Brighter Schools International',
    autoComplete: 'organization',
    maxLength: 160,
  },
  {
    id: 'phone',
    label: 'Phone',
    question: 'And a phone number?',
    hint: 'Our team calls this number within 24 hours. WhatsApp is fine.',
    kind: 'tel',
    placeholder: '0803 000 0000',
    autoComplete: 'tel',
    maxLength: 40,
  },
  {
    id: 'email',
    label: 'Email',
    question: 'And your email address?',
    hint: 'This is where your confirmation goes.',
    kind: 'email',
    placeholder: 'you@school.ng',
    autoComplete: 'email',
    maxLength: 160,
  },
];

export type WizardAnswers = Record<string, string>;

/* ============================================================ the booking */

/**
 * The slots offered for a walkthrough.
 *
 * Fixed hours rather than a real diary. A calendar that claims to know who is
 * free is a calendar that will double book somebody the first week; this
 * offers the hours we keep for demonstrations and the confirmation says out
 * loud that we will write back to confirm.
 */
export const DEMO_SLOTS = [
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
] as const;

export const DEMO_TIMEZONE = 'Africa/Lagos';

/** "14:00" as "2:00 pm". The clock a school office actually reads. */
export function clockLabel(value: string): string {
  const [rawHour, minute] = value.split(':');
  const hour = Number(rawHour);
  const suffix = hour >= 12 ? 'pm' : 'am';
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve}:${minute} ${suffix}`;
}

/** A date as the API and the email both want it, with no timezone drift. */
export function isoDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function longDate(iso: string): string {
  const when = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(when.getTime())) return iso;
  return when.toLocaleDateString('en-NG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/* ========================================================== the submission */

export interface SignupPayload {
  kind: 'signup';
  contactName: string;
  schoolName: string;
  role: string;
  email: string;
  phone: string;
  size: string;
  /** Everything the enquiry record has no column for, written out in prose. */
  note: string;
}

export interface BookingPayload {
  kind: 'demo';
  contactName: string;
  schoolName: string;
  email: string;
  phone: string;
  /** YYYY-MM-DD, in Africa/Lagos. */
  date: string;
  /** HH:mm, 24 hour, in Africa/Lagos. */
  time: string;
  timezone: string;
  note: string;
}

/**
 * Fold the answers that the enquiry record has no field for into one note.
 *
 * `productEnquiries` accepts a fixed set of keys and refuses anything else, by
 * a database rule rather than by convention. Rather than widen that record for
 * four sales questions, the extra answers are written out as readable lines,
 * which is the form the person reading them in the console wants anyway.
 */
export function composeNote(answers: WizardAnswers): string {
  const lines = [
    ['Location', [answers.city, answers.state].filter(Boolean).join(', ')],
    ['School type', answers.sections],
    ['Using now', answers.usingNow],
    ['Wants to start', answers.urgency],
    ['Best time to call', answers.contactTime],
  ] as const;

  const facts = lines
    .filter(([, value]) => Boolean(value && value.trim()))
    .map(([label, value]) => `${label}: ${value}`)
    .join('\n');

  const free = (answers.note ?? '').trim();
  const body = free ? `${facts}\n\nIn their words:\n${free}` : facts;

  /*
   * Where the click came from, appended to the note.
   *
   * Carried in the note rather than as new fields on the enquiry, because the
   * office reads these as one block of text in an email and the alternative is
   * five new columns that are empty for every enquiry that did not come from
   * an advert.
   *
   * Set by `/create` from the URL on arrival. Absent for anybody who found the
   * form on the site itself, which is exactly the distinction worth recording.
   */
  const campaign = (globalThis as { __gsCampaign?: Record<string, string | undefined> }).__gsCampaign;
  if (!campaign) return body;

  const tags = Object.entries(campaign)
    .filter(([, v]) => Boolean(v))
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');

  return tags ? `${body}\n\nCame from:\n${tags}` : body;
}

/**
 * Send it.
 *
 * One endpoint for both the sign up and the booking, because both end in the
 * same two emails: one to the office and one back to the person who filled it
 * in. The endpoint also files the sign up as a product enquiry, so the owner
 * console keeps its single list of leads.
 *
 * A failure is thrown with a sentence somebody can act on. The caller shows it
 * beside the button with the support address, so nobody is ever left with a
 * dead form and no way through.
 */
export interface OfficeOutcome {
  /** The lead reached the owner console. */
  filed: boolean;
  /** The office copy left the building, so a confirmation is coming too. */
  emailed: boolean;
}

export async function submitToOffice(
  payload: SignupPayload | BookingPayload,
): Promise<OfficeOutcome> {
  let response: Response;

  try {
    response = await fetch('/api/enquiry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'We could not reach the server. Check your connection and try once more.',
    );
  }

  if (response.ok) {
    /*
     * The endpoint files the lead before it tries to email anybody, so a
     * success can mean either "filed and emailed" or "filed, but the mail
     * relay is down". The sheet reads these two so it can stop promising a
     * confirmation email that is not coming, and say the true thing instead.
     * An older deployment answers `{ok:true}` with neither flag; assume both,
     * which is what it used to guarantee.
     */
    const body = (await response.json().catch(() => ({}))) as Partial<OfficeOutcome>;
    return { filed: body.filed ?? true, emailed: body.emailed ?? true };
  }

  let message = `Something went wrong at our end. Please try once more, or write to ${SUPPORT_EMAIL}.`;
  try {
    const body = (await response.json()) as { error?: string };
    if (body?.error) message = body.error;
  } catch {
    /* A non JSON error page. The default sentence is better than its HTML. */
  }
  throw new Error(message);
}

/* ================================================== the front door, 2026 */

/** The four moves of a term. A real sequence, which is why it is numbered. */
export const TERM_STEPS: { title: string; body: string }[] = [
  {
    title: 'Set up once',
    body: 'Classes, subjects, staff and pupils go in at the start. Nothing is typed twice.',
  },
  {
    title: 'Mark and register',
    body: 'Teachers enter scores and take the register on their phones, between periods.',
  },
  {
    title: 'Compile the term',
    body: 'GetSchool adds up the marks, ranks the class and builds every report card.',
  },
  {
    title: 'Publish to families',
    body: 'Results reach every household in the portal, the same afternoon.',
  },
];

/**
 * One line per feature page, for the shelf on the front page. The pages' own
 * descriptions are written for a search result and run two lines too long for
 * a card.
 */
export const FEATURE_BLURBS: Record<string, string> = {
  'getschool-ai': 'Lesson notes, schemes of work and question papers, drafted in about a minute.',
  'report-cards': 'Marks in once. Positions, averages and every card, done for you.',
  'lesson-notes': 'A lesson note from a topic, drafted by GetSchool AI in about a minute.',
  attendance: 'One tap per child. The term total lands on the report card.',
  'question-papers': 'Papers built from your subject’s own question bank, ready to print.',
  'parent-portal': 'One login for the whole family. No scratch card to buy.',
  'cbt-exams': 'Objective tests on any phone or computer, marked the moment they are submitted.',
  'id-cards': 'Student ID cards with photo and signature, ready to print and laminate.',
  'school-fees': 'Fees, payments and numbered receipts. Parents see the balance on their phone.',
};

