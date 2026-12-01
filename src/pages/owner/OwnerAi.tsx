/**
 * The AI meter, from the platform side.
 *
 * WHAT THIS ANSWERS, AND WHY IT HAD TO BE WRITTEN DOWN
 *
 * "How do the credits actually work, and what are my total limits?" Until this
 * screen the answer lived in three places, none of them visible: a constant in
 * `api/lesson-note.ts`, a field on each school's tenant record, and an
 * environment variable in Vercel. An allowance nobody can see is
 * indistinguishable from an arbitrary refusal at the moment it runs out — which
 * is the exact complaint the field report made about the competition.
 *
 * THE THREE CEILINGS, ALL REAL, ALL CHECKED AT ONCE
 *
 * Every generation passes through `spend()` in `api/lesson-note.ts`, inside one
 * Firestore transaction. It refuses if ANY of these is hit:
 *
 *   1. The school's balance — `aiCredits` on its tenant record. Set here. A
 *      school with no value at all is unmetered rather than blocked, so an
 *      existing school did not stop working the day metering shipped.
 *   2. A per-teacher daily cap — `AI_DAILY_LIMIT`, 20 by default. This is the
 *      one that stops a single teacher, or a stolen token, running up a bill
 *      overnight. The day is kept in UTC, so it turns over at 1am Nigerian time.
 *   3. A per-school monthly cap — `AI_MONTHLY_LIMIT`, 1500 by default. The
 *      backstop for the whole tenant regardless of what was topped up.
 *
 * 2 and 3 are environment variables on Vercel, not fields in the database, and
 * that is deliberate: they are the platform's own safety rail against a runaway
 * bill, and a rail that a screen can move is not a rail. They are shown here as
 * facts, not as inputs.
 *
 * ONE CREDIT IS ONE GENERATION
 *
 * Not one token, not one note. A class note is one, a test paper is another,
 * and the short "what will you cover" draft the wizard offers is a third —
 * each is a separate press of a button and a separate call to the model. A
 * regeneration costs one too: the teacher got a second draft, and the platform
 * paid for it.
 */

import { useT } from '@/lib/i18n';
import { Hint, HintFooter } from '@/components/ui/Hint';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Info, Sparkles, TriangleAlert } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, Card, CardHeader } from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { listSchools } from '@/lib/db';
import { cn } from '@/lib/cn';

/*
 * The defaults in `api/lesson-note.ts`. Repeated rather than imported because
 * that file is a Vercel serverless function built in its own pass and importing
 * from it would pull `firebase-admin` into the browser bundle. The comment is
 * the contract; if the Vercel variables are changed, change these too.
 */
const DAILY_PER_TEACHER = 20;
const MONTHLY_PER_SCHOOL = 1500;

/** Roughly what one draft costs the platform, at Haiku prices. Deliberately generous. */
const NAIRA_PER_DRAFT = 1.2;

