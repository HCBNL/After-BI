/**
 * `/partners` — the GetSchool Partner Programme.
 *
 * The public face of the partner proposal letter (`proposalPdfPartner.ts`):
 * introduce a school, earn a cash reward when it subscribes. Laid out like the
 * blog — a cover banner, then shelves — so it reads as part of the same site.
 *
 *   cover         the owner's picture (Owner → Website → Page covers) behind
 *                 the offer
 *   numbers       reward, cap, payment time, who qualifies
 *   how it works  the four steps from the letter
 *   packages      a shelf of partner packages, each with its own picture
 *   comments      teachers' comments drifting left to right
 *   testimonies   partners in their own words
 *   stories       blog articles in the "Partners" category
 *   who / terms   the letter's two lists, as questions that open
 *   join          the application form, filed through /api/enquiry
 *
 * Everything people say on this page is typed in by the owner. Nothing is
 * drawn for a section that is empty.
 */

import { forwardRef, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Seo, SITE_URL } from '@/components/Seo';
import { BRAND, breadcrumbJsonLd } from '@/lib/seo';
import { cn } from '@/lib/cn';
import { imageUrl } from '@/lib/cloudinary';
import { cachedPosts, listPublishedPosts } from '@/lib/site';
import { useAsync } from '@/hooks/useAsync';
import { SUPPORT_EMAIL } from '@/lib/constants';
import {
  resolvePartners,
  type PartnerPackage,
  type PartnerTestimony,
  type ResolvedPartners,
  type TeacherComment,
} from '@/lib/partners';
import { PhotoSlot, PublicShell, QuestionList, Row, Stop, useAsk } from '@/components/marketing/kit';
import { PostTile } from '@/components/marketing/blog';
import { PageCover } from '@/components/marketing/PageCover';
import { Art, type ArtName } from '@/components/marketing/art';
import { EduArt, Eyebrow } from '@/components/marketing/contoric';
import { Select } from '@/components/ui';
import { btn, container } from '@/components/marketing/tokens';
import { useT } from '@/lib/i18n';

const shelfItem = 'w-[78vw] max-w-[22rem] shrink-0 sm:w-[20rem] lg:w-[23rem] lg:max-w-none';
const h2 = 'font-display text-[2rem] font-extrabold leading-[1.05] tracking-[-0.025em] text-[#161618] sm:text-[2.6rem]';
const kicker = 'text-[12px] font-bold uppercase tracking-[0.12em] text-brand-700';

export default function PartnersPage() {
  return (
    <PublicShell>
      <PartnersBody />
    </PublicShell>
  );
}

function PartnersBody() {
  const t = useT();
  const { home } = useAsk();
  const p = useMemo(() => resolvePartners(home?.partners), [home?.partners]);
  const [chosen, setChosen] = useState('');
  const joinRef = useRef<HTMLElement>(null);

  const choose = (name: string) => {
    setChosen(name);
    joinRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const terms = usePartnerTerms(p);

  return (
    <>
      <Seo
        title={t('Partner Programme: GetSchool referral scheme for educators')}
        description={`Refer schools to GetSchool and earn up to ${p.rewardText} of what each school pays when it subscribes. A referral programme for education creators, trainers, associations and school suppliers across Africa.`}
        path="/partners"
        icon="/icon.svg"
        siteName={BRAND}
        image={`${SITE_URL}/og.png`}
        jsonLd={{
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'WebPage',
              '@id': `${SITE_URL}/partners#page`,
              url: `${SITE_URL}/partners`,
              name: 'GetSchool Partner Programme',
              description: `A referral programme that pays up to ${p.rewardText} of what each school introduced to GetSchool pays.`,
              inLanguage: 'en-NG',
              isPartOf: { '@id': `${SITE_URL}/#website` },
              publisher: { '@id': `${SITE_URL}/#organization` },
            },
            {
              '@type': 'FAQPage',
              '@id': `${SITE_URL}/partners#faq`,
              mainEntity: terms.map((item) => ({
                '@type': 'Question',
                name: item.q,
                acceptedAnswer: { '@type': 'Answer', text: item.a },
              })),
            },
            breadcrumbJsonLd('/partners', 'Partners'),
          ],
        }}
      />

      {/* ------------------------------------------------------ the header */}
      <PageCover
        art="rewards-bonuses"
        shape="spark"
        title={t('Introduce a school. Earn a cash reward')}
        lead={t('Up to {reward} of what the school pays, for every school you introduce that subscribes.', { reward: p.rewardText })}
        trail={[{ label: t('Partners') }]}
        heading={
          <>
            {t('Introduce a school.')}
            <br />
            {t('Earn up to')} <span className="text-brand-600">{p.rewardText}</span>.
          </>
        }
      >
        <div className="mt-7 flex flex-wrap gap-3">
          <button type="button" onClick={() => choose('')} className={btn.red}>
            {t('Become a partner')}
          </button>
          <a href="#network" className={btn.line}>
            {t('How the network works')}
          </a>
        </div>
      </PageCover>

      <Numbers p={p} />
      <Steps p={p} />
      <Network p={p} onChoose={choose} />
      <CommentStrip comments={p.comments} />
      <Testimonies items={p.testimonies} />
      <Stories />
      <Terms items={terms} />
      <JoinForm ref={joinRef} packages={p.packages} chosen={chosen} onChosen={setChosen} />
    </>
  );
}

