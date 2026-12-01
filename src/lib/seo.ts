/**
 * What a search engine is told about GetSchool.
 *
 * WHAT A RESULT WITH SITELINKS UNDER IT ACTUALLY NEEDS
 *
 * The stacked links under a result, the ones under Jumia's listing, are not a
 * markup feature that can be switched on. Google builds them when it can tell,
 * on its own, that a site has a small number of clearly named destinations
 * that people go to. Structured data does not create them; it removes the
 * ambiguity that stops them. So this file does the part that can be done, and
 * the rest is done by the page itself:
 *
 *   1. ONE canonical name in every place a machine reads. "GetSchool", never
 *      "Get School" and never "getschool.app" as though that were the name.
 *   2. A graph that says what the thing IS: an organisation, a website, and a
 *      piece of software with a category and an audience. A product page that
 *      only declares `WebSite` is competing on the word "school" against every
 *      school in the country.
 *   3. The site's own destinations, named, as `SiteNavigationElement`. This is
 *      the closest thing to telling a crawler which links matter.
 *   4. Questions and answers as `FAQPage`, which is the one piece here that
 *      can win space on the results page by itself.
 *   5. Breadcrumbs, so a result reads "GetSchool › Blog" rather than a URL.
 *
 * WHAT IS DELIBERATELY NOT CLAIMED
 *
 * No `aggregateRating`, no `review`, no invented `priceRange`. Rating markup
 * without real, visible reviews behind it is the single most common reason a
 * site gets a manual action, and the ratings would have to be made up. No
 * `SearchAction` either: it promises a search URL this site does not have, and
 * a promise a crawler cannot follow is worse than silence.
 */

import { SITE_URL } from '@/components/Seo';
import { SUPPORT_EMAIL } from './constants';
import { FAQ, SOCIAL_DEFAULTS } from './marketing';
import { FEATURE_PAGES, featurePath } from './features';

/** The name, spelled one way, everywhere. */
export const BRAND = 'GetSchool';

/**
 * The title the brand answers to in a search result.
 *
 * Somebody typing "getschool" is looking for the app itself, and the result
 * they should land on is this one rather than a directory listing or an app
 * shop. The word "Official" is the part that says so, and the brand name is
 * inside the phrase, which is what a title for a brand query needs.
 *
 * Used as the front page's title and as an alternate name on the software and
 * the organisation, so the phrase and the entity are the same thing to a
 * crawler rather than two.
 */
export const OFFICIAL_TITLE = 'Official GetSchool App';

/**
 * The one line under it, and the same words the front page says out loud.
 *
 * It is the banner's headline pair in `src/lib/marketing.ts`, the meta
 * description here, and the manifest's description. One sentence of what the
 * thing is, one of what it covers, and nothing a school could hold us to that
 * is not true.
 *
 * 110 characters. Google truncates around 155 to 160 on a desktop result and
 * shorter on a phone, so this survives whole on both.
 */
export const BRAND_LINE =
  'The operating system for African schools. One platform for academics, administration, communication and growth.';

export const META_DESCRIPTION = BRAND_LINE;

/**
 * What the software is, for the graph rather than for a person.
 *
 * The visible description is the brand line above, which is a positioning
 * sentence and carries none of the nouns a proprietor actually types. This is
 * where those live: read by a crawler working out what the application does,
 * never printed on a page.
 */
export const SOFTWARE_DESCRIPTION =
  'Results, report cards, lesson notes, lesson plans, registers and parents, in one place. The operating system for African schools.';

