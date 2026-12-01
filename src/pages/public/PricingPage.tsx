/**
 * `/pricing` — what it costs, in the unit a proprietor already uses.
 *
 * WHERE THE NUMBERS COME FROM
 *
 * `site/pricing`, the price list the platform owner edits in the console
 * (Owner → Pricing), which the database already lets anybody read. Until it
 * has loaded, or if it cannot be read, the page shows `DEFAULT_PRICING`, the
 * same list the console starts from, so it never opens empty.
 *
 * WHY THERE IS A PUPIL COUNT AT THE TOP
 *
 * A per-pupil price asks the reader to do a multiplication before they know
 * what they would pay. Typing the roll does it for them, plan by plan, and
 * applies each plan's minimum the same way an invoice would (`feeFor`).
 */

import { useEffect, useState } from 'react';
import { Seo, SITE_URL } from '@/components/Seo';
import { useAsync } from '@/hooks/useAsync';
import { BRAND, breadcrumbJsonLd } from '@/lib/seo';
import { ArrowRight, Check, Code2, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { DEFAULT_CUSTOM, DEFAULT_PRICING, feeFor, getPricing, type CustomBuild, type Plan } from '@/lib/pricing';
import { SUPPORT_EMAIL } from '@/lib/constants';
import { PublicShell, QuestionList, Stop, useAsk } from '@/components/marketing/kit';
import { btn, container } from '@/components/marketing/tokens';
import { PageCover } from '@/components/marketing/PageCover';
import { useT } from '@/lib/i18n';

const naira = (amount: number) => `₦${Math.round(amount).toLocaleString('en-NG')}`;
const MAX_ROLL = 5000;

/**
 * THE TERMS, WRITTEN AS THE QUESTIONS A PROPRIETOR ACTUALLY ASKS.
 *
 * The onboarding fee is the single most consequential thing on this page and
 * it was nowhere on it. A school that reads ₦3,000 a pupil, budgets for it,
 * and then meets ₦6,000 on the first invoice has not been given a surprise —
 * it has been given a reason to distrust every other number we publish. The
 * charge is entirely reasonable; hiding it until the invoice is not.
 *
 * So it is stated three times over, in the order somebody worries about it:
 * what the headline price does not include, what the fee is, and what it
 * costs on the first invoice in real naira. The worked example is the one
 * that actually lands — "₦6,000 for the first term, ₦3,000 every term after"
 * is a sentence a proprietor can carry into a board meeting, and a clause
 * about fees being "equivalent to the per-pupil subscription" is not.
 *
 * The four clarity questions after them exist because each is a thing a
 * careful buyer would otherwise have to ring and ask: what happens to a child
 * admitted next term, to one who leaves, to one who was onboarded and comes
 * back, and whether the fee ever returns. Answering them here costs nothing
 * and removes four reasons to hesitate.
 *
 * Also marked up as an `FAQPage` below, which is what puts these answers under
 * the search result rather than behind a click.
 */
const PRICING_FAQ: { q: string; a: string }[] = [
  {
    q: 'Does the plan price include everything?',
    a: 'The subscription price shown on this page is exclusive of the one-time onboarding fee. Every other figure — per pupil, per term — is the full running cost, with nothing added later.',
  },
  {
    q: 'What is the one-time onboarding fee?',
    a: 'A single charge payable when your school begins using GetSchool. It is equal to your plan’s per-pupil subscription fee and applies once for each pupil onboarded.',
  },
  {
    q: 'What will my first invoice look like?',
    a: 'On a plan of ₦3,000 per pupil per term, the first payment is ₦6,000 for each pupil: ₦3,000 subscription plus ₦3,000 one-time onboarding. From the following term the school pays ₦3,000 per pupil, and nothing else.',
  },
  {
    q: 'Is the onboarding fee charged again next term?',
    a: 'No. It is never repeated for a pupil who has already been onboarded. From their second term onward that pupil costs only the subscription.',
  },
  {
    q: 'What about a child admitted mid-year?',
    a: 'A pupil is onboarded when they join, and their onboarding fee falls on the first invoice that includes them. A child admitted mid-term is not charged until the following term begins.',
  },
  {
    q: 'What if a pupil leaves and later returns?',
    a: 'Their record stays with the school, so no second onboarding fee is charged when they return. Onboarding is paid once per pupil, not once per enrolment.',
  },
  {
    q: 'How is a term billed as the roll changes?',
    a: 'A term is billed on the roll at the start of it. A child admitted mid-term is not charged until the next one, and a child who leaves is not refunded for the term in progress.',
  },
  {
    q: 'What does it cost to try it?',
    a: 'Nothing. Creating your school, setting up classes and subjects, and a walkthrough with us are all free. Billing begins when the school starts using GetSchool with real pupils.',
  },
];

export default function PricingPage() {
  const t = useT();
  return (
    <>
      <Seo
        title={t('Pricing')}
        description={t('What GetSchool costs: per pupil, per term, in your own currency. See what your school would pay on the Starter, Standard and Premium plans.')}
        path="/pricing"
        icon="/icon.svg"
        siteName={BRAND}
        /* Otherwise the page has no og:image and a shared link renders as a
           line of text rather than a card. See the same note on the feature
           pages — the school-logo fallback in `Seo` has no school out here. */
        image={`${SITE_URL}/og.png`}
        jsonLd={{
          '@context': 'https://schema.org',
          '@graph': [
            {
              /*
               * The plans as `Offer`s, priced from the same constants the cards
               * are drawn from.
               *
               * This is the one page where structured data changes what the
               * result looks like rather than only how it is filed: a Product
               * with offers can carry a price range under the blue link, which
               * on a pricing search is most of the reason somebody clicks.
               *
               * `DEFAULT_PRICING` rather than the plans fetched at runtime,
               * deliberately. A crawler reads the first response; a figure
               * that arrives a moment later in JavaScript may or may not be
               * seen, and a marked-up price that disagrees with the visible
               * one is worse than no markup at all. These are the published
               * defaults, which is what an un-customised site shows anyway.
               */
              '@type': 'Product',
              '@id': `${SITE_URL}/pricing#product`,
              name: BRAND,
              description:
                t('School management software for African nursery, primary and secondary schools.'),
              brand: { '@type': 'Brand', name: BRAND },
              offers: DEFAULT_PRICING.plans.map((plan) => ({
                '@type': 'Offer',
                name: plan.name,
                description: plan.tagline,
                price: plan.perStudentPerTerm,
                priceCurrency: 'NGN',
                /* Per pupil, per term — said in the markup as well as on the
                   card, so the figure cannot be read as a flat fee. */
                unitText: 'per pupil per term',
                url: `${SITE_URL}/pricing`,
                availability: 'https://schema.org/InStock',
              })),
            },
            breadcrumbJsonLd('/pricing', 'Pricing'),
            {
          '@type': 'FAQPage',
          '@id': `${SITE_URL}/pricing#faq`,
          /* Allowed because every answer is in the page already, open or
             closed — see the same note on the feature pages. */
          mainEntity: PRICING_FAQ.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a },
          })),
            },
          ],
        }}
      />

      <PublicShell>
        <PricingBody />
      </PublicShell>
    </>
  );
}