/* ------------------------------------------------------------ the numbers */

function Numbers({ p }: { p: ResolvedPartners }) {
  const t = useT();
  const items = [
    { value: t('Up to {reward}', { reward: p.rewardText }), label: t('Of what each school you introduce pays') },
    { value: t('No cap'), label: t('Introduce as many schools as you can') },
    { value: t('{n} days', { n: p.payDays }), label: t('Working days from the school’s payment to yours') },
    { value: `${p.minPupils.toLocaleString('en-US')}+`, label: t('Pupils for a school to qualify') },
  ];
  return (
    <section className="border-y border-black/[0.08] bg-[#f3f4f6]">
      <dl className={cn(container, 'grid grid-cols-2 lg:grid-cols-4')}>
        {items.map((item, index) => (
          <div
            key={item.label}
            className={cn(
              'py-7 pr-4 sm:py-9',
              index % 2 === 1 && 'border-l border-black/[0.08] pl-5 sm:pl-8',
              index >= 2 && 'border-t border-black/[0.08] lg:border-t-0',
              index === 2 && 'lg:border-l lg:pl-8',
            )}
          >
            <dt className="sr-only">{item.label}</dt>
            <dd>
              <span className="block font-display text-[1.7rem] font-extrabold tracking-[-0.025em] text-[#161618] sm:text-[2.2rem]">
                {item.value}
              </span>
              <span className="mt-1 block text-[13.5px] leading-snug text-[#161618]/60 sm:text-[14.5px]">{item.label}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* --------------------------------------------------------- how it works */

const STEP_ART: ArtName[] = ['bloom', 'orbit', 'pinwheel', 'spark'];

function Steps({ p }: { p: ResolvedPartners }) {
  const t = useT();
  const steps = [
    { title: t('Join'), body: t('Tell us you are in. We register you as a GetSchool partner.') },
    { title: t('Introduce'), body: t('Connect us with a school owner or principal and tell us the school’s name.') },
    { title: t('We take it from there'), body: t('We demonstrate, answer questions, set the school up and train its staff.') },
    { title: t('Get paid'), body: t('When the school pays its first invoice, you are paid up to {reward} of what it paid.', { reward: p.rewardText }) },
  ];
  return (
    <section className="py-16 sm:py-20">
      <div className={container}>
        <p className={kicker}>{t('How it works')}</p>
        <h2 className={cn(h2, 'mt-3')}>
          {t('Four steps, and only one is work')}
          <Stop />
        </h2>
        <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <li
              key={step.title}
              className="relative overflow-hidden rounded-2xl bg-[#f3f4f6] p-6 ring-1 ring-inset ring-black/[0.07] transition-colors hover:ring-black/[0.07]"
            >
              <span
                aria-hidden
                className="pointer-events-none absolute -right-2 -top-6 font-display text-[6.5rem] font-extrabold leading-none tracking-[-0.025em] text-[#161618]/[0.05]"
              >
                {index + 1}
              </span>
              <Art name={STEP_ART[index]} className="h-12 w-12" shift={index} />
              <h3 className="mt-5 font-display text-[1.2rem] font-bold tracking-[-0.025em] text-[#161618]">{step.title}</h3>
              <p className="mt-2 text-[15px] leading-[1.6] text-[#161618]/68">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- the ways in */

/* Each way in wears one of the primary artworks, never a stock icon. */
const WAY_ART: ArtName[] = ['spark', 'bloom', 'orbit', 'blocks'];

function Network({ p, onChoose }: { p: ResolvedPartners; onChoose: (name: string) => void }) {
  const t = useT();
  const ways = p.packages.slice(0, 4);
  if (ways.length === 0) return null;

  return (
    <section id="network" className="scroll-mt-20 border-t border-black/[0.08] py-14 sm:py-20" aria-labelledby="network-title">
      <div className={cn(container, 'grid items-center gap-12 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16')}>
        {/* The picture: four education and business artworks on pastel tiles. */}
        <div aria-hidden className="grid grid-cols-2 gap-3">
          {[
            ['team-onboarding', '#fff4d6', 'rounded-tl-[4rem]'],
            ['agreement', '#eef1f5', ''],
            ['teaching-classroom', '#ffe3ee', ''],
            ['rewards-bonuses', '#eaf3ff', 'rounded-br-[4rem]'],
          ].map(([name, ground, corner]) => (
            <div key={name} className={cn('relative aspect-square overflow-hidden rounded-[1.75rem]', corner)} style={{ background: ground }}>
              <EduArt name={name} className="absolute inset-[12%] h-[76%] w-[76%]" />
            </div>
          ))}
        </div>

        <div>
          <Eyebrow>{t('The referral network')}</Eyebrow>
          <h2 id="network-title" className={cn(h2, 'mt-4')}>
            {t('Four ways in. One reward.')}
          </h2>
          <p className="mt-3 max-w-[32rem] text-[15.5px] leading-[1.6] text-[#161618]/65">
            {t('Refer a school, it subscribes, you get paid. Pick the way that fits you.')}
          </p>

          <ul className="mt-8 grid grid-cols-2 gap-3">
            {ways.map((way, index) => (
              <li key={way.id || index}>
                <button
                  type="button"
                  onClick={() => onChoose(way.name)}
                  className="group flex h-full w-full flex-col rounded-[1.5rem] bg-white p-4 text-left ring-1 ring-inset ring-black/[0.08] transition-shadow hover:shadow-[0_20px_44px_-28px_rgba(0,0,0,0.45)] sm:p-5"
                >
                  <Art name={WAY_ART[index] ?? 'bloom'} className="h-11 w-11" shift={index} />
                  <span className="mt-4 font-display text-[15px] font-bold leading-snug text-[#161618] sm:text-[17px]">{way.name}</span>
                  {way.audience && <span className="mt-1 hidden text-[13.5px] leading-snug text-[#161618]/60 sm:line-clamp-2">{way.audience}</span>}
                  <span className="mt-auto inline-flex items-center gap-1 pt-3 text-[13px] font-bold text-[#161618]">
                    {t('Join')} <ArrowRight size={14} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {/* The one reward, said once. */}
          <div className="mt-3 flex items-center gap-4 rounded-[1.5rem] bg-[#f3f4f6] p-4 sm:p-5">
            <Art name="pinwheel" className="h-11 w-11 shrink-0" />
            <p className="min-w-0">
              <span className="block font-display text-[1.25rem] font-bold text-[#161618] sm:text-[1.4rem]">
                {t('Up to {reward}', { reward: p.rewardText })} <span className="text-[14px] font-semibold text-[#161618]/60">{t('of what each school pays')}</span>
              </span>
              <span className="block text-[13px] text-[#161618]/60">{t('Same for every partner · No cap · Paid in {n} working days', { n: p.payDays })}</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------- teachers' comments strip */

function CommentStrip({ comments }: { comments: TeacherComment[] }) {
  const t = useT();
  if (comments.length === 0) return null;
  /* Enough cards in each half that the strip is always wider than the screen. */
  const repeats = Math.max(1, Math.ceil(8 / comments.length));
  const half = Array.from({ length: repeats }, () => comments).flat();
  const seconds = Math.max(30, half.length * 7);

  return (
    <section className="overflow-hidden py-16 sm:py-20">
      <div className={container}>
        <p className={kicker}>{t('From the staff room')}</p>
        <h2 className={cn(h2, 'mt-3')}>
          {t('What teachers are saying')}
          <Stop />
        </h2>
      </div>
      <div className="marquee marquee-fade mt-10" style={{ ['--marquee-duration' as string]: `${seconds}s` }}>
        <ul className="marquee-ltr flex w-max gap-4 py-2">
          {[...half, ...half].map((comment, index) => (
            <li key={index} aria-hidden={index >= half.length ? true : undefined}>
              <CommentCard comment={comment} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function CommentCard({ comment }: { comment: TeacherComment }) {
  return (
    <figure className="flex h-full w-[19rem] flex-col rounded-2xl bg-[#f3f4f6] p-5 ring-1 ring-inset ring-black/[0.07] sm:w-[22rem]">
      <span aria-hidden className="font-display text-[2.4rem] font-extrabold leading-[0.6] text-brand-500">
        “
      </span>
      <blockquote className="mt-3 line-clamp-5 flex-1 text-[15px] leading-[1.6] text-[#161618]/85">{comment.quote}</blockquote>
      <figcaption className="mt-4 flex items-center gap-3 border-t border-black/[0.08] pt-4">
        <Avatar src={comment.photo} name={comment.name} />
        <span className="min-w-0">
          <span className="block truncate text-[14px] font-bold text-[#161618]">{comment.name}</span>
          {comment.role && <span className="block truncate text-[12.5px] text-[#161618]/55">{comment.role}</span>}
        </span>
      </figcaption>
    </figure>
  );
}

function Avatar({ src, name, size = 40 }: { src?: string; name: string; size?: number }) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  if (src?.trim()) {
    return (
      <img
        src={imageUrl(src, { width: size })}
        alt=""
        loading="lazy"
        decoding="async"
        width={size}
        height={size}
        className="shrink-0 rounded-full object-cover ring-2 ring-black/[0.07]"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-brand-600 font-display text-[14px] font-extrabold text-white"
      style={{ width: size, height: size }}
    >
      {letters}
    </span>
  );
}

/* --------------------------------------------------- partner testimonies */

function Testimonies({ items }: { items: PartnerTestimony[] }) {
  const t = useT();
  if (items.length === 0) return null;
  const [lead, ...rest] = items;
  return (
    <section className="border-t border-black/[0.08] py-16 sm:py-20">
      <div className={container}>
        <p className={kicker}>{t('Testimonies')}</p>
        <h2 className={cn(h2, 'mt-3')}>
          {t('Partners, in their own words')}
          <Stop />
        </h2>

        <figure className="mt-10 grid overflow-hidden rounded-2xl bg-[#f3f4f6] ring-1 ring-inset ring-black/[0.07] lg:grid-cols-[0.8fr_1.2fr]">
          <PhotoSlot
            src={undefined}
            alt={lead.name}
            width={520}
            className="aspect-[4/3] lg:aspect-auto lg:min-h-[20rem]"
            fallback={
              <div className="absolute inset-0 flex items-center justify-center banner-glow">
                <Avatar name={lead.name} size={96} />
              </div>
            }
          />
          <div className="flex flex-col justify-center p-6 sm:p-10">
            <span aria-hidden className="font-display text-[4rem] font-extrabold leading-[0.5] text-brand-500">
              “
            </span>
            <blockquote className="mt-4 font-display text-[1.25rem] font-semibold leading-[1.5] tracking-[-0.015em] text-[#161618] sm:text-[1.5rem]">
              {lead.quote}
            </blockquote>
            <figcaption className="mt-6">
              <span className="block text-[15px] font-bold text-[#161618]">{lead.name}</span>
              {lead.role && <span className="block text-[13.5px] text-[#161618]/55">{lead.role}</span>}
            </figcaption>
          </div>
        </figure>

        {rest.length > 0 && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((item, index) => (
              <figure key={index} className="flex flex-col rounded-2xl bg-[#f3f4f6] p-6 ring-1 ring-inset ring-black/[0.07]">
                <blockquote className="flex-1 text-[15.5px] leading-[1.65] text-[#161618]/85">“{item.quote}”</blockquote>
                <figcaption className="mt-5 flex items-center gap-3">
                  <Avatar name={item.name} size={44} />
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-bold text-[#161618]">{item.name}</span>
                    {item.role && <span className="block truncate text-[12.5px] text-[#161618]/55">{item.role}</span>}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------------------------------------------- stories from the blog */

/** Blog articles filed under "Partners", on a shelf like the blog's own. */
function Stories() {
  const t = useT();
  const [remembered] = useState(cachedPosts);
  const { data } = useAsync(listPublishedPosts, [], { handleError: true, cache: 'partner-posts' });
  const posts = (data ?? remembered ?? []).filter((post) => post.category?.toLowerCase() === 'partners');
  if (posts.length === 0) return null;
  return (
    <div className="border-t border-black/[0.08] pt-6">
      <Row
        title={t('Partner stories')}
        action={
          <Link to="/blog" className="text-[13.5px] font-semibold text-[#161618]/60 hover:text-[#161618]">
            {t('The blog →')}
          </Link>
        }
      >
        {posts.map((post) => (
          <PostTile key={post.id} post={post} className={shelfItem} />
        ))}
      </Row>
    </div>
  );
}

/* ---------------------------------------------------- who, and the terms */

/** The letter's terms as questions. Also the page's FAQ markup for search engines. */
function usePartnerTerms(p: ResolvedPartners): { q: string; a: string }[] {
  const t = useT();
  return [
    {
      q: t('How much is the referral reward?'),
      a: t('GetSchool pays the partner up to {reward} of what each qualifying school pays. The share is the same for every partner.', { reward: p.rewardText }),
    },
    {
      q: t('Which schools qualify?'),
      a: t('A school with at least {n} enrolled pupils on GetSchool that is new to GetSchool: not already a customer or in discussion with us when introduced.', { n: t.num(p.minPupils) }),
    },
    {
      q: t('When am I paid?'),
      a: t('After the school has completed onboarding and paid its first invoice in full, within {n} working days of that payment, by bank transfer to an account in your name.', { n: p.payDays }),
    },
    {
      q: t('What if two partners introduce the same school?'),
      a: t('Tell us the school’s name before its first demonstration. The first partner registered for a school receives the reward.'),
    },
    {
      q: t('Do renewals earn again?'),
      a: t('One reward per school. Renewals, later terms and additional campuses do not earn a further reward unless agreed in writing.'),
    },
    {
      q: t('What can I say about GetSchool?'),
      a: t('Describe it honestly, but do not promise prices, discounts or features beyond what GetSchool publishes, or present yourself as GetSchool staff.'),
    },
    {
      q: t('What about refunds and tax?'),
      a: t('If a school’s payment is reversed or refunded within 30 days, that reward is not due. Partners handle their own tax; we deduct withholding tax where the law requires it.'),
    },
  ];
}

function Terms({ items }: { items: { q: string; a: string }[] }) {
  const t = useT();
  /* Laid out like the front page's questions: centred, one narrow column. */
  return (
    <section id="terms" className="scroll-mt-24 border-t border-black/[0.08] py-16 sm:py-24">
      <div className="mx-auto w-full max-w-4xl px-5 sm:px-8">
        <h2 className="text-center font-display text-[2rem] font-extrabold leading-[1.05] tracking-[-0.025em] text-[#161618] sm:text-[3rem]">
          {t('The small print, plainly')}
          <Stop />
        </h2>
        <QuestionList items={items} size="lg" className="mt-10" />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- join form */

/*
 * One question at a time, in one card that stays where it is on the page.
 * Each answer slides the next question in; Enter moves on, Back goes back,
 * and the last step sends. Choices move on by themselves when picked.
 */

const REACH = ['Social media', 'Teachers I train', 'Association members', 'Schools I supply', 'Other'];

/* One card, every question on it: which way, name, phone, email, how you reach schools, a note. */
const JoinForm = forwardRef<
  HTMLElement,
  { packages: PartnerPackage[]; chosen: string; onChosen: (name: string) => void }
>(function JoinForm({ packages, chosen, onChosen }, ref) {
  const t = useT();
  const [form, setForm] = useState({ name: '', org: '', email: '', phone: '', reach: '', note: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState('');
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => {
    setError('');
    setForm((prev) => ({ ...prev, [key]: event.target.value }));
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (state === 'sending') return;
    if (form.name.trim().length < 2) return setError(t('Tell us your name.'));
    if (form.phone.replace(/\D/g, '').length < 7) return setError(t('That number does not look right.'));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) return setError(t('That email does not look right.'));
    setState('sending');
    try {
      const response = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'partner',
          contactName: form.name,
          schoolName: form.org,
          role: chosen || 'Not chosen yet',
          email: form.email,
          phone: form.phone,
          size: form.reach,
          note: form.note,
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || t('That did not send. Please try again, or write to {email}.', { email: SUPPORT_EMAIL }));
      }
      setState('done');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('That did not send. Please write to {email}.', { email: SUPPORT_EMAIL }));
      setState('idle');
    }
  };

  const field =
    'h-12 w-full rounded-xl border border-black/[0.1] bg-white px-4 text-[15.5px] text-[#161618] outline-none transition-colors placeholder:text-[#161618]/35 focus:border-[#161618]';
  const label = 'mb-1.5 block text-[13px] font-semibold text-[#161618]/70';
  const first = form.name.trim().split(/\s+/)[0] ?? '';

  return (
    <section ref={ref} id="join" className="scroll-mt-20 border-t border-black/[0.08] bg-[#f3f4f6] py-16 sm:py-20">
      <div className={cn(container, 'grid items-start gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16')}>
        <div>
          <Eyebrow>{t('Join')}</Eyebrow>
          <h2 className={cn(h2, 'mt-4')}>{t('Become a partner.')}</h2>
          <p className="mt-4 max-w-[26rem] text-[16px] leading-[1.7] text-[#161618]/65">{t('A few details and we call you within two working days.')}</p>
          <div aria-hidden className="relative mt-8 hidden aspect-square max-w-[20rem] overflow-hidden rounded-[2rem] bg-white lg:block">
            <Art name="bloom" className="absolute -right-6 -top-6 h-24 w-24" />
            <EduArt name="agreement" className="absolute inset-[14%] h-[72%] w-[72%]" />
          </div>
        </div>

        <div className="rounded-[2rem] bg-white p-6 ring-1 ring-inset ring-black/[0.06] sm:p-8">
          {state === 'done' ? (
            <div className="flex min-h-[20rem] flex-col items-center justify-center text-center animate-fade-up">
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#161618] text-white">
                <Check size={26} aria-hidden />
              </span>
              <h3 className="mt-5 font-display text-[1.6rem] font-bold text-[#161618]">
                {first ? t('Thank you, {name}', { name: first }) : t('Thank you')}.
              </h3>
              <p className="mx-auto mt-2 max-w-[24rem] text-[15px] leading-relaxed text-[#161618]/65">
                {t('Your application is in. Expect a call on {phone} within two working days.', { phone: form.phone })}
              </p>
            </div>
          ) : (
            <form onSubmit={(event) => void send(event)} noValidate className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <span className={label}>{t('Which way are you joining?')}</span>
                <Select value={chosen} onChange={(event) => onChosen(event.target.value)} aria-label={t('Which way are you joining?')}>
                  <option value="">{t('Not sure yet')}</option>
                  {packages.map((way) => (
                    <option key={way.id || way.name} value={way.name}>
                      {way.name}
                    </option>
                  ))}
                </Select>
              </div>
              <label className="block">
                <span className={label}>{t('Full name')}</span>
                <input value={form.name} onChange={set('name')} autoComplete="name" className={field} />
              </label>
              <label className="block">
                <span className={label}>{t('Organisation or page (optional)')}</span>
                <input value={form.org} onChange={set('org')} autoComplete="organization" className={field} />
              </label>
              <label className="block">
                <span className={label}>{t('Phone or WhatsApp number')}</span>
                <input type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" placeholder="0803 000 0000" className={field} />
              </label>
              <label className="block">
                <span className={label}>{t('Email address')}</span>
                <input type="email" inputMode="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="you@example.com" className={field} />
              </label>
              <div className="sm:col-span-2">
                <span className={label}>{t('How do you reach schools?')}</span>
                <Select value={form.reach} onChange={set('reach')} aria-label={t('How do you reach schools?')}>
                  <option value="">{t('Choose one')}</option>
                  {REACH.map((item) => (
                    <option key={item} value={item}>
                      {t(item)}
                    </option>
                  ))}
                </Select>
              </div>
              <label className="block sm:col-span-2">
                <span className={label}>{t('Anything to add? (optional)')}</span>
                <textarea value={form.note} onChange={set('note')} rows={3} placeholder={t('Optional: schools in mind, your city…')} className={cn(field, 'h-auto resize-none py-3')} />
              </label>
              <p aria-live="polite" className="min-h-[1.25rem] text-[13.5px] font-medium text-brand-700 sm:col-span-2">
                {error}
              </p>
              <button type="submit" disabled={state === 'sending'} className={cn(btn.red, 'sm:col-span-2 disabled:opacity-60')}>
                {state === 'sending' ? t('Sending…') : t('Send my application')}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
});
