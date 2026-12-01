/**
 * `/features` and `/features/:slug` — the list, and one page per feature.
 *
 * WHY THESE EXIST AT ALL
 *
 * The stacked links under a search result are sitelinks, and Google builds
 * them only when it can see a small number of clearly named destinations that
 * each return a page of their own. `src/lib/features.ts` holds the eight, and is
 * the same list the sitemap, the footer and the JSON-LD graph are built from,
 * so the markup cannot drift from the site. `npm run check:seo` holds all four
 * files to that.
 *
 * ICONS LIVE HERE AND NOWHERE ELSE
 *
 * The rebrand keeps icons off the public pages with one exception: the
 * Features list, where a row of capabilities genuinely scans faster with a
 * glyph beside each. The feature pages themselves stay as plain as the rest.
 *
 * PREMIUM WEARS GOLD
 *
 * A feature the owner has put in the Premium tier (Owner → Pricing) gets a
 * gold icon tile and a Premium pill, here, on its own page and on the front
 * page's shelf. The rest keep the brand red.
 *
 * PICTURES ARE THE OWNER'S
 *
 * A feature's picture is drawn only once it has been uploaded in Owner →
 * Website. Until then the feature is laid out as words, and takes the space
 * words need rather than the space a picture would.
 */

import { Link, Navigate, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  CalendarRange,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  Gauge,
  GraduationCap,
  ListChecks,
  Lock,
  IdCard,
  MonitorCheck,
  NotebookPen,
  Palette,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
  WifiOff,
  type LucideIcon,
  ArrowRight,
} from 'lucide-react';
import { Seo, SITE_URL } from '@/components/Seo';
import { BRAND } from '@/lib/seo';
import { cn } from '@/lib/cn';
import { imageUrl } from '@/lib/cloudinary';
import { FEATURE_PAGES, featurePath, premiumLast } from '@/lib/features';
import { featurePage, type FeaturePage as Feature } from '@/lib/featureContent';
import { PublicShell, QuestionList } from '@/components/marketing/kit';
import { container } from '@/components/marketing/tokens';
import { isPremium, PremiumBadge, useAccess } from '@/components/marketing/premium';
import { IconArt } from '@/components/ui/IconArt';
import { Art } from '@/components/marketing/art';
import { EduArt, Eyebrow } from '@/components/marketing/contoric';
import { useT } from '@/lib/i18n';

const FEATURE_ICON: Record<string, LucideIcon> = {
  'getschool-ai': Sparkles,
  'report-cards': FileText,
  'lesson-notes': NotebookPen,
  attendance: ClipboardList,
  'question-papers': ListChecks,
  'parent-portal': Users,
  'cbt-exams': MonitorCheck,
  'id-cards': IdCard,
  'school-fees': Wallet,
};

/** Everything around the six, each a sentence the product can back up. */
const CAPABILITIES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: FileSpreadsheet, title: 'Broadsheets', body: 'The class broadsheet, positions and averages, computed for you.' },
  { icon: Lock, title: 'Record locks', body: 'A final result is frozen for good once the office signs it off.' },
  { icon: BadgeCheck, title: 'Approvals', body: 'Anything a teacher submits, an administrator approves.' },
  { icon: CalendarRange, title: 'Schemes of work', body: 'A whole term’s plan, shared across a subject.' },
  { icon: Gauge, title: 'Credits you control', body: 'The office buys and caps AI credits, so the bill never surprises anybody.' },
  { icon: GraduationCap, title: 'Toddler to SS 3', body: 'Seventeen class levels, from nursery to senior secondary.' },
  { icon: Palette, title: 'Your own crest', body: 'Your crest, colours and grading scale on every report card.' },
  { icon: WifiOff, title: 'Works offline', body: 'Screens open from the phone when the signal drops.' },
  { icon: Smartphone, title: 'Installs like an app', body: 'On Android, iPhone and laptop, straight from the browser.' },
];




/* ------------------------------------------------------------ the index */

export function FeatureIndex() {
  return (
    <PublicShell tone="light">
      <IndexBody />
    </PublicShell>
  );
}

