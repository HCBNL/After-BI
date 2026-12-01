/**
 * `/` — the front door, in the Contoric style.
 *
 * White and mist with charcoal bands, no photographs: every picture on the
 * page is drawn in code (petal artworks and small product cards). Red is
 * kept for the buttons that matter and the odd glow.
 *
 *   1. Hero: the brand line with a spinning flower in it, the two buttons,
 *      and a charcoal panel of product cards.
 *   2. Bento: four features, each with a second face that rises on hover.
 *   3. The term in four steps.
 *   4. Charcoal band: six things schools can count on.
 *   5. Every feature, linked by its short name (what sitelinks are built from).
 *   6. Latest updates, when there are any.
 *   7. Already on GetSchool, then the questions.
 */

import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Gauge,
  Headphones,
  IdCard,
  Lock,
  MessageCircle,
  MonitorCheck,
  NotebookPen,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { Seo, SITE_URL } from '@/components/Seo';
import { useAsync } from '@/hooks/useAsync';
import { useInstallState } from '@/components/InstallApp';
import { promptInstall } from '@/lib/pwa';
import { listPublishedPosts, postDate, homeVideos, type Post } from '@/lib/site';
import { imageUrl, videoStill } from '@/lib/cloudinary';
import { cn } from '@/lib/cn';
import { FAQ, FEATURE_BLURBS, TERM_STEPS } from '@/lib/marketing';
import { META_DESCRIPTION, OFFICIAL_TITLE, homeJsonLd } from '@/lib/seo';
import { FEATURE_PAGES, featureBySlug, featurePath } from '@/lib/features';
import { PublicShell, QuestionList, Row, useAsk } from '@/components/marketing/kit';
import { btn, container } from '@/components/marketing/tokens';
import { VideoCard } from '@/components/marketing/VideoCard';
import { IconArt } from '@/components/ui/IconArt';
import { PetalShape } from '@/components/home/HomeArt';
import { Art, type ArtName } from '@/components/marketing/art';
import { EduArt, Eyebrow } from '@/components/marketing/contoric';
import { useT } from '@/lib/i18n';
import { ModePicker, shouldAskMode } from '@/components/ModePicker';

export default function HomePage() {
  const t = useT();
  /* On load: School mode or Game mode (once per visit). */
  const [picker, setPicker] = useState(shouldAskMode);
  return (
    <>
      <Seo
        title={t(OFFICIAL_TITLE)}
        description={t(META_DESCRIPTION)}
        path="/"
        icon="/icon.svg"
        siteName=""
        image={`${SITE_URL}/og.png`}
        jsonLd={homeJsonLd()}
      />
      <PublicShell tone="light">
        <FrontDoor />
      </PublicShell>
      <ModePicker open={picker} onClose={() => setPicker(false)} />
    </>
  );
}

const INK = 'text-[#161618]';
const SOFT = 'text-[#161618]/65';

const FEATURE_ICONS: Record<string, LucideIcon> = {
  'getschool-ai': Sparkles,
  'report-cards': FileText,
  'lesson-notes': NotebookPen,
  attendance: CalendarCheck,
  'question-papers': ClipboardList,
  'parent-portal': Users,
  'cbt-exams': MonitorCheck,
  'id-cards': IdCard,
  'school-fees': Wallet,
};

function Petal({ shape, className }: { shape: 'fourfold' | 'daisy' | 'scallop' | 'bloom'; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 100 100" fill="currentColor" className={cn('pointer-events-none', className)}>
      <g className="site-spin">
        <PetalShape shape={shape} />
      </g>
    </svg>
  );
}

function FrontDoor() {
  const { home } = useAsk();
  const { data } = useAsync(listPublishedPosts, [], { handleError: true, cache: 'front-door-posts' });
  const updates = useMemo(() => (data ?? []).slice(0, 8), [data]);
  const videos = useMemo(() => homeVideos(home), [home]);

  return (
    <>
      <Hero />
      <Bento />
      <Audiences />
      <TermSteps />
      <Values />
      <AllFeatures />
      {(updates.length > 0 || videos.length > 0) && <Updates updates={updates} videos={videos} />}
      <SignInStrip />
      <Questions />
    </>
  );
}

/* ------------------------------------------------------------------ hero */

