/**
 * The three tiers, and which parts of the product belong to which.
 *
 * WHY TIERS AND NOT PLANS
 *
 * A plan (`src/lib/pricing.ts`) is a price: a name, a rate per pupil, a floor.
 * The owner renames plans, adds a bespoke one for a group of schools, runs a
 * promotion. None of that should change what a school can open. So what a
 * school can open is decided by a TIER, of which there are exactly three and
 * always will be, and every plan points at one of them.
 *
 *   plan "School", ₦1,200   ─┐
 *   plan "Promo 2027", ₦900 ─┴─►  tier "standard"  ─►  what the school gets
 *
 * Renaming a plan changes the price list. Moving a plan to another tier changes
 * what its schools can open. The two never get confused.
 *
 * WHERE IT IS DECIDED
 *
 *   CAPABILITIES below        the parts of the product that can be tiered, and
 *                             the tier each one starts in
 *   site/pricing.access       the owner's own choices, on top of those defaults
 *                             (Owner → Pricing → "What each tier opens")
 *   site/pricing.plans[].tier which tier a plan belongs to
 *   schools/{id}.planTier     copied onto the school when the owner assigns a
 *                             plan, so the school knows its tier from the one
 *                             document it already reads, without the price list
 *
 * WHAT IS NOT DONE YET
 *
 * Nothing is locked. `canUse()` answers the question; no screen asks it yet.
 * When locking is switched on it is one call at each door (the menu tile and
 * the route), and the answer is already here.
 */

export type Tier = 'starter' | 'standard' | 'premium';

export const TIERS: { id: Tier; name: string; blurb: string }[] = [
  { id: 'starter', name: 'Starter', blurb: 'The records, the results and the parents.' },
  { id: 'standard', name: 'Standard', blurb: 'The whole school year, run from the app.' },
  { id: 'premium', name: 'Premium', blurb: 'Exams on screen and the school’s money, accounted for.' },
];

const RANK: Record<Tier, number> = { starter: 0, standard: 1, premium: 2 };

export function isTier(value: unknown): value is Tier {
  return value === 'starter' || value === 'standard' || value === 'premium';
}

export function tierName(tier: Tier): string {
  return TIERS.find((t) => t.id === tier)?.name ?? 'Starter';
}

/** Whether a school on `have` gets something that starts at `needs`. */
export function tierReaches(have: Tier, needs: Tier): boolean {
  return RANK[have] >= RANK[needs];
}

/* ------------------------------------------------------- the catalogue */

export interface Capability {
  /** Stable. Stored in `site/pricing.access`, so never renamed. */
  key: string;
  name: string;
  /** One line for the owner's table. */
  detail: string;
  /** Where it sits until the owner says otherwise. */
  defaultTier: Tier;
  /**
   * The feature page that describes it, if it has one. This is how the
   * Features page knows to draw the Premium badge.
   */
  featureSlug?: string;
  /** Always open. The product is not the product without these. */
  fixed?: boolean;
}

export const CAPABILITIES: Capability[] = [
  { key: 'records', name: 'Pupils, staff and classes', detail: 'Admissions, class lists, subjects, families.', defaultTier: 'starter', fixed: true },
  { key: 'results', name: 'Marks and report cards', detail: 'Score sheets, broadsheets, positions, report cards.', defaultTier: 'starter', featureSlug: 'report-cards', fixed: true },
  { key: 'parent-portal', name: 'Parent portal', detail: 'One login per family: results, attendance, notices.', defaultTier: 'starter', featureSlug: 'parent-portal' },
  { key: 'attendance', name: 'Attendance register', detail: 'The daily register and term totals.', defaultTier: 'starter', featureSlug: 'attendance' },
  { key: 'notices', name: 'Notices', detail: 'Messages from the office to staff and families.', defaultTier: 'starter' },
  { key: 'report-card-export', name: 'Report cards by PDF and WhatsApp', detail: 'Any child’s card, saved or sent from the office.', defaultTier: 'standard' },
  { key: 'ai', name: 'GetSchool AI', detail: 'Drafts lesson notes, schemes of work and papers.', defaultTier: 'standard', featureSlug: 'getschool-ai' },
  { key: 'lesson-notes', name: 'Lesson notes and approvals', detail: 'Notes submitted, approved and filed.', defaultTier: 'standard', featureSlug: 'lesson-notes' },
  { key: 'question-papers', name: 'Question bank and papers', detail: 'Printable papers and marking schemes.', defaultTier: 'standard', featureSlug: 'question-papers' },
  { key: 'interface-colour', name: 'School colours on the app', detail: 'The interface in the school’s own colour.', defaultTier: 'standard' },
  { key: 'cbt', name: 'CBT Exam Hall', detail: 'Tests on a screen, PINs, instant marking.', defaultTier: 'premium', featureSlug: 'cbt-exams' },
  { key: 'fees', name: 'Fees & Bursary', detail: 'Fee schedules, payments, receipts, parent balances.', defaultTier: 'premium', featureSlug: 'school-fees' },
];

export type Access = Record<string, Tier>;

/** The defaults with the owner's choices laid over them. Unknown keys are ignored. */
export function resolveAccess(stored?: Partial<Access> | null): Access {
  const out: Access = {};
  for (const cap of CAPABILITIES) {
    const chosen = stored?.[cap.key];
    out[cap.key] = cap.fixed ? 'starter' : isTier(chosen) ? chosen : cap.defaultTier;
  }
  return out;
}

/** The tier a feature page belongs to, or undefined when no capability names it. */
export function tierForFeature(slug: string, access: Access): Tier | undefined {
  const cap = CAPABILITIES.find((c) => c.featureSlug === slug);
  return cap ? access[cap.key] : undefined;
}

/* --------------------------------------------------- plans and schools */

/**
 * The tier of a plan that was saved before tiers existed, from its id. The
 * three plans the platform shipped with map onto the three tiers; anything
 * else the owner made is Standard until they say otherwise.
 */
export function tierFromPlanId(planId: string | undefined): Tier {
  if (!planId || planId === 'starter') return 'starter';
  if (planId === 'group' || planId === 'premium') return 'premium';
  return 'standard';
}

export function planTier(plan: { id: string; tier?: Tier } | undefined): Tier {
  if (!plan) return 'starter';
  return isTier(plan.tier) ? plan.tier : tierFromPlanId(plan.id);
}

/** A school's tier, from its tenant record alone. */
export function schoolTier(tenant: { planId?: string; planTier?: Tier } | null | undefined): Tier {
  if (!tenant) return 'starter';
  return isTier(tenant.planTier) ? tenant.planTier : tierFromPlanId(tenant.planId);
}