/**
 * The destinations worth naming, and every one of them a real page.
 *
 * THIS LIST USED TO BE MOSTLY ANCHORS AND THAT WAS THE WHOLE PROBLEM.
 *
 * Three of the six pointed at `/#features`, `/#stories` and `/#faq` — which is
 * the front page, three times. Declaring an anchor as a `SiteNavigationElement`
 * does not make it a destination; a crawler asked to fetch it fetches the same
 * document, finds the same title and the same description, and concludes the
 * site has one page about the software. That is a result with one blue link
 * and nothing stacked under it, however good the markup around it is.
 *
 * The five feature pages are real URLs now, and they are named here with the
 * SAME short names the footer and the front page link to them by, because the
 * label under a sitelink is drawn from a site's own anchor text rather than
 * from its titles. One list, in `src/lib/features.ts`, feeding the pages, the
 * navigation, the sitemap and this graph.
 */
const DESTINATIONS: { name: string; path: string; description: string }[] = [
  ...FEATURE_PAGES.map((page) => ({
    name: page.name,
    path: featurePath(page),
    description: page.description,
  })),
  /*
   * The four destinations a proprietor is actually looking for, named the way
   * they would say them.
   *
   * A sitelink's label is taken from a site's own anchor text, not from the
   * page's title — so these names have to match what the header, the footer and
   * the front page call the same pages. They do.
   *
   * Worth being plain about the limit: nothing here makes Google show
   * sitelinks. They are chosen algorithmically from pages it has crawled,
   * judged distinct, and seen linked with consistent wording. All this can do
   * is make each of those true. Every one of these is a real page at its own
   * address with its own title — which is the part that was missing.
   */
  {
    name: 'Book a demo',
    path: '/demo',
    description: 'See GetSchool on your own school. Half an hour, no charge, no card.',
  },
  {
    name: 'Create your school',
    path: '/create',
    description: 'Set your school up on GetSchool in a few minutes.',
  },
  {
    name: 'About',
    path: '/about',
    description:
      'GetSchool was founded by Collins C. Nwobodo and is built for African schools. GETSCHOOL TECHNOLOGY LTD, RC 9844441.',
  },
  {
    name: 'Pricing',
    path: '/pricing',
    description: 'What GetSchool costs: per pupil, per term, in your own currency.',
  },
  {
    name: 'Features',
    path: '/features',
    description:
      'The five things GetSchool does: report cards, lesson notes drafted by GetSchool AI, the attendance register, question papers, and one login per household.',
  },
  {
    name: 'Blog',
    path: '/blog',
    description: 'Notes on running a school, and on the software we are building for it.',
  },
  {
    name: 'Log in',
    path: '/login',
    description: 'Sign in to your school portal.',
  },
];

/**
 * The whole graph for the front door.
 *
 * One `@graph` rather than four separate scripts, so the nodes can reference
 * each other by id: the software is published by the organisation, the website
 * belongs to it, and a crawler reads one connected description instead of four
 * strangers making overlapping claims.
 */
/**
 * The founder, as search engines should know him.
 *
 * One name, spelled one way everywhere it is printed: the About page's title,
 * its description, a heading, the photograph's alt text, and this record. The
 * `@id` is an address on the page itself, `/about#founder`, which is also the
 * link a citation can point at. The organisation names him as its founder by
 * that `@id`, so the company and the person are one connected entity.
 */
export const FOUNDER = {
  name: 'Collins C. Nwobodo',
  alternateName: ['Collins Nwobodo'],
  jobTitle: 'Founder and CEO',
  id: `${SITE_URL}/about#founder`,
} as const;

export function founderJsonLd(extra?: { image?: string; sameAs?: string[] }): Record<string, unknown> {
  return {
    '@type': 'Person',
    '@id': FOUNDER.id,
    name: FOUNDER.name,
    alternateName: [...FOUNDER.alternateName],
    jobTitle: FOUNDER.jobTitle,
    url: FOUNDER.id,
    worksFor: { '@id': `${SITE_URL}/#organization` },
    knowsAbout: ['School management software', 'Education technology', 'Operations', 'Business intelligence'],
    ...(extra?.image ? { image: extra.image } : {}),
    ...(extra?.sameAs && extra.sameAs.length > 0 ? { sameAs: extra.sameAs } : {}),
  };
}

