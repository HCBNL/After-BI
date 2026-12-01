/**
 * The five things GetSchool does, each as a page of its own.
 *
 * WHY THESE ARE PAGES AND NOT THE ANCHORS WE ALREADY HAD
 *
 * The stacked links under a Google result — the ones under Jumia's listing —
 * are sitelinks, and they cannot be switched on with markup. Google builds
 * them when it can tell, by itself, that a site has a small number of clearly
 * named destinations that people actually go to. Three things decide whether
 * it can tell:
 *
 *   1. Each destination is a SEPARATE URL that returns a page of its own.
 *      `/#features` is not a destination; it is the front page again. A
 *      crawler asked to fetch it fetches the same document and learns nothing,
 *      which is why a site whose whole product story lives in anchors gets one
 *      blue link and no stack under it.
 *   2. Each has a short, distinct name, used consistently as the anchor text
 *      of the internal links pointing at it. Sitelink labels are drawn from
 *      how a site links to itself, not from its titles.
 *   3. Each is linked from the front page and from the footer, so the internal
 *      link graph agrees with the sitemap.
 *
 * So this file is the single source for all three: the pages themselves, the
 * navigation that links to them, the sitemap, and the `SiteNavigationElement`
 * and `ItemList` nodes in the JSON-LD graph. One list, one set of names, no
 * chance of the markup describing a shape the site does not have.
 *
 * FIVE, AND WHY IT IS NOT EIGHT
 *
 * Google shows up to six sitelinks and usually four. A site declaring fifteen
 * equally important destinations has declared none. These five are the five
 * things a head teacher searches for by name — report cards, lesson notes,
 * attendance, question papers, the parent portal — which is also the honest
 * answer to "what does this software do".
 *
 * WHAT IS NOT HERE
 *
 * No pricing claim, no rating, no "trusted by N schools". Every sentence below
 * is a description of something in the product that a visitor can be shown on
 * request. The one thing a marketing page must never do is describe a feature
 * that does not exist, because the first school to sign up finds out.
 */

/**
 * The light half: what the navigation, the front page, the sitemap graph and
 * the owner console need. The long copy for each page lives in
 * `featureContent.ts`, which only the feature pages themselves load, so the
 * front page does not download eight pages of prose it never shows.
 */
export interface FeatureLink {
  /** The URL segment. Chosen for what a person would type, not for the code. */
  slug: string;
  /**
   * The short name, and it does double duty: the anchor text of every internal
   * link pointing at this page, and what a sitelink under a search result would
   * read. Two or three words, no verb, no brand name.
   */
  name: string;
  /** The `<meta name="description">`. Under 160 characters. */
  description: string;
}

export const FEATURE_PAGES: FeatureLink[] = [
  {
    slug: "getschool-ai",
    name: "GetSchool AI",
    description: "GetSchool AI drafts lesson notes, schemes of work and question papers for your subject and class in about a minute. The teacher edits, the office approves.",
  },
  {
    slug: "report-cards",
    name: "Report cards",
    description: "Teachers enter marks once. GetSchool computes the broadsheet, subject positions and term average, and sends the report card to parents.",
  },
  {
    slug: "lesson-notes",
    name: "Lesson notes",
    description: "GetSchool AI drafts a lesson note from a topic in about a minute, inside your scheme of work, in the format a head teacher signs. The teacher edits and submits it.",
  },
  {
    slug: "attendance",
    name: "Attendance register",
    description: "One tap per child at the start of the day. The term total reaches the report card by itself, counted from the registers actually taken rather than from an estimate.",
  },
  {
    slug: "question-papers",
    name: "Question papers",
    description: "Objective and theory questions drafted for a topic or across the whole scheme of work, with a marking scheme, exported as two PDFs ready to photocopy.",
  },
  {
    slug: "parent-portal",
    name: "Parent portal",
    description: "Results, attendance and notices for every child in a family, in one account made by the school office. No scratch card to buy, nothing to lose before results day.",
  },
  {
    slug: "cbt-exams",
    name: "CBT Exam Hall",
    description: "Pupils sit objective tests on any phone or computer with their admission number and a PIN. Marked the moment they submit, printed in register order.",
  },
  {
    slug: "id-cards",
    name: "ID cards",
    description: "Printable student ID cards with the school logo, the pupil's photo and details, and the principal's signature. Download as a PDF for any printer.",
  },
  {
    slug: "school-fees",
    name: "Fees & Bursary",
    description: "Set the fees for each class, record every payment with a numbered receipt, and let parents see what is paid and what is left from their own phone.",
  },
];

/**
 * The same list with the Premium ones moved to the end, keeping everything
 * else in order. The public site opens on the features every school gets;
 * the paid extras come after them rather than in the first slides a visitor
 * sees. Which ones are Premium is set by the owner in Pricing.
 */
export function premiumLast<T extends Pick<FeatureLink, 'slug'>>(pages: T[], isPremium: (slug: string) => boolean): T[] {
  return [...pages.filter((page) => !isPremium(page.slug)), ...pages.filter((page) => isPremium(page.slug))];
}

export function featureBySlug(slug: string | undefined): FeatureLink | undefined {
  return FEATURE_PAGES.find((page) => page.slug === slug);
}

/** The path of a feature page. One place, so a rename cannot half happen. */
export function featurePath(page: Pick<FeatureLink, 'slug'>): string {
  return `/features/${page.slug}`;
}