function PricingBody() {
  const t = useT();
  const { create, book } = useAsk();
  const { data } = useAsync(getPricing, [], { handleError: true, cache: 'pricing' });
  const pricing = data ?? DEFAULT_PRICING;
  const [pupils, setPupils] = useState(100);

  return (
    <>
      <PageCover
        art="pricing-plans"
        shape="orbit"
        title={t('Simple pricing, per pupil, per term')}
        trail={[{ label: t('Pricing') }]}
        tight
      >
        <RollPicker value={pupils} onChange={setPupils} />
      </PageCover>

      {/*
        Tightened deliberately.

        The hero's summary paragraph came out, and the spacing under it did
        not — so the gap between "How many pupils?" and the first plan grew to
        a blank third of a phone screen. The picker and the prices are one
        thought: you set a number and you read what it costs. Padding that
        large between them reads as a section break that is not there.
      */}
      <section className="pb-14 pt-6 sm:pb-20 sm:pt-12">
        <div className={cn(container, 'grid gap-12 lg:grid-cols-3 lg:gap-6')}>
          {pricing.plans.map((plan) => (
            <PlanCard key={plan.id} plan={plan} pupils={pupils} onCreate={create} onBook={book} />
          ))}
        </div>

        {/* GetSchool Custom: a system built for one school. Not a plan, so it sits under them. */}
        {(pricing.custom ?? DEFAULT_CUSTOM).enabled && <CustomBuildCard custom={pricing.custom ?? DEFAULT_CUSTOM} />}

        <div className={cn(container, 'mt-12')}>
          {pricing.note && <p className="max-w-[48rem] text-[14px] leading-[1.7] text-muted">{t(pricing.note)}</p>}
        </div>
      </section>

      {/* ---------------------------------------------------- the questions */}
      <section className="border-t border-hairline py-14 sm:py-20">
        <div className="mx-auto w-full max-w-4xl px-5 sm:px-8">
          <h2 className="font-display text-[2rem] font-extrabold leading-[1.04] tracking-[-0.025em] text-primary sm:text-[2.6rem]">
            {t('Before you commit')}
            <Stop />
          </h2>
          <p className="mt-4 max-w-[46rem] text-[15.5px] leading-[1.7] text-secondary">
            {t('The whole cost, including the part that only appears on the first invoice.')}
          </p>
          <QuestionList items={PRICING_FAQ} className="mt-8" />
        </div>
      </section>
    </>
  );
}