export default function OwnerAi() {
  const t = useT();
  const { data, loading } = useAsync(() => listSchools(), []);

  const rows = useMemo(
    () =>
      [...(data ?? [])]
        .map((school) => ({
          school,
          left: school.aiCredits ?? null,
          allowance: school.aiCreditsPerPeriod ?? 0,
        }))
        .sort((a, b) => (a.left ?? Infinity) - (b.left ?? Infinity)),
    [data],
  );

  const totals = useMemo(() => {
    const metered = rows.filter((r) => r.left !== null);
    return {
      schools: rows.length,
      metered: metered.length,
      unmetered: rows.length - metered.length,
      left: metered.reduce((sum, r) => sum + (r.left ?? 0), 0),
      granted: rows.reduce((sum, r) => sum + r.allowance, 0),
      /*
       * The worst case the platform is exposed to, ignoring balances entirely:
       * every school hitting its monthly cap. This is the number that answers
       * "what could this cost me if everything went wrong at once".
       */
      ceiling: rows.length * MONTHLY_PER_SCHOOL,
    };
  }, [rows]);

  if (loading && !data) {
    return (
      <>
        <PageHeader title={t('GetSchool AI')} />
        <Loading label={t('Reading the meters')} rows={3} />
      </>
    );
  }

  return (
    <>
      <PageHeader title={t('GetSchool AI')} />

      {/* ------------------------------------------------------ the totals */}
      <Card className="mb-5">
        <div className="grid gap-5 sm:grid-cols-4">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('Left, all schools')}<Hint label={t('About Left, all schools')}><>{t('Across the')} {totals.metered} {t('school')}{totals.metered === 1 ? '' : 's'} that have a balance.</></Hint></p>
            <p className="mt-1 text-[26px] font-bold leading-none text-primary">
              {totals.left.toLocaleString('en-NG')}
            </p>
            
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('Granted')}<Hint label={t('About Granted')}><>{t('The allowance you have handed out for the period.')}</></Hint></p>
            <p className="mt-1 text-[26px] font-bold leading-none text-primary">
              {totals.granted.toLocaleString('en-NG')}
            </p>
            
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('Hard ceiling')}<Hint label={t('About Hard ceiling')}><>{MONTHLY_PER_SCHOOL.toLocaleString('en-NG')} {t('a month ×')} {totals.schools} {t('school')}
              {totals.schools === 1 ? '' : 's'}{t(', whatever their balances say.')}</></Hint></p>
            <p className="mt-1 text-[26px] font-bold leading-none text-primary">
              {totals.ceiling.toLocaleString('en-NG')}
            </p>
            
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('Worst month')}<Hint label={t('About Worst month')}><>{t('If every school hit its cap, at about ₦')}{NAIRA_PER_DRAFT} a draft.</></Hint></p>
            <p className="mt-1 text-[26px] font-bold leading-none text-primary">
              ₦{Math.round(totals.ceiling * NAIRA_PER_DRAFT).toLocaleString('en-NG')}
            </p>
            
          </div>
        </div>

        {totals.unmetered > 0 && (
          <p className="mt-5 flex items-start gap-2 rounded-xl bg-gold-100 px-3.5 py-3 text-[13px] leading-relaxed text-gold-900 dark:bg-gold-900/30 dark:text-gold-200">
            <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
            <span>
              {totals.unmetered} {t('school')}{totals.unmetered === 1 ? ' has' : 's have'} no balance set and
              {totals.unmetered === 1 ? ' is' : ' are'} {t('drafting unmetered — capped only by the')}{' '}
              {MONTHLY_PER_SCHOOL.toLocaleString('en-NG')} {t('a month above. Set an allowance on')}{' '}
              <Link to="/portal/owner/schools" className="font-semibold underline">the school</Link> to
              bring {totals.unmetered === 1 ? 'it' : 'them'} inside the meter.
            </span>
          </p>
        )}
      </Card>

      {/* ------------------------------------------------- how it works */}
      <Card className="mb-5">
        <CardHeader
          icon={<Info size={17} />}
          title={t('How a credit is spent')}
          subtitle={t('Every generation goes through one transaction that checks all three of these before it spends anything.')}
        />

        <ol className="space-y-3">
          {[
            {
              n: '1',
              head: 'One credit, one generation',
              body: t('A class note is one. A test paper is another. The short draft of \u201cwhat will you cover\u201d is a third. A regeneration is one more — the teacher got a second draft and it was paid for. Length makes no difference: a two-page note and a ten-page one both cost exactly one.'),
            },
            {
              n: '2',
              head: `${DAILY_PER_TEACHER} a day, per teacher`,
              /*
                "Midnight" was wrong and would have produced a support call.
                The day key is `new Date().toISOString().slice(0,10)` — UTC —
                and Nigeria is UTC+1 all year with no daylight saving, so the
                count actually turns over at 1am here, not at midnight.
              */
              body: t(`The cap that matters most, because it is the one that stops a single account — or a stolen token — running up a bill overnight. The count turns over at 1am Nigerian time, since the day is kept in UTC. A teacher who needs a twenty-first draft in one day is not being throttled by their school's balance; they have hit the platform's own rail.`),
            },
            {
              n: '3',
              head: `${MONTHLY_PER_SCHOOL.toLocaleString('en-NG')} a month, per school`,
              body: t('The backstop for a whole school, regardless of how many credits you have granted it. Topping a school up past this does nothing until the next month.'),
            },
            {
              n: '4',
              head: 'The balance you set',
              body: t('What you grant on the school record, decremented inside the same transaction that authorises the call — so the number an administrator sees is the real remaining allowance, not an estimate counted up afterwards. A school with no balance set at all is unmetered rather than blocked.'),
            },
          ].map((step) => (
            <li key={step.n} className="flex gap-3.5">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[12px] font-bold text-brand-900 dark:bg-brand-500/15 dark:text-brand-200">
                {step.n}
              </span>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[14px] font-bold text-primary">
                  {step.head}
                  <Hint label={`About ${step.head}`}>{step.body}</Hint>
                </p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      {/* ------------------------------------------------ the worked sum */}
      <Card className="mb-5">
        <CardHeader
          icon={<Sparkles size={17} />}
          title={t('How long does an allowance last?')}
          subtitle={
            <>
          {t('The working assumption is')} <strong className="text-primary">{t('one draft per subject, per week')}</strong> {t('— which is what a scheme of work actually asks for. So a teacher taking three subjects spends three credits a week, and a staff of eight taking three each spends twenty-four. A Nigerian term is thirteen weeks.')}
            </>
          }
        />

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-hairline text-[11px] font-bold uppercase tracking-wide text-muted">
                <th className="py-2 pr-4">{t('Credits')}</th>
                <th className="py-2 pr-4">{t('One teacher, one subject')}</th>
                <th className="py-2 pr-4">{t('One teacher, three subjects')}</th>
                <th className="py-2">{t('Eight teachers, three each')}</th>
              </tr>
            </thead>
            <tbody>
              {[20, 150, 600, 2000].map((credits) => (
                <tr key={credits} className="border-b border-hairline last:border-0">
                  <td className="py-2.5 pr-4 font-bold tabular-nums text-primary">
                    {credits.toLocaleString('en-NG')}
                  </td>
                  <td className="py-2.5 pr-4 text-secondary">{lasts(credits, 1)}</td>
                  <td className="py-2.5 pr-4 text-secondary">{lasts(credits, 3)}</td>
                  <td className="py-2.5 text-secondary">{lasts(credits, 24)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <HintFooter label={t('How to read this table')}>
          {t('Read the last column, because that is a real school. Twenty credits is')}{' '}
          <strong className="text-primary">under a week</strong> {t('for a staff of eight — a demonstration, not a term. A hundred and fifty is half a term.')}{' '}
          <strong className="text-primary">{t('Six hundred')}</strong> {t('is the number that carries eight teachers through a full term with room to redraft, which is why the School plan grants it. At roughly ₦')}{NAIRA_PER_DRAFT} {t('a draft it costs the platform about ₦')}
          {Math.round(600 * NAIRA_PER_DRAFT).toLocaleString('en-NG')} {t('a term — a rounding error against the subscription, which is the whole reason it is included rather than sold.')}
        </HintFooter>
      </Card>

      {/* --------------------------------------------------- per school */}
      <h2 className="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
        {t('Where each school stands')}
      </h2>
      <Card className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-hairline text-[11px] font-bold uppercase tracking-wide text-muted">
                <th className="px-4 py-3">{t('School')}</th>
                <th className="px-4 py-3 text-right">{t('Left')}</th>
                <th className="px-4 py-3 text-right">{t('Granted')}</th>
                <th className="px-4 py-3">{t('Used')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ school, left, allowance }) => {
                const used = left === null ? 0 : Math.max(0, allowance - left);
                const pct = allowance > 0 ? Math.min(100, (used / allowance) * 100) : 0;
                const low = left !== null && allowance > 0 && left / allowance < 0.15;

                return (
                  <tr key={school.id} className="border-b border-hairline last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-primary">{school.name}</p>
                      <p className="text-[11.5px] capitalize text-muted">{school.status}</p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {left === null ? (
                        <Badge tone="neutral">{t('Unmetered')}</Badge>
                      ) : (
                        <span className={cn('font-bold tabular-nums', low ? 'text-[#8a5a00] dark:text-gold-300' : 'text-primary')}>
                          {left.toLocaleString('en-NG')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-secondary">
                      {allowance ? allowance.toLocaleString('en-NG') : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-1.5 w-full min-w-[6rem] overflow-hidden rounded-full bg-[var(--surface-sunken)]">
                        <div
                          className={cn('h-full rounded-full', low ? 'bg-gold-500' : 'bg-brand-700 dark:bg-brand-500')}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-[13.5px] text-muted">
                    {t('No schools yet.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

/** A Nigerian term. Three of them make a session. */
const WEEKS_IN_TERM = 13;

/**
 * How long `credits` lasts at `perWeek` drafts a week, in words.
 *
 * WHY IT IS PHRASED IN TERMS AND NOT IN WEEKS PAST THE FIRST ONE
 *
 * The first version of this returned raw weeks and then converted anything
 * over thirteen into terms and sessions, and it produced "4 sessions" for a
 * hundred and fifty credits — arithmetically true for one teacher taking one
 * subject, and useless, because nobody buys credits for one teacher taking one
 * subject and nobody plans four sessions ahead. Worse, the paragraph under the
 * table had been written against a different assumption and said "a fortnight"
 * where the table said "1.5 terms". A screen that contradicts itself about the
 * one number it exists to explain is worse than no screen.
 *
 * So: weeks up to a term, terms up to a session, and "more than a session"
 * after that. The reader's own horizon is a term; anything past two of them is
 * the same answer — plenty.
 */
function lasts(credits: number, perWeek: number): string {
  const weeks = credits / perWeek;
  if (weeks < 1) return 'under a week';
  if (weeks < WEEKS_IN_TERM) {
    const w = Math.floor(weeks);
    return `${w} week${w === 1 ? '' : 's'}`;
  }
  const terms = weeks / WEEKS_IN_TERM;
  if (terms < 1.15) return 'a full term';
  if (terms < 3) return `${terms.toFixed(1)} terms`;
  return 'more than a session';
}
