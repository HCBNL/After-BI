/**
 * What GetSchool charges, in naira, per pupil, per term.
 *
 * WHY PER PUPIL PER TERM
 *
 * Because that is the unit a Nigerian proprietor already thinks in. School
 * fees are set per pupil per term, budgets are approved per term, and the
 * bursary's spreadsheet has one row per child. A monthly SaaS price asks a head
 * teacher to divide by three and multiply by a roll that changes twice a year;
 * a per-pupil term price is a number they can check against their own fee sheet
 * in one line. It also scales the way the value does — a 90-pupil nursery and a
 * 1,400-pupil secondary school get very different amounts of software out of
 * the same product, and should not pay the same for it.
 *
 * WHERE IT LIVES
 *
 *   site/pricing     one document, the whole price list
 *
 * A root document, not per school, because it is GetSchool's price list rather
 * than any school's record. `firestore.rules` gives it a public read — the
 * product page shows these prices to somebody who has not signed in — and
 * refuses every write to anybody but the platform owner.
 *
 * WHAT A SCHOOL ACTUALLY PAYS
 *
 * The plan gives the rate; `SchoolTenant.subscriptionFee` overrides it with the
 * figure that was actually negotiated. Both exist on purpose. A price list
 * nobody can depart from is a price list that loses deals, and a negotiated
 * figure with no list behind it is a number nobody can explain six months
 * later. `feeFor()` below is the one place that resolves the two.
 */

import { doc, getDoc, setDoc } from 'firebase/firestore';
import { requireDb } from './firebase';
import type { Access, Tier } from './plans';

const SITE = 'site';
const DOC = 'pricing';

export interface Plan {
  /** Stable. A school's tenant record stores this, so it must not be reused. */
  id: string;
  name: string;
  /** One line under the name on the product page. */
  tagline: string;
  /**
   * Naira, per pupil, per term. Whole naira — kobo on a school invoice is
   * noise, and every price on this list will end in a round hundred anyway.
   */
  perStudentPerTerm: number;
  /**
   * The floor, in naira per term.
   *
   * A nine-pupil crèche costs the same to serve as a ninety-pupil one — the
   * same database, the same support call, the same free tier of everything —
   * so a pure per-head price at the small end is a price that loses money. This
   * is what a school pays when the per-head sum comes to less.
   */
  minimumPerTerm: number;
  /** AI drafting credits granted per term on this plan. See `OwnerAi`. */
  aiCreditsPerTerm: number;
  /** Shown as ticks on the product page. Short lines, not sentences. */
  features: string[];
  /** Exactly one plan may carry this. It gets the highlighted card. */
  popular?: boolean;

  /**
   * A blue verified tick beside the plan's name, as social platforms use it.
   *
   * Reserved for the top tier, and read by a proprietor exactly as it is read
   * everywhere else: this is the full, confirmed, nothing-held-back one. It
   * says nothing the feature list does not, which is the point — a mark is
   * taken in at a glance and a list has to be read.
   */
  verified?: boolean;

  /**
   * A short pill above the name — "Best offer", "Most popular".
   *
   * Free text rather than a fixed set, because the right word changes with
   * the season and with who is being sold to, and needing a deployment to
   * change one is how a pricing page goes stale. Kept to a couple of words by
   * the editor; anything longer wraps and stops looking like a badge.
   */
  badge?: string;

  /**
   * Which of the three tiers this plan gives a school. See `src/lib/plans.ts`.
   * Missing on a plan saved before tiers existed; `planTier()` works it out
   * from the id until the owner saves the plan again.
   */
  tier?: Tier;
}

/**
 * GetSchool Custom: a system built for one school, as a consulting project.
 *
 * Not a fourth plan. A school on it does not use the shared GetSchool app; we
 * build, brand and hand over its own. So it has no per-pupil price and the
 * calculator never sees it: it is priced per project, after a conversation.
 */
export interface CustomBuild {
  /** Off hides the card on the Pricing page. */
  enabled: boolean;
  name: string;
  tagline: string;
  /** Short lines, shown as ticks. */
  points: string[];
  /** Where a price would be, e.g. "Priced per project". */
  priceLine: string;
}

export const DEFAULT_CUSTOM: CustomBuild = {
  enabled: true,
  name: 'GetSchool Custom',
  tagline: 'For large schools and groups that want their own system, built around how they run.',
  points: [
    'Your own software, under your own name and web address',
    'Built around your processes, not the other way round',
    'We design, build and set it up, then train your staff',
    'Ongoing support and changes as the school grows',
  ],
  priceLine: 'Priced per project',
};

export interface Pricing {
  plans: Plan[];
  /** The custom-build card under the plans. Missing reads as `DEFAULT_CUSTOM`. */
  custom?: CustomBuild;
  /**
   * Shown under the table. The place to say what a term is, when an invoice
   * goes out, and what happens if the roll changes mid-term — the questions a
   * proprietor asks before they will commit to anything.
   */
  note: string;
  /**
   * The owner's choice of tier for each tiered part of the product, keyed by
   * `Capability.key`. Anything missing takes its default; `resolveAccess()`
   * lays one over the other.
   */
  access?: Partial<Access>;
  updatedAt?: string;
}