/**
 * The trail Google prints in place of the raw URL.
 *
 * A result showing "getschool.app › Pricing" is read as a place in a site; one
 * showing "https://getschool.app/pricing" is read as a link. The markup is the
 * only way to get the first, and it costs four lines.
 *
 * The home crumb is added here rather than at each call site, because a
 * breadcrumb that does not start at the root is the one mistake Google
 * silently ignores the whole list for.
 */
export function breadcrumbJsonLd(path: string, name: string): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${SITE_URL}${path}#breadcrumb`,
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: BRAND, item: SITE_URL },
      { '@type': 'ListItem', position: 2, name, item: `${SITE_URL}${path}` },
    ],
  };
}

/**
 * The accounts that ARE this organisation, taken from the one list.
 *
 * This was two hardcoded URLs — LinkedIn and Facebook — while the footer drew
 * five from `SOCIAL_DEFAULTS`. So Instagram, X and TikTok were shown to every
 * visitor and declared to no crawler, which is the half of the job that makes
 * a search engine treat five profiles as one company rather than as five
 * pages that happen to share a name.
 *
 * Reading the same array the footer reads is what stops the two drifting
 * again: a channel added in one place is now added in both.
 */
const DEFAULT_SAME_AS: string[] = SOCIAL_DEFAULTS.map((item) => item.href.trim()).filter((href) =>
  /^https?:\/\//i.test(href),
);

/**
 * `sameAs` overrides the defaults when the owner console holds real
 * addresses — Owner → Website is the source of truth once it has been
 * filled in, exactly as it already is for the footer.
 */