function Hero() {
  const t = useT();
  const { create, book } = useAsk();
  return (
    <section className="relative overflow-hidden bg-white">
      <div className={cn(container, 'grid items-center gap-12 pb-16 pt-10 sm:pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:pb-24 lg:pt-16')}>
        <div className="text-center lg:text-left">
          <p className="inline-flex items-center gap-2 rounded-full bg-[#f3f4f6] px-3.5 py-1.5 text-[13px] font-semibold text-[#161618]/75">
            <span className="h-2 w-2 rounded-full bg-brand-600" aria-hidden />
            {t('School management for African schools')}
          </p>
          <h1 className={cn('site-heavy mt-6 text-[3rem] sm:text-[4.4rem] lg:text-[5.1rem]', INK)}>
            {t('The operating system for')}{' '}
            <span className="relative inline-block h-[0.82em] w-[0.82em] align-[-0.06em]">
              <Petal shape="scallop" className="absolute inset-0 h-full w-full text-brand-600" />
            </span>{' '}
            {t('African schools.')}
          </h1>
          <p className={cn('mx-auto mt-6 max-w-[34rem] text-[17px] leading-relaxed lg:mx-0', SOFT)}>
            {t('One platform for academics, administration, communication and growth.')}
          </p>
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
            <button type="button" onClick={create} className={cn(btn.red, 'rounded-full px-7')}>
              {t('Create your school')}
            </button>
            <button type="button" onClick={book} className={cn(btn.line, 'rounded-full px-7')}>
              {t('Book a walkthrough')}
            </button>
          </div>
          <p className={cn('mt-6 text-[14px]', SOFT)}>
            {t('Already on GetSchool?')}{' '}
            <Link to="/login" className="font-bold text-[#161618] underline decoration-black/25 underline-offset-4 hover:decoration-black">
              {t('Log in')}
            </Link>
          </p>
        </div>
        <HeroPanel />
      </div>
    </section>
  );
}

