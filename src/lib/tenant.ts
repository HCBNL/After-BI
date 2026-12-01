/**
 * Which school this session is looking at.
 *
 * GetSchool is one deployment serving many schools, and the whole safety of
 * that rests on one decision made here: **every school's data lives in its own
 * subtree**, at `schools/{schoolId}/…`, rather than in shared root collections
 * with a `schoolId` field on each document.
 *
 * The alternative — one `students` collection for everybody, filtered by
 * `where('schoolId', '==', …)` — is the more common shape and it is the wrong
 * one for this app. Three reasons, in order of how much they would cost:
 *
 *   1. **A forgotten `where` is a data breach.** With shared collections, one
 *      query written without the filter returns every child in every school on
 *      the platform. There are ninety-odd queries in `db.ts`; "we always
 *      remember" is not a security model. Under a subtree, a path without a
 *      school id is not a valid path — the mistake cannot compile into a leak.
 *   2. **The rules become one rule.** `match /schools/{id}/{doc=**}` with a
 *      single membership check covers every collection, present and future. The
 *      shared-collection version needs the tenant check repeated in every rule,
 *      and a new collection added without it is silently world-readable to
 *      every other school.
 *   3. **Indexes stay sane.** Every composite index would need `schoolId` as
 *      its first field, and Firestore's limit is real.
 *
 * The one exception is `users/{uid}`, which stays a root collection. It has to:
 * signing in gives us a uid and nothing else, and the profile at that uid is
 * what *tells* us the school. A per-school user collection would need the
 * school id to find the document that contains the school id.
 */

import type { Tier } from './plans';

const NOT_SET =
  'No school is selected. The signed-in account has no school on its profile, which an administrator needs to fix.';

let activeSchoolId: string | null = null;

type SchoolListener = (schoolId: string | null) => void;
const listeners = new Set<SchoolListener>();

/**
 * Be told when the session changes school.
 *
 * `BrandProvider` sits above `AuthProvider` — it has to, because the public
 * pages need a school's name before anybody signs in — so it cannot read the
 * tenant from a React context that does not exist yet. Without this
 * subscription it fired one `getSettings()` at boot, when `requireSchool()`
 * still throws, caught the error, and never tried again: every school saw the
 * bundled default name and crest for the whole visit.
 *
 * Returns an unsubscribe function, so an effect can hand it straight back.
 */
export function onActiveSchoolChange(listener: SchoolListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Set from the signed-in user's profile, or from the school named in a public
 * link. Cleared on sign-out.
 */
export function setActiveSchool(schoolId: string | null): void {
  const next = schoolId && schoolId.trim() ? schoolId.trim() : null;
  if (next === activeSchoolId) return;
  activeSchoolId = next;
  for (const listener of listeners) listener(next);
}

export function getActiveSchool(): string | null {
  return activeSchoolId;
}

/**
 * The school id, or a readable error.
 *
 * Throwing is deliberate and it is the point of this function. A read that
 * silently fell back to a default school, or to the root, is exactly the bug
 * this whole file exists to make impossible — better a screen that says
 * something is wrong than a screen showing another school's children.
 */
export function requireSchool(): string {
  if (!activeSchoolId) throw new Error(NOT_SET);
  return activeSchoolId;
}

/**
 * `schools/{id}` itself — the tenant record.
 *
 * Deliberately thin. What a school *is* (its name, crest, colours, term dates)
 * lives in `schools/{id}/settings/school` with everything else it owns; this
 * document carries only what the platform needs to know about the tenant
 * before anybody signs in: whether it exists, and whether it is still paying.
 */
export const TENANTS = 'schools';

export type SubscriptionStatus = 'trial' | 'active' | 'past-due' | 'suspended';

export interface SchoolTenant {
  id: string;
  /** For the sign-in screen, before any school data has loaded. */
  name: string;
  /** Lowercase, url-safe. Reserved for `getschool.app/s/{slug}` later. */
  slug: string;
  status: SubscriptionStatus;
  createdAt: string;
  /** ISO date the current period ends. Read server-side, never enforced here. */
  renewsAt?: string;
  /** Pupils on the roll at last count — what the subscription is priced on. */
  seats?: number;

  /**
   * WHERE THE SCHOOL IS, ON THE TENANT RECORD RATHER THAN ONLY IN ITS SETTINGS.
   *
   * The owner's list has to group, filter and count by country, and the
   * school's own `settings/school` document is inside its subtree: reading it
   * for every school would be one extra read per row on a screen that already
   * lists everything. So the country code and its division are copied here,
   * where the list already reads.
   *
   * `countryCode` is an ISO code from `lib/curricula/countries.ts`,
   * `division` one of that country's states or regions from `lib/places.ts`.
   * Both are chosen from the list, never typed — see the note at the top of
   * that file. Optional, because every school created before this has neither.
   */
  countryCode?: string;
  division?: string;

  /**
   * What this school pays, per period, in naira.
   *
   * Typed by the platform owner rather than derived from a price list, because
   * a Nigerian school's fee is negotiated: a 90-pupil nursery and a 1,400-pupil
   * secondary school on the same platform do not pay the same, and neither
   * pays a published rate. Summed across active schools it is the only honest
   * revenue figure the dashboard can show — every naira in it was entered by
   * the person it is owed to.
   */
  subscriptionFee?: number;

  /**
   * Which plan this school is on — a `Plan.id` from `site/pricing`.
   *
   * The plan gives the rate; `subscriptionFee` above overrides it with what
   * was actually agreed. Both are kept because a negotiated figure with no
   * price list behind it is a number nobody can explain a year later, and a
   * price list nobody may depart from loses deals. `feeFor()` in
   * `src/lib/pricing.ts` is the one place that resolves the two.
   */
  planId?: string;

  /**
   * The tier that plan gives, copied here by the owner's screen whenever a
   * plan is assigned or moved to another tier. The school reads its own tier
   * from this one document and never needs the price list. See `plans.ts`.
   */
  planTier?: Tier;

  /** Free text the owner keeps about this school. Never shown inside it. */
  note?: string;

  /**
   * The picture behind the summary cards on that school's home screen.
   *
   * On the tenant record rather than in the school's own `settings/school`
   * because it is set from the platform side, and because the rules already
   * let a member read this document and refuse them every write to it — so a
   * school cannot quietly swap the banner the platform gave it.
   *
   * A Cloudinary delivery URL, or empty for none. The card falls back to its
   * plain surface, which is what every school gets on day one.
   */
  homeBanner?: string;
  /**
   * AI credits remaining this period.
   *
   * Mirrored here rather than derived, so the administrator's meter is one
   * document read instead of an aggregation over `aiUsage`. The server decrements
   * it inside the same transaction that authorises a generation, which is what
   * makes it authoritative rather than decorative.
   */
  aiCredits?: number;
  aiCreditsPerPeriod?: number;
}