/* ------------------------------------------------------------ the roll */

function RollPicker({ value, onChange }: { value: number; onChange: (next: number) => void }) {
  const t = useT();
  /* The box keeps its own text, so it can be emptied while somebody types. */
  const [text, setText] = useState(String(value));

  useEffect(() => {
    setText((current) => (Number(current) === value ? current : String(value)));
  }, [value]);

  const commit = (raw: string) => {
    setText(raw);
    const parsed = Math.round(Number(raw));
    if (raw.trim() !== '' && Number.isFinite(parsed) && parsed > 0) onChange(Math.min(MAX_ROLL, parsed));
  };

  return (
    <div className="mt-7 max-w-[40rem] rounded-2xl bg-[#f3f4f6] p-5 shadow-[0_24px_60px_-34px_rgba(0,0,0,0.7)] ring-1 ring-inset ring-black/[0.07] sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <label htmlFor="roll" className="font-display text-[1.1rem] font-bold tracking-[-0.02em] text-primary">
          {t('How many pupils?')}
        </label>
        <input
          id="roll"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_ROLL}
          value={text}
          onChange={(event) => commit(event.target.value)}
          onBlur={() => setText(String(value))}
          className="tabular h-12 w-32 rounded-lg border border-[var(--border-strong)] bg-transparent px-3 text-right font-display text-[1.3rem] font-bold text-primary outline-none transition-colors focus:border-brand-600"
        />
      </div>
      <input
        type="range"
        min={20}
        max={2000}
        step={10}
        value={Math.min(value, 2000)}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label={t('Pupils')}
        className="mt-5 w-full accent-[#d81e2b]"
      />
      <div className="mt-1 flex justify-between text-[12.5px] text-muted">
        <span>20</span>
        <span>2,000+</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ one plan */

function PlanCard({
  plan,
  pupils,
  onCreate,
  onBook,
}: {
  plan: Plan;
  pupils: number;
  onCreate: () => void;
  onBook: () => void;
}) {
  const t = useT();
  const fee = feeFor(plan, pupils);
  const popular = Boolean(plan.popular);
  const talk = plan.id === 'group';
  const covers = plan.perStudentPerTerm > 0 ? Math.floor(plan.minimumPerTerm / plan.perStudentPerTerm) : 0;

  return (
    <article
      className={cn(
        'relative flex flex-col rounded-2xl p-6 sm:p-7',
        popular
          ? 'bg-white shadow-[0_40px_90px_-40px_rgba(0,0,0,0.45)] ring-2 ring-inset ring-[#161618]'
          : 'bg-[#f3f4f6] ring-1 ring-inset ring-black/[0.07]',
      )}
    >
      {/*
        A PILL, NOT A HANDWRITTEN NOTE.

        "Most schools start here" was set in the script face and hung off the
        top-right corner of the card — so it overlapped the card beside it,
        pointed at the wrong one on a narrow laptop, and disappeared entirely
        on a phone where the cards stack. A badge that has to be positioned
        relative to its neighbour is a badge that will be wrong at some width.

        This sits inside the card it describes, above the name, and it is the
        shape every pricing page on earth uses for this — which is the reason
        to use it. A proprietor comparing three plans is scanning, not
        reading, and a familiar pill is read in the time a novelty is not.
      */}
      {plan.badge?.trim() && (
        <p
          className={cn(
            'mb-3 inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.09em]',
            popular
              ? 'bg-brand-600 text-white'
              : 'bg-black/[0.04] text-[#161618]/80 ring-1 ring-inset ring-black/[0.07]',
          )}
        >
          {!popular && <Sparkles size={12} aria-hidden />}
          {t(plan.badge.trim())}
        </p>
      )}

      <h2
        className={cn(
          'flex items-center gap-2 font-display text-[1.55rem] font-extrabold tracking-[-0.025em]',
          popular ? 'text-[#161618]' : 'text-primary',
        )}
      >
        {plan.name}
        {/*
          The blue tick, drawn rather than imported, so it is the mark people
          know instead of whichever circle-with-a-check the icon set happens to
          ship. Blue on purpose and nowhere else in this product: the brand is
          red, so the one blue thing on the page is unmistakably a badge and
          not a button.
        */}
        {plan.verified && (
          <svg
            viewBox="0 0 24 24"
            width="21"
            height="21"
            role="img"
            aria-label={t('Verified')}
            className="shrink-0"
          >
            <path
              fill="#1d9bf0"
              d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81C14.67 2.63 13.43 1.75 12 1.75s-2.67.88-3.34 2.19c-1.39-.46-2.9-.2-3.91.81s-1.27 2.52-.81 3.91C2.63 9.33 1.75 10.57 1.75 12s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.27 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.67-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34Z"
            />
            <path
              fill="#fff"
              d="M10.93 16.18 7.4 12.65l1.41-1.41 2.12 2.12 4.24-4.24 1.42 1.41-5.66 5.65Z"
            />
          </svg>
        )}
      </h2>
      <p className={cn('mt-1.5 text-[14.5px] leading-relaxed', popular ? 'text-[#161618]/65' : 'text-secondary')}>
        {t(plan.tagline)}
      </p>

      {/*
        THE PER-PUPIL PRICE IS THE HEADLINE. THE TERM TOTAL IS THE FOOTNOTE.
        These were the other way round, and the big number was the whole
        invoice: ₦300,000, ₦825,000, ₦1,900,000, set at 2.4rem across three
        cards. A proprietor reads those before they read anything explaining
        them, and a seven-figure number in the first second of a pricing page
        is a reason to close the tab — not because the price is wrong, but
        because it is being quoted in the wrong unit.
        ₦3,000 a pupil is the same price and a completely different feeling.
        It is also the unit a school already thinks in: fees are per child,
        so a proprietor can multiply it against a roll they know by heart and
        arrive at the total themselves, having understood it.
        The total still appears, directly underneath, because a school has to
        write one cheque and hiding the figure would be a trick rather than a
        framing. Small, plain and immediately under the thing that explains
        it — which is the order these two facts should be read in.
      */}
      <p
        className={cn(
          'tabular mt-7 font-display text-[2.4rem] font-extrabold leading-none tracking-[-0.025em]',
          popular ? 'text-[#161618]' : 'text-primary',
        )}
      >
        {naira(plan.perStudentPerTerm)}{' '}
        <span className="ml-1 font-sans text-[14px] font-semibold tracking-normal opacity-60">
          {t('per pupil, a term')}
        </span>
      </p>

      <p className={cn('mt-2.5 text-[13.5px] leading-relaxed', popular ? 'text-[#161618]/60' : 'text-muted')}>
        <span className={cn('font-semibold', popular ? 'text-[#161618]/85' : 'text-secondary')}>
          {t('{amount} a term', { amount: naira(fee.amount) })}
        </span>{' '}
        {t('for {n} pupils', { n: t.num(pupils) })}
        {fee.basis === 'minimum' && covers > 0 && (
          <>{t(' — the plan minimum, which covers up to {n}', { n: t.num(covers) })}</>
        )}
      </p>

      {/*
        The button, before the list rather than after it.
        A card whose features run to six lines pushed its own call to action
        below the fold on a phone, so the one thing a reader might act on was
        the one thing they had to scroll past everything else to reach. Every
        pricing page worth copying puts it here: name, price, act, and the
        detail underneath for whoever wants it.
      */}
      <div className="mt-6">
        <button
          type="button"
          onClick={talk ? onBook : onCreate}
          className={cn(popular ? btn.red : btn.line, 'w-full')}
        >
          {talk ? t('Book a walkthrough') : t('Create your school')}
        </button>
      </div>

      <ul className={cn('mt-6 space-y-2.5 border-t pt-6', popular ? 'border-black/[0.08]' : 'border-hairline')}>
        {plan.features.map((feature) => (
          <li
            key={feature}
            className={cn('flex gap-3 text-[14.5px] leading-relaxed', popular ? 'text-[#161618]/80' : 'text-secondary')}
          >
            <span aria-hidden className="mt-[0.72em] h-[2px] w-3 shrink-0 rounded-full bg-brand-500" />
            {t(feature)}
          </li>
        ))}
      </ul>

    </article>
  );
}

/* -------------------------------------------------------- GetSchool Custom */

/**
 * The full-width card under the three plans, for schools that want their own
 * system built rather than an account on the shared app. "Talk to us" opens a
 * short form inside the card; it is filed in Owner → Enquiries as a custom
 * build, the same way partner applications are.
 */
function CustomBuildCard({ custom }: { custom: CustomBuild }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', school: '', email: '', phone: '', size: '', note: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState('');
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (state === 'sending') return;
    setError('');
    setState('sending');
    try {
      const response = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'custom',
          contactName: form.name,
          schoolName: form.school,
          role: 'GetSchool Custom',
          email: form.email,
          phone: form.phone,
          size: form.size,
          note: form.note,
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || `That did not send. Please write to ${SUPPORT_EMAIL}.`);
      }
      setState('done');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `That did not send. Please write to ${SUPPORT_EMAIL}.`);
      setState('idle');
    }
  };

  const field =
    'h-12 w-full rounded-xl border border-black/[0.08] bg-white px-4 text-[15.5px] text-[#161618] outline-none transition-colors placeholder:text-[#161618]/35 focus:border-gold-400 focus:ring-2 focus:ring-gold-400/20';

  return (
    <div className={cn(container, 'mt-6')}>
      <article
        id="custom"
        className="relative isolate scroll-mt-24 overflow-hidden rounded-2xl bg-[#f3f4f6] p-6 ring-1 ring-inset ring-gold-400/35 shadow-[0_40px_100px_-50px_rgba(214,160,18,0.5)] sm:p-8"
      >
        <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-gold-300 via-gold-500 to-gold-300" />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 -z-10 h-72 w-72 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(214,160,18,0.16), transparent 70%)' }}
        />

        <div className="grid gap-8 lg:grid-cols-[1.25fr_0.75fr] lg:items-center lg:gap-12">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-gold-400/15 px-3 py-1 text-[11.5px] font-bold uppercase tracking-[0.1em] text-gold-700">
              <Code2 size={13} aria-hidden /> {t('Built for you')}
            </p>
            <h2 className="mt-4 font-display text-[1.8rem] font-extrabold leading-[1.05] tracking-[-0.025em] text-[#161618] sm:text-[2.2rem]">
              {t(custom.name)}
              <Stop />
            </h2>
            {custom.tagline && <p className="mt-2 max-w-[38rem] text-[15.5px] leading-[1.6] text-[#161618]/70">{t(custom.tagline)}</p>}
            {custom.points.length > 0 && (
              <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
                {custom.points.filter((p) => p.trim()).map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-[14.5px] leading-snug text-[#161618]/85">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gold-400/20 text-gold-700">
                      <Check size={12} strokeWidth={3} aria-hidden />
                    </span>
                    {t(point)}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl bg-white p-5 ring-1 ring-inset ring-black/[0.07] sm:p-6 lg:text-center">
            <p className="font-display text-[1.6rem] font-extrabold leading-tight tracking-[-0.03em] text-[#161618]">
              {t(custom.priceLine)}
            </p>
            <p className="mt-1.5 text-[13.5px] text-[#161618]/55">{t('Quoted after we understand what you need.')}</p>
            {!open && state !== 'done' && (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className={cn(btn.ink, 'mt-5 w-full')}
              >
                {t('Talk to us')} <ArrowRight size={16} aria-hidden />
              </button>
            )}
          </div>
        </div>

        {/* The short request, inside the card. */}
        {state === 'done' ? (
          <div className="mt-6 flex items-center gap-3 rounded-xl bg-gold-400/10 px-4 py-3.5 text-[14.5px] text-[#161618] ring-1 ring-inset ring-gold-400/30 animate-fade-up">
            <Check size={18} className="shrink-0 text-gold-700" aria-hidden />
            {form.name
              ? t('Thank you, {name}. We will call {phone} within two working days.', { name: form.name.split(' ')[0], phone: form.phone })
              : t('Thank you. We will call {phone} within two working days.', { phone: form.phone })}
          </div>
        ) : (
          open && (
            <form onSubmit={(event) => void send(event)} className="mt-6 grid gap-3 border-t border-black/[0.08] pt-6 sm:grid-cols-2 lg:grid-cols-3 animate-fade-up">
              <input required minLength={2} value={form.name} onChange={set('name')} placeholder={t('Your name')} aria-label={t('Your name')} autoComplete="name" className={field} />
              <input required minLength={2} value={form.school} onChange={set('school')} placeholder={t('School or group name')} aria-label={t('School or group name')} autoComplete="organization" className={field} />
              <input value={form.size} onChange={set('size')} placeholder={t('Students (roughly)')} aria-label={t('Students, roughly')} inputMode="numeric" className={field} />
              <input required type="email" value={form.email} onChange={set('email')} placeholder={t('Email')} aria-label={t('Email')} autoComplete="email" className={field} />
              <input required type="tel" value={form.phone} onChange={set('phone')} placeholder={t('Phone or WhatsApp')} aria-label={t('Phone or WhatsApp')} autoComplete="tel" className={field} />
              <input value={form.note} onChange={set('note')} placeholder={t('What do you want built? (optional)')} aria-label={t('What do you want built')} className={cn(field, 'sm:col-span-2 lg:col-span-1')} />
              {error && <p className="text-[13.5px] font-medium text-brand-700 sm:col-span-2 lg:col-span-3">{error}</p>}
              <div className="flex gap-3 sm:col-span-2 lg:col-span-3">
                <button type="submit" disabled={state === 'sending'} className={cn(btn.red, 'flex-1 disabled:opacity-60 sm:flex-none')}>
                  {state === 'sending' ? t('Sending…') : t('Send enquiry')}
                </button>
                <button type="button" onClick={() => setOpen(false)} className={btn.line} aria-label={t('Close the form')}>
                  <X size={16} aria-hidden />
                </button>
              </div>
            </form>
          )
        )}
      </article>
    </div>
  );
}
