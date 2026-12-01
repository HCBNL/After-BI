/**
 * `/about` — who is behind this, and why.
 *
 * WHY A SAAS SELLING TO SCHOOLS NEEDS ONE
 *
 * A proprietor is being asked to put every child's marks and every parent's
 * phone number into somebody's software. The first thing a careful one does is
 * look for who that somebody is. A named founder, a registered company and a
 * number they can check at the CAC are what turn a website into a company.
 *
 * THE FOUNDER'S NAME IS WRITTEN FOR SEARCH ENGINES TOO
 *
 * "Collins C. Nwobodo" is spelled one way everywhere it appears: the page's
 * title and description, a heading, the photograph's alt text, and a Person
 * record in the JSON-LD (`founderJsonLd`), whose `sameAs` list is the owner's
 * own, set in Owner → Website. `/about#founder` is a stable address that a
 * citation can point at.
 *
 * WHAT IS NOT HERE, ON PURPOSE
 *
 * A band of big numbers, because none of those figures are real yet. And no
 * picture but the owner's own photograph: until one is uploaded, the founder
 * section is words.
 */

import { Globe } from 'lucide-react';
import { Seo, SITE_URL } from '@/components/Seo';
import { SocialIcon, type SocialName } from '@/components/marketing/SocialIcon';
import { BRAND, breadcrumbJsonLd, FOUNDER, founderJsonLd } from '@/lib/seo';
import { founderLinkList } from '@/lib/site';
import { SUPPORT_EMAIL } from '@/lib/constants';
import { imageUrl } from '@/lib/cloudinary';
import { cn } from '@/lib/cn';
import { PhotoSlot, PublicShell, Stop, useAsk } from '@/components/marketing/kit';
import { container } from '@/components/marketing/tokens';
import { PageCover } from '@/components/marketing/PageCover';
import { useT } from '@/lib/i18n';

const h2 =
  'font-display text-[2rem] font-extrabold leading-[1.04] tracking-[-0.025em] text-[#161618] sm:text-[2.75rem]';

const PRINCIPLES = [
  {
    title: 'Mission',
    body: 'To empower schools with technology that makes education simple, efficient and accessible.',
  },
  {
    title: 'Vision',
    body: 'A future where every school in Africa runs smarter and every child has a brighter tomorrow.',
  },
  {
    title: 'Values',
    body: 'Simplicity, impact, accessibility, innovation and a deep commitment to education.',
  },
];

/** "linkedin.com" — still needed, now as the accessible name rather than the label. */
function hostOf(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, '');
  } catch {
    return href;
  }
}

/**
 * Which mark to draw for one of the founder's links.
 *
 * WHY THESE ARE ICONS NOW
 *
 * They were the bare hostnames — "instagram.com", "linkedin.com", "x.com" —
 * set as a row of underlined text under the founder's name. Three faults:
 * it reads as a list of domains rather than a person's profiles, "x.com" tells
 * a visitor nothing at a glance, and the row grows uglier with every link
 * added. A recognised mark is read instantly, in any language, and eight of
 * them still fit on one line of a phone.
 *
 * The hostname does not disappear — it becomes the `aria-label` and the
 * tooltip, so a screen reader still says where the link goes, and the
 * JSON-LD `sameAs` list is untouched.
 *
 * An unrecognised host gets a globe rather than being dropped. The owner types
 * these in free-form in Owner → Website, so this has to cope with a personal
 * site, a Substack, a university page — anything.
 */
function markFor(href: string): SocialName | undefined {
  const host = hostOf(href).toLowerCase();
  if (host.includes('instagram')) return 'instagram';
  if (host.includes('linkedin')) return 'linkedin';
  if (host.includes('facebook') || host.includes('fb.com')) return 'facebook';
  if (host.includes('tiktok')) return 'tiktok';
  if (host.includes('youtube') || host.includes('youtu.be')) return 'youtube';
  if (host === 'x.com' || host.includes('twitter')) return 'x';
  if (host.includes('wa.me') || host.includes('whatsapp')) return 'whatsapp';
  return undefined;
}

export default function AboutPage() {
  return (
    <PublicShell>
      <AboutBody />
    </PublicShell>
  );
}

