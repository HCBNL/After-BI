/**
 * Two commercial offers beyond the three plans, as the public site and the
 * proposals describe them:
 *
 *   AfterBI Custom     a system built for one business, priced per project
 *   Partner Programme  a cash reward for every business a partner introduces
 *
 * Both start from the defaults below and are edited in Platform, Website,
 * stored on `site/home`, so the Pricing page, the Partners page and the
 * proposals never disagree. Free of Firebase, so public pages import it
 * cheaply.
 *
 * NOTHING IS INVENTED
 *
 * Testimonies start empty: they are real people's words, so they are only
 * ever what the owner types in, and a section with nothing in it is not drawn.
 */



/* ================================================================ Custom */

export interface CustomBuild {
  /** Off hides the card on the Pricing page and the option in proposals. */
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
  name: 'AfterBI Custom',
  tagline: 'For manufacturers and groups that want their own system, built around how they distribute.',
  points: [
    'Your own software, under your own name and web address',
    'Built around your route to market, approval chain and reports',
    'We design, build, migrate your data and train your teams',
    'Ongoing support and changes as the business grows',
  ],
  priceLine: 'Priced per project',
};

export function resolveCustom(raw: Partial<CustomBuild> | undefined): CustomBuild {
  const points = (raw?.points ?? DEFAULT_CUSTOM.points).map((p) => p.trim()).filter(Boolean);
  return {
    enabled: raw?.enabled ?? DEFAULT_CUSTOM.enabled,
    name: raw?.name?.trim() || DEFAULT_CUSTOM.name,
    tagline: raw?.tagline?.trim() || DEFAULT_CUSTOM.tagline,
    points: points.length ? points : DEFAULT_CUSTOM.points,
    priceLine: raw?.priceLine?.trim() || DEFAULT_CUSTOM.priceLine,
  };
}

/* ================================================================ Partners */

export interface PartnerPackage {
  id: string;
  name: string;
  /** Who it is for, one line. */
  audience: string;
  /** Two or three sentences. */
  blurb: string;
  /** What the partner gets, one line each. `{reward}` and `{payDays}` are filled in. */
  perks: string[];
  /** 16:9 picture. Empty draws a designed panel. */
  image?: string;
  featured?: boolean;
}

export interface PartnerTestimony {
  quote: string;
  name: string;
  role: string;
  photo?: string;
}

export interface PartnerSettings {
  reward?: number;
  payDays?: number;
  packages?: PartnerPackage[];
  testimonies?: PartnerTestimony[];
}