function IndexBody() {
  const t = useT();
  const access = useAccess();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${SITE_URL}/features#page`,
        name: `What ${BRAND} does`,
        url: `${SITE_URL}/features`,
        isPartOf: { '@id': `${SITE_URL}/#website` },
      },
      {
        '@type': 'ItemList',
        '@id': `${SITE_URL}/features#list`,
        name: `What ${BRAND} does`,
        numberOfItems: FEATURE_PAGES.length,
        itemListElement: FEATURE_PAGES.map((page, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: page.name,
          description: page.description,
          url: `${SITE_URL}${featurePath(page)}`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: BRAND, item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Features', item: `${SITE_URL}/features` },
        ],
      },
    ],
  };

  return (
    <>
      <Seo
        title={t('What GetSchool does')}
        description={t('What GetSchool does for a school: GetSchool AI, CBT exams, school fees and receipts, report cards, lesson notes, the attendance register, question papers and one parent login.')}
        path="/features"
        icon="/icon.svg"
        siteName={BRAND}
        /*
         * Without this the page has no og:image, and `Seo` then falls back to
         * a `summary` Twitter card rather than `summary_large_image` — a
         * shared link becomes a line of text instead of a picture. The school
         * logo it would otherwise fall back to does not exist out here: there
         * is no school on the marketing site.
         */
        image={`${SITE_URL}/og.png`}
        jsonLd={jsonLd}
      />

      <section className="relative overflow-hidden bg-white pb-14 pt-14 text-center sm:pt-20">
        <EduArt name="school-library" eager className="absolute left-[3%] top-16 hidden h-44 w-44 xl:block" />
        <EduArt name="mathematics" eager className="absolute right-[3%] top-24 hidden h-40 w-40 xl:block" />
        <Art name="spark" className="absolute left-[18%] top-10 hidden h-12 w-12 xl:block" />
        <div className={cn(container, 'relative')}>
          <p className="inline-flex items-center gap-2 rounded-full bg-[#f3f4f6] px-3.5 py-1.5 text-[13px] font-semibold text-[#161618]/75">
            <span className="h-2 w-2 rounded-full bg-brand-600" aria-hidden />
            {t('Features')}
          </p>
          <h1 className="site-heavy mx-auto mt-6 max-w-4xl text-[3rem] text-[#161618] sm:text-[4.6rem]">
            {t('Everything your school runs on')}
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-[#161618]/65">
            {t('One platform for academics, administration, communication and growth.')}
          </p>
        </div>
      </section>

      <section className="site-mist py-14 sm:py-20">
        <ol className={cn(container, 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3')}>
          {premiumLast(FEATURE_PAGES, (slug) => isPremium(slug, access)).map((page) => {
            const Icon = FEATURE_ICON[page.slug] ?? FileText;
            const premium = isPremium(page.slug, access);
            return (
              <li key={page.slug}>
                <Link
                  to={featurePath(page)}
                  className="group flex h-full flex-col rounded-[2rem] bg-white p-7 ring-1 ring-inset ring-black/[0.05] transition-shadow hover:shadow-[0_24px_50px_-30px_rgba(0,0,0,0.4)]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <IconArt icon={Icon} id={page.slug} size={58} />
                    {premium && <PremiumBadge />}
                  </div>
                  <h2 className="mt-8 font-display text-[1.55rem] font-extrabold leading-[1.1] tracking-[-0.025em] text-[#161618]">
                    {page.name}
                  </h2>
                  <p className="mt-3 text-[15px] leading-[1.65] text-[#161618]/65">{page.description}</p>
                  {/* The page's own short name as the link text: it is what a sitelink would read. */}
                  <span className="mt-auto inline-flex items-center gap-2 pt-6 text-[14px] font-bold text-[#161618]">
                    {page.name} <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="bg-white py-14 sm:py-20">
        <div className={container}>
          <h2 className="site-heavy text-[2.4rem] text-[#161618] sm:text-[3.4rem]">{t('And everything around them')}</h2>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4 rounded-[1.5rem] border border-dashed border-black/15 p-5">
                <IconArt icon={Icon} id={title} size={46} />
                <div>
                  <h3 className="font-display text-[1.06rem] font-extrabold tracking-[-0.02em] text-[#161618]">{t(title)}</h3>
                  <p className="mt-1 text-[14.5px] leading-relaxed text-[#161618]/65">{t(body)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

/* ------------------------------------------------------------- one page */

export default function FeatureDetail() {
  const { slug } = useParams();
  const page = featurePage(slug);

  /* A slug nobody recognises goes to the list rather than a dead end. */
  if (!page) return <Navigate to="/features" replace />;

  return (
    <PublicShell tone="light">
      <DetailBody page={page} />
    </PublicShell>
  );
}

/* Three education artworks per feature, matched to what it does. */
const FEATURE_ART: Record<string, [string, string, string]> = {
  'getschool-ai': ['robotics', 'online-learning', 'computer-science'],
  'report-cards': ['student-progress', 'examinations', 'graduation'],
  'lesson-notes': ['literature-reading', 'teaching-classroom', 'history-books'],
  attendance: ['school-campus', 'teaching-classroom', 'student-progress'],
  'question-papers': ['examinations', 'mathematics', 'research-reports'],
  'parent-portal': ['online-learning', 'languages', 'school-campus'],
  'cbt-exams': ['computer-science', 'examinations', 'programming'],
  'id-cards': ['school-library', 'graduation', 'scholarships-awards'],
  'school-fees': ['coin-stacks', 'secure-payment', 'billing-calendar'],
};

function DetailBody({ page }: { page: Feature }) {
  const t = useT();
  const pictures: Record<string, string> = {};
  const picture = pictures[page.slug]?.trim() ?? '';
  const access = useAccess();
  const premium = isPremium(page.slug, access);
  /* The picture a link preview shows, once the owner has uploaded one. */
  /* The page's own picture when it has one, the site card when it does not.
     Never undefined: an empty og:image downgrades the Twitter card to a line
     of text, which is the difference between a shared link that is looked at
     and one that is scrolled past. */
  const shareImage = picture ? imageUrl(picture, { width: 600 }) : `${SITE_URL}/og.png`;
  const url = `${SITE_URL}${featurePath(page)}`;
  const others = FEATURE_PAGES.filter((other) => other.slug !== page.slug);
  const endsInPunctuation = /[.?!]$/.test(page.heading);
  const arts = FEATURE_ART[page.slug] ?? ['school-campus', 'teaching-classroom', 'student-progress'];
  const Icon = FEATURE_ICON[page.slug] ?? FileText;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${url}#page`,
        name: page.title,
        description: page.description,
        url,
        isPartOf: { '@id': `${SITE_URL}/#website` },
        about: { '@id': `${SITE_URL}/#software` },
        ...(shareImage ? { primaryImageOfPage: shareImage } : {}),
      },
      /* The questions on the page, marked up as questions. The answers are in
         the page even while closed, which is what makes this allowed. */
      {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        mainEntity: page.faq.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${url}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: BRAND, item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Features', item: `${SITE_URL}/features` },
          { '@type': 'ListItem', position: 3, name: page.name, item: url },
        ],
      },
    ],
  };

  return (
    <>
      <Seo
        title={page.title}
        description={page.description}
        path={featurePath(page)}
        icon="/icon.svg"
        siteName={BRAND}
        image={shareImage}
        jsonLd={jsonLd}
      />

      {/* 1. The head: pill, the question, one line. */}
      <section className="bg-white pb-12 pt-12 text-center sm:pt-16">
        <div className={container}>
          <div className="flex items-center justify-center gap-2">
            <Eyebrow>{page.name}</Eyebrow>
            {premium && <PremiumBadge />}
          </div>
          <h1 className="site-heavy mx-auto mt-6 max-w-4xl text-[2.6rem] text-[#161618] sm:text-[4rem]">
            {page.heading}
            {!endsInPunctuation && '.'}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-[17px] leading-relaxed text-[#161618]/65">{page.description}</p>
        </div>
      </section>

      {/* 2. The mosaic: two rows of tiles sharing the width. */}
      <section className="bg-white pb-16 sm:pb-24">
        <div className={cn(container, 'grid auto-rows-[minmax(11rem,auto)] grid-cols-2 gap-3 sm:auto-rows-[minmax(13rem,auto)] lg:grid-cols-6')}>
          <div className="relative overflow-hidden rounded-[1.75rem] bg-[#fff4d6] lg:col-span-2">
            <EduArt name={arts[0]} eager className="absolute inset-[10%] h-[80%] w-[80%]" />
          </div>
          <div className="col-span-2 flex flex-col justify-end rounded-[1.75rem] rounded-tl-[4.5rem] bg-[#0866F5] p-6 text-white sm:p-7">
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-white/70">{page.sections[0]?.heading}</p>
            <p className="mt-2 line-clamp-4 text-[15px] leading-relaxed text-white/90">{page.sections[0]?.body}</p>
          </div>
          <div className="relative overflow-hidden rounded-[1.75rem] bg-[#eef1f5]">
            <EduArt name={arts[1]} className="absolute inset-[12%] h-[76%] w-[76%]" />
          </div>
          <div className="relative overflow-hidden rounded-[1.75rem] bg-[#ffe3ee]">
            <Art name="bloom" className="absolute inset-[18%] h-[64%] w-[64%]" />
          </div>
          <div className="relative overflow-hidden rounded-[1.75rem] bg-[#ffe39a]">
            <Art name="spark" className="absolute inset-[20%] h-[60%] w-[60%]" shift={1} />
          </div>
          <div className="relative overflow-hidden rounded-[1.75rem] bg-[#eaf3ff] lg:col-span-2" style={{ backgroundImage: 'repeating-linear-gradient(0deg, rgba(8,102,245,0.07) 0 2px, transparent 2px 7px)' }}>
            <EduArt name={arts[2]} className="absolute inset-[10%] h-[80%] w-[80%]" />
          </div>
          <div className="col-span-2 flex flex-col justify-between gap-5 rounded-[1.75rem] bg-[#0866F5] p-6 text-white sm:p-7 lg:col-span-3">
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-white/70">{t('What it covers')}</p>
            <ul className="flex flex-wrap gap-2">
              {[...page.sections.map((section) => section.heading), t('English and French'), t('Works offline')].map((word) => (
                <li key={word} className="rounded-full bg-white/15 px-3.5 py-1.5 text-[13.5px] font-semibold ring-1 ring-inset ring-white/20">
                  {word}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 3. How it works: each part of the feature on its own card. */}
      <section className="site-mist py-16 sm:py-24">
        <div className={container}>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h2 className="site-heavy max-w-2xl text-[2.4rem] text-[#161618] sm:text-[3.2rem]">{t('How it works')}</h2>
            <EduArt name={arts[1]} className="hidden h-28 w-28 sm:block" />
          </div>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {page.sections.map((section, index) => (
              <li key={section.heading} className={cn('rounded-[1.75rem] bg-white p-7 ring-1 ring-inset ring-black/[0.05]', index === 1 && 'rounded-tr-[4rem]')}>
                <IconArt icon={Icon} id={`${page.slug}-${index}`} size={52} />
                <h3 className="mt-6 font-display text-[1.3rem] font-bold leading-[1.2] text-[#161618]">{section.heading}</h3>
                <p className="mt-3 text-[15px] leading-[1.7] text-[#161618]/68">{section.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 4. Questions, with the artwork under the heading. */}
      <section className="bg-white py-16 sm:py-24">
        <div className={cn(container, 'grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16')}>
          <div>
            <h2 className="site-heavy text-[2.4rem] text-[#161618] sm:text-[3.2rem]">{t('Common questions')}</h2>
            <div aria-hidden className="relative mt-8 hidden h-60 max-w-xs overflow-hidden rounded-[2rem] bg-[#eef1f5] lg:block">
              <EduArt name={arts[2]} className="absolute inset-[12%] h-[76%] w-[76%]" />
            </div>
          </div>
          <QuestionList items={page.faq} size="lg" />
        </div>
      </section>

      {/* 5. The other features. */}
      <section className="site-mist py-16 sm:py-24">
        <div className={container}>
          <h2 className="site-heavy text-[2.4rem] text-[#161618] sm:text-[3.2rem]">{t('More features')}</h2>
          <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {others.map((other) => {
              const OtherIcon = FEATURE_ICON[other.slug] ?? FileText;
              return (
                <li key={other.slug}>
                  <Link to={featurePath(other)} className="group flex h-full flex-col rounded-[1.5rem] bg-white p-5 ring-1 ring-inset ring-black/[0.05] transition-shadow hover:shadow-[0_24px_50px_-30px_rgba(0,0,0,0.4)]">
                    <span className="flex items-center justify-between gap-2">
                      <IconArt icon={OtherIcon} id={other.slug} size={46} />
                      {isPremium(other.slug, access) && <PremiumBadge small />}
                    </span>
                    <span className="mt-5 block font-display text-[1.08rem] font-bold text-[#161618]">{other.name}</span>
                    <span className="mt-1.5 line-clamp-3 block text-[13.5px] leading-relaxed text-[#161618]/62">{other.description}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </>
  );
}