export function homeJsonLd(sameAs?: string[]): Record<string, unknown> {
  const org = `${SITE_URL}/#organization`;
  const site = `${SITE_URL}/#website`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      founderJsonLd(),
      {
        '@type': 'Organization',
        founder: { '@id': FOUNDER.id },
        '@id': org,
        name: BRAND,
        /*
         * The other spellings the same company is searched by.
         *
         * A brand query is matched against these as well as the name, so the
         * two-word misspelling and the phrase the front page is titled with
         * both resolve to this organisation instead of to nothing.
         */
        alternateName: ['GetSchool AI', 'GetSchool App', OFFICIAL_TITLE, 'Get School'],
        /*
         * The registered company, named as the company.
         *
         * `name` is the brand a person searches for; `legalName` and the
         * registration number are what a knowledge panel and a cautious
         * proprietor both look for, and they are the difference between a
         * product page and an entity a search engine can be confident exists.
         * Both are also printed in the footer, because a claim only made to a
         * crawler is a claim no human can check.
         */
        legalName: 'GETSCHOOL TECHNOLOGY LTD',
        identifier: {
          '@type': 'PropertyValue',
          name: 'RC Number',
          value: '9844441',
        },

        /*
         * The profiles that are the same organisation as this one.
         *
         * `sameAs` is how a search engine joins a website to the social
         * accounts that belong to it. Without it each page is an unrelated
         * profile that happens to share a name; with it they reinforce one
         * entity, which is what a knowledge panel is built from.
         *
         * Kept in step with the footer on purpose — a profile claimed only to
         * a crawler and not shown to a visitor is the pattern search engines
         * discount, and rightly.
         */
        sameAs: sameAs ?? DEFAULT_SAME_AS,

        url: SITE_URL,
        logo: {
          '@type': 'ImageObject',
          url: `${SITE_URL}/icon-512.png`,
          width: 512,
          height: 512,
        },
        image: `${SITE_URL}/og.png`,
        email: SUPPORT_EMAIL,
        description: META_DESCRIPTION,
        /* Where the schools are, not where a server is. */
        areaServed: { '@type': 'Place', name: 'Africa' },
        contactPoint: [
          {
            '@type': 'ContactPoint',
            contactType: 'sales',
            email: SUPPORT_EMAIL,
            availableLanguage: ['English', 'French'],
          },
          {
            '@type': 'ContactPoint',
            contactType: 'customer support',
            email: SUPPORT_EMAIL,
            availableLanguage: ['English', 'French'],
          },
        ],
      },

      {
        '@type': 'WebSite',
        '@id': site,
        url: SITE_URL,
        name: BRAND,
        description: META_DESCRIPTION,
        publisher: { '@id': org },
        /*
         * Both editions, as a list.
         *
         * `inLanguage: 'en'` said the site is English, which stopped being
         * true the moment /fr existed. The `hreflang` links in `<Seo>` are
         * what Google actually acts on; this is the same fact stated in the
         * graph, where other readers of structured data look for it.
         */
        inLanguage: ['en', 'fr'],
      },

      {
        '@type': 'SoftwareApplication',
        '@id': `${SITE_URL}/#software`,
        name: BRAND,
        alternateName: [OFFICIAL_TITLE, 'GetSchool App'],
        applicationCategory: 'EducationalApplication',
        applicationSubCategory: 'School Management System',
        operatingSystem: 'Web, Android, iOS',
        /* The interface itself, not only the marketing pages, is in both. */
        inLanguage: ['en', 'fr'],
        availableOnDevice: 'Any device with a web browser',
        url: SITE_URL,
        /* The nouns, for the crawler. The brand line is what a person reads. */
        description: SOFTWARE_DESCRIPTION,
        /* Installed from the browser rather than from a shop, so the page it
           is installed from is the download page. No price is claimed here:
           the plans are on /pricing and are marked up there. */
        installUrl: SITE_URL,
        publisher: { '@id': org },
        /*
         * Named rather than counted. A feature list is the honest way to say
         * what the software does; a rating would have to be invented.
         */
        featureList: [
          'Student and staff records',
          'Score sheets, broadsheet and class positions',
          'Report cards, printed or emailed to parents',
          'Daily attendance register',
          'Lesson notes and schemes of work drafted by GetSchool AI',
          'Question bank and printable question papers',
          'One family login for parent, guardian and child',
          'Works offline and installs to a phone',
        ],
        audience: {
          '@type': 'EducationalAudience',
          educationalRole: ['School owner', 'Administrator', 'Teacher', 'Parent'],
        },
      },

      /*
       * The site's own destinations. This is the piece that is most often
       * left out, and it is the one that describes the shape of the site to
       * something deciding which links to show under the result.
       */
      ...DESTINATIONS.map((item, index) => ({
        '@type': 'SiteNavigationElement',
        '@id': `${SITE_URL}/#nav-${index}`,
        name: item.name,
        description: item.description,
        url: `${SITE_URL}${item.path === '/' ? '' : item.path}`,
        isPartOf: { '@id': site },
      })),

      /*
       * The five, in order, as one list.
       *
       * `SiteNavigationElement` says "this link exists". `ItemList` says "these
       * five belong together, this is the order they go in, and this is what
       * each one is". It is the closest a site can get to naming its own
       * sitelinks, and it is only honest because each entry below is a URL
       * that genuinely returns its own page.
       */
      {
        '@type': 'ItemList',
        '@id': `${SITE_URL}/#features-list`,
        name: `What ${BRAND} does`,
        numberOfItems: FEATURE_PAGES.length,
        itemListOrder: 'https://schema.org/ItemListOrderAscending',
        itemListElement: FEATURE_PAGES.map((page, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: page.name,
          description: page.description,
          url: `${SITE_URL}${featurePath(page)}`,
        })),
      },

      {
        '@type': 'FAQPage',
        '@id': `${SITE_URL}/#faq`,
        mainEntity: FAQ.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },

      {
        '@type': 'BreadcrumbList',
        '@id': `${SITE_URL}/#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: BRAND, item: SITE_URL },
        ],
      },
    ],
  };
}