/**
 * The list a new platform starts with.
 *
 * Real numbers rather than zeroes, because a pricing screen that opens empty
 * gives the owner nothing to react to, and reacting to a number is far easier
 * than inventing one. These are a starting point to edit, not a recommendation:
 * ₦1,200 a term is ₦3,600 a year per child, which sits under 1% of a typical
 * Lagos private-school fee and is the kind of line an administrator can get
 * signed off without a meeting.
 */
export const DEFAULT_PRICING: Pricing = {
  plans: [
    /*
     * The real plans and prices, used until the owner saves different ones on
     * Owner → Pricing. Ids stay as they were ('starter', 'school', 'group')
     * because schools already created store them; the names are what people see.
     */
    {
      id: 'starter',
      name: 'Starter',
      tagline: 'The records, the results and the parents.',
      perStudentPerTerm: 3_000,
      minimumPerTerm: 40_000,
      aiCreditsPerTerm: 150,
      tier: 'starter',
      features: [
        'Pupils, staff, classes and subjects',
        'Marks, broadsheets and report cards',
        'Attendance register',
        'Parent/Guardian portal',
        'Notices to staff and parents',
      ],
    },
    {
      id: 'school',
      name: 'Standard',
      tagline: 'The whole school year, run from the app.',
      perStudentPerTerm: 5_500,
      minimumPerTerm: 90_000,
      aiCreditsPerTerm: 600,
      popular: true,
      badge: 'Most popular',
      tier: 'standard',
      features: [
        'Everything in Starter',
        'GetSchool AI for lesson notes and tests',
        'Lesson notes with approvals',
        'Question bank and printed papers',
        'Report cards by PDF and WhatsApp',
      ],
    },
    {
      id: 'group',
      name: 'Premium',
      tagline: 'Exams on screen and the school’s money, accounted for.',
      perStudentPerTerm: 9_500,
      minimumPerTerm: 250_000,
      aiCreditsPerTerm: 2_000,
      verified: true,
      badge: 'Best offer',
      tier: 'premium',
      features: [
        'Everything in Standard',
        'CBT exam hall',
        'Fees, payments and receipts',
        'Priority support',
        'The largest GetSchool AI allowance',
      ],
    },
  ],
  note:
    'Prices are per pupil, per term, in naira. A term is billed on the roll at the start of it — a child admitted mid-term is not charged until the next one, and a child who leaves is not refunded. Invoices go out in the first week of the term.',
};

export async function getPricing(): Promise<Pricing> {
  try {
    const snap = await getDoc(doc(requireDb(), SITE, DOC));
    if (!snap.exists()) return DEFAULT_PRICING;
    const stored = snap.data() as Partial<Pricing>;
    return {
      plans: stored.plans?.length ? stored.plans : DEFAULT_PRICING.plans,
      note: stored.note ?? DEFAULT_PRICING.note,
      access: stored.access ?? {},
      custom: { ...DEFAULT_CUSTOM, ...(stored.custom ?? {}) },
      updatedAt: stored.updatedAt,
    };
  } catch {
    /* Same reasoning as `getSiteHome`: the product page must still draw. */
    return DEFAULT_PRICING;
  }
}

/**
 * The price list for the public pages, read once per visit.
 *
 * The Features page and the front page need it only to know which features
 * wear the Premium badge, so one read is shared between them and a visitor
 * moving between pages does not pay for it twice.
 */
let publicPricing: Promise<Pricing> | null = null;
export function getPricingOnce(): Promise<Pricing> {
  publicPricing ??= getPricing();
  return publicPricing;
}

export async function savePricing(pricing: Pricing): Promise<void> {
  await setDoc(
    doc(requireDb(), SITE, DOC),
    { ...pricing, updatedAt: new Date().toISOString() },
    { merge: true },
  );
  publicPricing = null;
}

/* ------------------------------------------------------------ arithmetic */

/**
 * What one school owes for one term.
 *
 * `negotiated` wins when it is set to anything above zero — that is the number
 * on the actual agreement, and the price list is what it was negotiated down
 * from. Returned with the reason so a screen can say which of the two it used
 * rather than showing a figure the owner has to reverse-engineer.
 */
export function feeFor(
  plan: Plan | undefined,
  students: number,
  negotiated?: number,
): { amount: number; basis: 'negotiated' | 'per-student' | 'minimum' | 'none' } {
  if (negotiated && negotiated > 0) return { amount: negotiated, basis: 'negotiated' };
  if (!plan) return { amount: 0, basis: 'none' };

  const headline = plan.perStudentPerTerm * Math.max(0, students);
  return headline >= plan.minimumPerTerm
    ? { amount: headline, basis: 'per-student' }
    : { amount: plan.minimumPerTerm, basis: 'minimum' };
}