/** A charcoal panel of product cards, drawn in code. */
function HeroPanel() {
  const t = useT();
  return (
    <div aria-hidden className="relative mx-auto aspect-[1/1.02] w-full max-w-[34rem] overflow-hidden rounded-[2.5rem] bg-[#1c1c1e]">
      <Petal shape="daisy" className="absolute -right-24 -top-24 h-80 w-80 text-white/[0.06]" />
      <Art name="spark" className="absolute right-[8%] top-[6%] h-14 w-14" />
      <EduArt name="graduation" eager className="absolute -bottom-2 right-[2%] h-40 w-40 opacity-95" />
      <Petal shape="bloom" className="absolute -bottom-28 -left-20 h-72 w-72 text-brand-600/25" />

      {/* Report card */}
      <div className="absolute left-[7%] top-[8%] w-[58%] rounded-[1.4rem] bg-white p-4 shadow-[0_24px_50px_-24px_rgba(0,0,0,0.6)]">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <IconArt icon={FileText} id="report-cards" size={34} />
            <span className="text-[13px] font-bold text-[#161618]">{t('Report card')}</span>
          </span>
          <span className="rounded-full bg-[#e9f7ef] px-2 py-0.5 text-[10.5px] font-bold text-[#0b7a45]">{t('Published')}</span>
        </div>
        <ul className="mt-3 space-y-1.5 text-[12px]">
          {[
            ['Mathematics', 'A'],
            ['English', 'B'],
            ['Basic Science', 'A'],
          ].map(([subject, grade]) => (
            <li key={subject} className="flex items-center justify-between rounded-lg bg-[#f3f4f6] px-2.5 py-1.5">
              <span className="text-[#161618]/70">{t(subject)}</span>
              <span className="font-bold text-[#161618]">{grade}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Register */}
      <div className="absolute right-[6%] top-[40%] w-[52%] rounded-[1.4rem] bg-white p-4 shadow-[0_24px_50px_-24px_rgba(0,0,0,0.6)]">
        <span className="flex items-center gap-2">
          <IconArt icon={CalendarCheck} id="attendance" size={34} />
          <span className="text-[13px] font-bold text-[#161618]">{t('Register')}</span>
        </span>
        <div className="mt-3 flex gap-1.5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span
              key={i}
              className={cn('flex h-7 flex-1 items-center justify-center rounded-md text-[11px] font-bold', i === 3 ? 'bg-brand-50 text-brand-700' : 'bg-[#f3f4f6] text-[#161618]/60')}
            >
              {i === 3 ? '✕' : '✓'}
            </span>
          ))}
        </div>
        <p className="mt-2 text-[11.5px] text-[#161618]/55">{t('Everyone starts present')}</p>
      </div>

      {/* Lesson note */}
      <div className="absolute bottom-[8%] left-[10%] flex w-[62%] items-center gap-3 rounded-[1.4rem] bg-white p-3.5 shadow-[0_24px_50px_-24px_rgba(0,0,0,0.6)]">
        <IconArt icon={NotebookPen} id="lesson-notes" size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-bold text-[#161618]">{t('Lesson note')}</span>
          <span className="block truncate text-[11.5px] text-[#161618]/55">{t('Drafted by GetSchool AI')}</span>
        </span>
        <BadgeCheck size={20} className="shrink-0 text-[#0b7a45]" />
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- bento */

const BENTO: { slug: string; face: string; shape: 'fourfold' | 'daisy' | 'scallop' | 'bloom'; area: string }[] = [
  { slug: 'report-cards', face: 'bg-[#1c1c1e]', shape: 'scallop', area: 'lg:col-start-1 lg:row-start-1 lg:row-span-2' },
  { slug: 'attendance', face: 'bg-[#1238e6]', shape: 'fourfold', area: 'lg:col-start-2 lg:row-start-1' },
  { slug: 'lesson-notes', face: 'bg-[#2c2c2e]', shape: 'daisy', area: 'lg:col-start-2 lg:row-start-2' },
  { slug: 'getschool-ai', face: 'bg-[#1238e6]', shape: 'bloom', area: 'lg:col-start-3 lg:row-start-1 lg:row-span-2' },
];

function Bento() {
  const t = useT();
  return (
    <section className="site-mist py-16 sm:py-24">
      <div className={container}>
        <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr] lg:items-end">
          <h2 className={cn('site-heavy text-[2.5rem] sm:text-[3.6rem]', INK)}>{t('Everything a term needs, in one place.')}</h2>
          <p className={cn('max-w-md text-[16px] leading-relaxed lg:justify-self-end', SOFT)}>
            {t('Marks, registers, lesson notes and report cards, joined up so nothing is typed twice.')}
          </p>
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:h-[34rem] lg:grid-cols-3 lg:grid-rows-2">
          {BENTO.map((card) => (
            <BentoCard key={card.slug} {...card} />
          ))}
        </div>
      </div>
    </section>
  );
}

function BentoCard({ slug, face, shape, area }: { slug: string; face: string; shape: 'fourfold' | 'daisy' | 'scallop' | 'bloom'; area: string }) {
  const t = useT();
  const page = featureBySlug(slug);
  if (!page) return null;
  const Icon = FEATURE_ICONS[slug] ?? Sparkles;
  return (
    <Link
      to={featurePath(page)}
      className={cn('group relative isolate flex min-h-[15rem] flex-col overflow-hidden rounded-[2rem] bg-white p-7 ring-1 ring-inset ring-black/[0.05]', area)}
    >
      <IconArt icon={Icon} id={slug} size={60} />
      <h3 className={cn('mt-auto pt-8 font-display text-[1.45rem] font-extrabold tracking-[-0.03em]', INK)}>{t(page.name)}</h3>
      <p className={cn('mt-2 max-w-sm text-[14.5px] leading-relaxed', SOFT)}>{t(FEATURE_BLURBS[slug] ?? page.description)}</p>

      {/* The second face: rises on hover, with an artwork turning in its corner. */}
      <div
        className={cn(
          'absolute inset-0 -z-0 flex translate-y-full flex-col p-7 text-white transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-0 group-focus-visible:translate-y-0',
          face,
        )}
      >
        <Petal shape={shape} className="absolute -bottom-16 -right-16 h-60 w-60 text-white/[0.12]" />
        <h3 className="font-display text-[1.45rem] font-extrabold tracking-[-0.03em]">{t(page.name)}</h3>
        <p className="mt-2 max-w-sm text-[14.5px] leading-relaxed text-white/80">{t(page.description)}</p>
        <span className="mt-auto inline-flex items-center gap-2 text-[14px] font-bold">
          {t('See how it works')} <ArrowRight size={16} aria-hidden />
        </span>
      </div>
    </Link>
  );
}

/* ------------------------------------------------------------- audiences */

const AUDIENCES: { art: string; ground: string; title: string; body: string; wide?: boolean }[] = [
  { art: 'teaching-classroom', ground: '#fff4d6', title: 'Teachers', body: 'Registers, marks and lesson notes from a phone, between periods.', wide: true },
  { art: 'statistics-graphs', ground: '#eef1f5', title: 'The school office', body: 'Results, fees and approvals in one place, with nothing typed twice.' },
  { art: 'online-learning', ground: '#ffe3ee', title: 'Families', body: 'Report cards, attendance and fees with one login, on any phone.' },
  { art: 'examinations', ground: '#eaf3ff', title: 'Pupils', body: 'CBT exams on any phone or computer, marked the moment they submit.', wide: true },
];

function Audiences() {
  const t = useT();
  return (
    <section className="bg-white py-16 sm:py-24">
      <div className={container}>
        <div className="mx-auto max-w-3xl text-center">
          <Eyebrow>{t('For everyone in the school')}</Eyebrow>
          <h2 className={cn('site-heavy mt-5 text-[2.4rem] sm:text-[3.4rem]', INK)}>{t('One place for the whole school.')}</h2>
        </div>
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {AUDIENCES.map((item, index) => (
            <li
              key={item.title}
              className={cn(
                'relative isolate flex min-h-[19rem] flex-col overflow-hidden rounded-[2rem] p-7',
                item.wide ? 'lg:col-span-3' : 'lg:col-span-2',
                index === 0 && 'rounded-tl-[4.5rem]',
                index === 3 && 'rounded-br-[4.5rem]',
              )}
              style={{ background: item.ground }}
            >
              <EduArt name={item.art} className="absolute -bottom-4 -right-4 -z-10 h-48 w-48 sm:h-56 sm:w-56" />
              <h3 className={cn('font-display text-[1.45rem] font-bold', INK)}>{t(item.title)}</h3>
              <p className={cn('mt-2 max-w-[17rem] text-[15px] leading-relaxed', SOFT)}>{t(item.body)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- steps */

function TermSteps() {
  const t = useT();
  const shapes = ['scallop', 'fourfold', 'daisy', 'bloom'] as const;
  return (
    <section aria-labelledby="term-steps" className="bg-white py-16 sm:py-24">
      <div className={container}>
        <h2 id="term-steps" className={cn('site-heavy text-center text-[2.4rem] sm:text-[3.4rem]', INK)}>
          {t('Your term, in four steps')}
        </h2>
        <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TERM_STEPS.map((step, i) => (
            <li key={step.title} className="relative isolate overflow-hidden rounded-[1.75rem] border border-dashed border-black/15 p-6 sm:p-7">
              <span className="relative flex h-14 w-14 items-center justify-center">
                <Petal shape={shapes[i]} className={cn('absolute inset-0 h-full w-full', i === 3 ? 'text-brand-600' : 'text-[#161618]')} />
                <span className="relative font-display text-[1.15rem] font-extrabold text-white">{i + 1}</span>
              </span>
              <h3 className={cn('mt-6 font-display text-[1.2rem] font-extrabold tracking-[-0.025em]', INK)}>{t(step.title)}</h3>
              <p className={cn('mt-2 text-[14.5px] leading-relaxed', SOFT)}>{t(step.body)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- values */

const VALUES: { icon: LucideIcon; title: string; body: string; card: string; ink: 'light' | 'dark'; art: ArtName; shift: number }[] = [
  { icon: Lock, title: 'Record locks', body: 'A final result is frozen for good once the office signs it off.', card: 'bg-[#1238e6]', ink: 'light', art: 'bloom', shift: 0 },
  { icon: BadgeCheck, title: 'Approvals', body: 'Anything a teacher submits, an administrator approves.', card: 'bg-white', ink: 'dark', art: 'spark', shift: 1 },
  { icon: WifiOff, title: 'Works offline', body: 'Screens open from the phone when the signal drops.', card: 'bg-[#e9eaee]', ink: 'dark', art: 'cloud', shift: 2 },
  { icon: Smartphone, title: 'Installs like an app', body: 'On Android, iPhone and laptop, straight from the browser.', card: 'bg-[#2c2c2e]', ink: 'light', art: 'orbit', shift: 0 },
  { icon: FileSpreadsheet, title: 'Broadsheets', body: 'The class broadsheet, positions and averages, computed for you.', card: 'bg-white', ink: 'dark', art: 'blocks', shift: 1 },
  { icon: Gauge, title: 'Credits you control', body: 'The office buys and caps AI credits, so the bill never surprises anybody.', card: 'bg-brand-600', ink: 'light', art: 'pinwheel', shift: 2 },
];

function Values() {
  const t = useT();
  return (
    <section className="relative isolate overflow-hidden rounded-t-[2.5rem] bg-[#161618] py-16 text-white sm:rounded-t-[3.5rem] sm:py-24">
      <Petal shape="fourfold" className="absolute -left-24 top-10 -z-10 h-72 w-72 text-white/[0.04]" />
      <div className={container}>
        <p className="inline-flex rounded-full bg-white/10 px-3.5 py-1.5 text-[13px] font-semibold text-white/80">{t('Why schools choose it')}</p>
        <h2 className="site-heavy mt-5 max-w-3xl text-[2.5rem] sm:text-[3.6rem]">{t('Built for how a school actually runs.')}</h2>
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {VALUES.map((value) => {
            const Icon = value.icon;
            const light = value.ink === 'light';
            return (
              <li key={value.title} className={cn('relative isolate overflow-hidden rounded-[1.75rem] p-7', value.card)}>
                <span className={cn('relative flex h-14 w-14 items-center justify-center rounded-2xl', light ? 'bg-white/15' : 'bg-[#161618]/[0.06]')}>
                  <Icon size={22} className={cn('relative', light ? 'text-white' : 'text-[#161618]')} aria-hidden />
                </span>
                <Art name={value.art} className="absolute -right-6 -top-6 h-28 w-28 opacity-90" shift={value.shift} />
                <h3 className={cn('mt-8 font-display text-[1.3rem] font-extrabold tracking-[-0.025em]', light ? 'text-white' : INK)}>{t(value.title)}</h3>
                <p className={cn('mt-2 text-[14.5px] leading-relaxed', light ? 'text-white/80' : SOFT)}>{t(value.body)}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------- all features */

function AllFeatures() {
  const t = useT();
  return (
    <section id="features" className="scroll-mt-24 bg-white py-16 sm:py-24">
      <div className={container}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className={cn('site-heavy text-[2.4rem] sm:text-[3.4rem]', INK)}>{t('Every feature')}</h2>
          <Link to="/features" className="inline-flex items-center gap-2 text-[14.5px] font-bold text-[#161618] hover:underline">
            {t('All features')} <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
        <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURE_PAGES.map((page) => {
            const Icon = FEATURE_ICONS[page.slug] ?? BookOpen;
            return (
              <li key={page.slug}>
                <Link
                  to={featurePath(page)}
                  className="group flex h-full items-center gap-4 rounded-[1.5rem] bg-[#f3f4f6] p-4 pr-5 transition-colors hover:bg-[#e9eaee]"
                >
                  <IconArt icon={Icon} id={page.slug} size={52} />
                  <span className="min-w-0 flex-1">
                    <span className={cn('block font-display text-[1.05rem] font-extrabold tracking-[-0.02em]', INK)}>{t(page.name)}</span>
                    <span className={cn('mt-0.5 line-clamp-2 block text-[13.5px] leading-snug', SOFT)}>{t(FEATURE_BLURBS[page.slug] ?? page.description)}</span>
                  </span>
                  <ArrowRight size={17} aria-hidden className="shrink-0 text-[#161618]/30 transition-transform group-hover:translate-x-0.5 group-hover:text-[#161618]" />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- updates */

function Updates({ updates, videos }: { updates: Post[]; videos: { url: string; title?: string }[] }) {
  const t = useT();
  return (
    <div className="site-mist py-10 sm:py-14">
      <Row
        id="updates"
        title={t('Latest updates')}
        action={
          updates.length > 0 ? (
            <Link to="/blog" className="text-[13.5px] font-semibold text-[#161618]/55 transition-colors hover:text-[#161618]">
              {t('All articles')}
            </Link>
          ) : undefined
        }
        lead={
          videos.length > 0
            ? videos.map((clip) => (
                <div key={clip.url} className="w-[calc(100vw-2.5rem)] shrink-0 sm:w-[28rem] lg:w-[32rem]">
                  <VideoCard url={clip.url} poster={videoStill(clip.url, 640) || undefined} title={clip.title} />
                </div>
              ))
            : undefined
        }
      >
        {updates.map((post) => (
          <UpdateTile key={post.id} post={post} />
        ))}
      </Row>
    </div>
  );
}

function UpdateTile({ post }: { post: Post }) {
  return (
    <Link to={`/blog/${post.id}`} className="group block w-[78vw] max-w-[22rem] shrink-0 sm:w-[20rem] lg:w-[23rem] lg:max-w-none">
      <div className="relative aspect-video overflow-hidden rounded-[1.25rem] bg-[#1c1c1e]">
        {post.cover ? (
          <img
            src={imageUrl(post.cover, { width: 380 })}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <>
            <Petal shape="scallop" className="absolute -bottom-10 -right-10 h-40 w-40 text-white/[0.08]" />
            <span className="relative flex h-full items-end p-4 font-display text-[1.1rem] font-bold leading-snug text-white">{post.title}</span>
          </>
        )}
      </div>
      {post.category && <p className="mt-3 text-[12.5px] font-semibold text-brand-700">{post.category}</p>}
      <h3 className={cn('font-display text-[1.05rem] font-bold leading-snug tracking-[-0.02em]', INK, post.category ? 'mt-1' : 'mt-3')}>{post.title}</h3>
      <p className="mt-1 text-[12.5px] text-[#161618]/50">{postDate(post.publishedAt)}</p>
    </Link>
  );
}

/* --------------------------------------------------------- signed in yet */

function SignInStrip() {
  const t = useT();
  const install = useInstallState();
  return (
    <section className="bg-white pb-4 pt-16 sm:pt-24">
      <div className={container}>
        <div className="relative isolate flex flex-col gap-6 overflow-hidden rounded-[2rem] bg-[#f3f4f6] p-7 sm:p-10 lg:flex-row lg:items-center lg:justify-between">
          <Petal shape="daisy" className="absolute -right-12 -top-14 -z-10 h-48 w-48 text-[#161618]/[0.05]" />
          <div>
            <h2 className={cn('site-heavy text-[2rem] sm:text-[2.6rem]', INK)}>{t('Already on GetSchool?')}</h2>
            <p className={cn('mt-3 max-w-[34rem] text-[15.5px] leading-relaxed', SOFT)}>
              {t('Results, registers and lesson notes are in your school’s portal.')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/login" className={cn(btn.ink, 'rounded-full px-7')}>
              {t('Log in')}
            </Link>
            {install === 'ready' && (
              <button type="button" onClick={() => void promptInstall()} className={cn(btn.line, 'rounded-full')}>
                {t('Install the app')}
              </button>
            )}
            <Link to="/check" className="tap inline-flex items-center px-2 text-[14px] font-semibold text-[#161618]/60 underline decoration-black/20 underline-offset-4 hover:text-[#161618]">
              {t('Can’t sign in?')}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- questions */

function ArtTile({ icon, className, children }: { icon: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={cn('flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-[0_18px_40px_-26px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-black/[0.05]', className)}>
      {icon}
      <span className="text-[13px] font-semibold text-[#161618]/80">{children}</span>
    </div>
  );
}

function Questions() {
  const t = useT();
  const { book } = useAsk();
  return (
    <section id="faq" className="scroll-mt-24 bg-white py-16 sm:py-24">
      <div className={cn(container, 'grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16')}>
        <div>
          <h2 className={cn('site-heavy text-[2.4rem] sm:text-[3.4rem]', INK)}>{t('Frequently asked questions')}</h2>
          <p className={cn('mt-4 max-w-sm text-[15.5px] leading-relaxed', SOFT)}>
            {t('Something not answered here?')}{' '}
            <button type="button" onClick={book} className="font-bold text-[#161618] underline decoration-brand-600 decoration-2 underline-offset-4">
              {t('Ask us on a walkthrough')}
            </button>
            .
          </p>
          {/* The empty column under the heading gets its artwork, never a blank. */}
          <div aria-hidden className="relative mt-10 hidden h-64 max-w-sm lg:block">
            <Petal shape="scallop" className="absolute left-6 top-4 h-56 w-56 text-[#f3f4f6]" />
            <ArtTile className="absolute left-0 top-10" icon={<IconArt icon={MessageCircle} id="faq-chat" size={36} />}>
              {t('Ask us anything')}
            </ArtTile>
            <ArtTile className="absolute bottom-6 right-0" icon={<IconArt icon={Headphones} id="faq-help" size={36} />}>
              {t('We call within 24 hours')}
            </ArtTile>
            <ArtTile className="absolute bottom-24 left-16" icon={<IconArt icon={CreditCard} id="faq-pricing" size={36} />}>
              {t('Priced per pupil, per term')}
            </ArtTile>
          </div>
        </div>
        <QuestionList items={FAQ} size="lg" light />
      </div>
    </section>
  );
}
