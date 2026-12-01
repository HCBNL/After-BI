/**
 * The Partner Programme, as the public site shows it.
 *
 * A share of what each school pays, up to 20% by default, for every school a
 * partner introduces that subscribes and pays. The numbers are edited in
 * Owner → Website.
 *
 * WHAT IS EDITABLE, AND WHAT IS NEVER INVENTED
 *
 * Packages start from four partner tracks drawn straight from the proposal's
 * "Who makes a great partner". Testimonies and teachers' comments start EMPTY:
 * they are real people's words, so they are only ever what the owner types in.
 * A section with nothing in it is not drawn.
 *
 * Kept free of Firebase and jsPDF so the public page can import it cheaply.
 */


export const PARTNER_DEFAULTS = {
  /** Up to this share of what the school pays, in per cent. */
  reward: 20,
  minPupils: 150,
  payDays: 14,
} as const;

/** One partner package, drawn as a card on the shelf. */
export interface PartnerPackage {
  id: string;
  name: string;
  /** Who it is for, one line. */
  audience: string;
  /** Two or three sentences. */
  blurb: string;
  /** What the partner gets, one line each. `{reward}` is replaced with the amount. */
  perks: string[];
  /** Overrides the programme reward on this card, in per cent. 0 = use the programme's. */
  reward?: number;
  /** 16:9 picture. Empty draws a designed panel. */
  image?: string;
  /** Wears the "Most popular" ribbon. */
  featured?: boolean;
}

/** A partner's own words. */
export interface PartnerTestimony {
  quote: string;
  name: string;
  role: string;
  photo?: string;
}

/** A teacher's comment, for the moving strip. */
export interface TeacherComment {
  quote: string;
  name: string;
  /** "Class teacher, Primary 4 · Lagos" */
  role: string;
  photo?: string;
}

export interface PartnerSettings {
  reward?: number;
  minPupils?: number;
  payDays?: number;
  packages?: PartnerPackage[];
  testimonies?: PartnerTestimony[];
  comments?: TeacherComment[];
}

export const DEFAULT_PACKAGES: PartnerPackage[] = [
  {
    id: 'voice',
    name: 'Educator Voice',
    audience: 'Creators followed by teachers and school owners',
    blurb:
      'Your audience already trusts what you recommend. Introduce GetSchool to the school owners who follow you and we do the rest.',
    perks: ['Up to {reward} of what each school pays', 'We run every demonstration ourselves', 'No cap on the number of schools'],
    featured: true,
  },
  {
    id: 'trainer',
    name: 'Trainer & Consultant',
    audience: 'Trainers and school-improvement experts',
    blurb:
      'You are already in the staff room helping schools improve. GetSchool gives the schools you advise a tool that makes the improvement stick.',
    perks: ['Up to {reward} of what each school pays', 'Setup, data loading and training handled by us', 'Schools look better for it, and so do you'],
  },
  {
    id: 'association',
    name: 'Association Leader',
    audience: 'Leaders of school and teacher associations',
    blurb:
      'Bring a modern, African-built school system to your members, with one introduction at a time or a whole chapter at once.',
    perks: ['Up to {reward} of what each school pays', 'Walkthroughs arranged for your members', 'Paid within {payDays} working days'],
  },
  {
    id: 'supplier',
    name: 'School Supplier',
    audience: 'Books, uniforms, ICT and furniture suppliers',
    blurb:
      'You visit schools every term. Add GetSchool to the conversation and earn on every school that comes on board.',
    perks: ['Up to {reward} of what each school pays', 'Nothing to install, sell or support', 'Paid by bank transfer in your name'],
  },
];

export interface ResolvedPartners {
  reward: number;
  minPupils: number;
  payDays: number;
  rewardText: string;
  packages: PartnerPackage[];
  testimonies: PartnerTestimony[];
  comments: TeacherComment[];
}

/** Settings from `site/home` with the defaults filled in and blanks dropped. */
export function resolvePartners(raw: PartnerSettings | undefined): ResolvedPartners {
  /* A share in per cent. An old saved amount in naira (over 100) falls back to the default. */
  const savedReward = Number(raw?.reward);
  const reward = savedReward > 0 && savedReward <= 100 ? Math.round(savedReward) : PARTNER_DEFAULTS.reward;
  const minPupils = Number(raw?.minPupils) > 0 ? Math.round(Number(raw?.minPupils)) : PARTNER_DEFAULTS.minPupils;
  const payDays = Number(raw?.payDays) > 0 ? Math.round(Number(raw?.payDays)) : PARTNER_DEFAULTS.payDays;
  const saved = (raw?.packages ?? []).filter((p) => p.name?.trim());
  return {
    reward,
    minPupils,
    payDays,
    rewardText: `${reward}%`,
    /* `undefined` means never edited: show the starting four. An empty list
       saved on purpose shows none. */
    /* Four at most: the network drawing has four places. */
    packages: (raw?.packages ? saved : DEFAULT_PACKAGES).slice(0, 4),
    testimonies: (raw?.testimonies ?? []).filter((t) => t.quote?.trim() && t.name?.trim()),
    comments: (raw?.comments ?? []).filter((c) => c.quote?.trim() && c.name?.trim()),
  };
}

/* ------------------------------------------------- in the owner console */

const PARTNER_LINE = /^partner programme application\.?/i;

/**
 * Whether a product enquiry is a Partner Programme application rather than a
 * school. `api/enquiry.ts` files both into `productEnquiries`, prefixing the
 * name with "Partner:" and starting the note with a fixed line.
 */
export function isPartnerEnquiry(row: { schoolName?: string; note?: string }): boolean {
  return /^partner:/i.test(row.schoolName ?? '') || PARTNER_LINE.test((row.note ?? '').trim());
}

/** The organisation or person, without the "Partner:" prefix. */
export function partnerTitle(schoolName: string | undefined): string {
  return (schoolName ?? '').replace(/^partner:\s*/i, '').trim();
}

/** The note without its fixed first line. */
export function partnerNote(note: string | undefined): string {
  return (note ?? '').trim().replace(PARTNER_LINE, '').trim();
}