function AboutBody() {
  const t = useT();
  const { home } = useAsk();
  /* The site carries no uploaded pictures: the founder section is words only. */
  const photo = '';
  const links = founderLinkList(home?.founderLinks);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'AboutPage',
        '@id': `${SITE_URL}/about#page`,
        url: `${SITE_URL}/about`,
        name: `About ${BRAND}`,
        isPartOf: { '@id': `${SITE_URL}/#website` },
        about: { '@id': `${SITE_URL}/#organization` },
        mainEntity: { '@id': FOUNDER.id },
      },
      founderJsonLd({ image: photo ? imageUrl(photo, { width: 600 }) : undefined, sameAs: links }),
      breadcrumbJsonLd('/about', 'About'),
    ],
  };

  return (
    <>
      <Seo
        title={t('About us: founded by Collins C. Nwobodo')}
        description={t('GetSchool was founded by Collins C. Nwobodo and is built for African schools. GETSCHOOL TECHNOLOGY LTD, RC 9844441.')}
        path="/about"
        icon="/icon.svg"
        siteName={BRAND}
        image={photo ? imageUrl(photo, { width: 600 }) : `${SITE_URL}/og.png`}
        jsonLd={jsonLd}
      />

      {/*
        ------------------------------------------------------- the hero

        The headline and the mark. Nothing else.

        TWO THINGS CAME OUT OF HERE
        A summary paragraph, which said in thirty words what the headline
        above it said in four, and a handwritten line reading "Built with
        schools, not at them" — a slogan arguing with an accusation nobody
        had made. A visitor arriving at an About page has one question, and
        it is who you are. The answer is the name, and the name is the mark.
      */}
      <PageCover art="teaching-classroom" shape="bloom" title={t('Better schools, brighter futures')} trail={[{ label: t('About') }]} />

      {/* ------------------------------------------------------ the story */}
      <section className="border-t border-black/[0.08] py-16 sm:py-20">
        <div className={cn(container, 'grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16')}>
          <h2 className={h2}>
            {t('Why GetSchool exists')}
            <Stop />
          </h2>
          <div>
            <div className="max-w-[40rem] space-y-4 text-[16.5px] leading-[1.75] text-[#161618]/72">
              <p>
                {t('Schools manage important information across books, spreadsheets, messages and people. Teachers spend hours repeating work, while parents often wait for information that could reach them instantly.')}
              </p>
              <p>
                {t('GetSchool brings that work into one connected system — making everyday school operations simpler, faster and more organised.')}
              </p>
            </div>
            <p className="mt-7 max-w-[40rem] border-l-[3px] border-brand-600 pl-5 font-display text-[1.15rem] font-semibold leading-[1.5] tracking-[-0.015em] text-[#161618] sm:text-[1.3rem]">
              {t('One principle guides us: information captured once should never have to be entered twice.')}
            </p>
          </div>
        </div>
      </section>

      {/* ------------------------------------------ mission, vision, values */}
      <section className="border-y border-black/[0.08] bg-[#f3f4f6]">
        <div className={cn(container, 'grid sm:grid-cols-3')}>
          {PRINCIPLES.map((item, index) => (
            <div
              key={item.title}
              className={cn(
                'py-10 sm:px-8 sm:py-14',
                index === 0 && 'sm:pl-0',
                index === PRINCIPLES.length - 1 && 'sm:pr-0',
                index > 0 && 'border-t border-black/[0.08] sm:border-l sm:border-t-0',
              )}
            >
              <h3 className="font-display text-[1.6rem] font-extrabold tracking-[-0.025em] text-[#161618]">
                {item.title}
                <Stop />
              </h3>
              <p className="mt-3 max-w-[22rem] text-[15.5px] leading-[1.7] text-[#161618]/70">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/*
        ---------------------------------------------------- the founder

        A SMALL PHOTOGRAPH THE WORDS RUN AROUND, LIKE THE BACK OF A BOOK.

        `float` is the right tool here and one of the few places it still is:
        the prose genuinely closes around the picture rather than sitting in a
        column beside it. That matters more now than it did — the biography is
        five paragraphs, and a portrait holding its own column would leave a
        tall empty rectangle beside the last three of them, which is exactly
        what it did.

        THE TEXT RUNS THE FULL MEASURE, NOT HALF OF IT.

        It was capped at 46rem inside a full-width container, so on a laptop
        the right-hand third of the section was empty while the sentences
        wrapped early on the left. The cap is now 72rem — wide enough to use
        the page, still short enough that a line stays readable, which is the
        only thing a measure is for.

        THE NAME STAYS UNDER THE PICTURE.

        `clear-both` would push it below the longest of the five paragraphs,
        which on a laptop is most of a screen away from the face it belongs
        to. So the photograph, the name and the role are one block that floats
        together, and the biography wraps around all three.
      */}
      <section id="founder" className="scroll-mt-24 py-16 sm:py-24">
        <div className={container}>
          <h2 className={h2}>
            {t('Built by someone who understands schools')}
            <Stop />
          </h2>

          <div className="mt-7 max-w-[72rem]">
            {/* Picture, name and role together, so the caption cannot drift. */}
            <div className="float-left mb-4 mr-6 w-28 shrink-0 sm:w-32">
              {photo && (
                <PhotoSlot
                  src={photo}
                  alt={t('Collins C. Nwobodo, founder of GetSchool')}
                  width={320}
                  className="h-28 w-28 overflow-hidden rounded-full bg-[#f3f4f6] ring-1 ring-black/[0.07] sm:h-32 sm:w-32"
                  imageClassName="object-cover object-top"
                />
              )}
              <h3 className="mt-3 font-display text-[1rem] font-bold leading-tight tracking-[-0.02em] text-[#161618]">
                {t('Collins C. Nwobodo')}
              </h3>
              <p className="mt-0.5 text-[12.5px] leading-snug text-[#161618]/55">{t('Founder & CEO')}</p>

              {links.length > 0 && (
                <ul className="mt-3 flex flex-wrap items-center gap-2">
                  {links.map((href) => {
                    const mark = markFor(href);
                    const host = hostOf(href);
                    return (
                      <li key={href}>
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener me"
                          aria-label={`Collins C. Nwobodo on ${host}`}
                          title={host}
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] text-[#161618]/70 transition-colors hover:border-black/[0.08] hover:bg-black/[0.04] hover:text-[#161618]"
                        >
                          {mark ? <SocialIcon name={mark} size={15} /> : <Globe size={15} aria-hidden />}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="space-y-4 text-[16.5px] leading-[1.75] text-[#161618]/72">
              <p>
                <strong className="font-semibold text-[#161618]">{t('Collins C. Nwobodo')}</strong>{' '}
                {t('is an entrepreneur, technology builder, and operations-minded founder with a career shaped by a simple conviction: great technology should solve real problems, not simply look impressive.')}
              </p>
              <p>
                {t('Before building GetSchool, Collins worked across operations, business intelligence, and technology, developing a practical understanding of how organisations function, where processes break down, and how better systems can turn complexity into clarity.')}
              </p>
              <p>
                {t('That experience became the foundation for GetSchool — a platform built to help schools spend less time managing paperwork and repetitive processes, and more time focused on teaching, learning, and the people who make education meaningful.')}
              </p>
              <p>
                {t('His approach to building is deliberately practical. He believes the best products begin with listening, understanding the people who use them, and designing around the realities of their everyday work.')}
              </p>
              <p>
                {t('Today, Collins continues to build at the intersection of technology, education, operations, and artificial intelligence, with a broader ambition to create products that make important work simpler, smarter, and more human.')}
              </p>
            </div>

            {/* Closes the float so "The company" below starts on clean ground. */}
            <div className="clear-both" />
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- the company */}
      <section className="pb-16 sm:pb-24">
        <div className={container}>
          <h2 className="font-display text-[1.6rem] font-extrabold tracking-[-0.025em] text-[#161618]">
            {t('The company')}
            <Stop />
          </h2>
          <dl className="mt-6 grid gap-px overflow-hidden rounded-xl bg-black/[0.04] ring-1 ring-inset ring-black/[0.07] sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: t('Registered as'), value: 'GETSCHOOL TECHNOLOGY LTD' },
              { label: t('RC number'), value: '9844441' },
              { label: t('Serving'), value: t('Schools across Africa') },
            ].map((row) => (
              <div key={row.label} className="bg-[#f3f4f6] px-5 py-5">
                <dt className="text-[13px] text-[#161618]/50">{row.label}</dt>
                <dd className="mt-1 text-[15px] font-bold text-[#161618]">{row.value}</dd>
              </div>
            ))}
            <div className="bg-[#f3f4f6] px-5 py-5">
              <dt className="text-[13px] text-[#161618]/50">{t('Email')}</dt>
              <dd className="mt-1 text-[15px] font-bold text-[#161618]">
                <a href={`mailto:${SUPPORT_EMAIL}`} className="underline decoration-brand-500 decoration-2 underline-offset-4">
                  {SUPPORT_EMAIL}
                </a>
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </>
  );
}
