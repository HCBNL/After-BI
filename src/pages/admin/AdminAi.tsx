import { useMemo, type ReactNode } from 'react';
import { useT } from '@/lib/i18n';
import { ArtLoader } from '@/components/brand/Loader';
import { Link, useSearchParams } from 'react-router-dom';
import { SegmentedControl } from '@/components/ui';
import { GuideChat } from '@/pages/shared/GuidePage';
import {
  Check,
  ChevronRight,
  ClipboardCheck,
  FileQuestion,
  ListChecks,
  NotebookPen,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { PagePanel } from '@/components/layout/PagePanel';
import { Squares } from '@/components/home/HomeArt';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { getAiUsage, getAiUsageToday, getSchoolTenant } from '@/lib/db';
import { PORTAL_ROOT } from '@/lib/tiles';
import { cn } from '@/lib/cn';

/**
 * GetSchool AI: what the school has left, what it drafts, and who drafts.
 *
 * Laid out like the menu. The red panel carries the one number that matters —
 * credits left this month — on a frosted card, with how full the month is and
 * when it refills. Under the curve are the four things the AI writes, each a
 * clean row that opens the screen where it is done, and then who has used it.
 *
 * WHY THE BALANCE IS SPELLED OUT
 *
 * Other school apps meter AI with credits and never say how they work. This
 * screen states all of it plainly: the balance, what one draft costs, when it
 * refills, and which teachers used it. An allowance nobody can see is
 * indistinguishable from an arbitrary refusal at the moment it runs out.
 *
 * The number is authoritative, not estimated: `api/lesson-note.ts` takes a
 * credit inside the same transaction that authorises a draft.
 *
 * WHAT IT DRAFTS
 *
 * Exactly what `api/lesson-note.ts` generates: a lesson plan and a lesson note
 * (both on the Lesson notes screen, as the two tabs of one note), and a test
 * with its marking scheme (the Question bank). Each row goes to that screen.
 */

const DRAFTS = [
  { id: 'notes', label: 'Lesson notes', icon: NotebookPen, to: 'lesson-notes' },
  { id: 'plans', label: 'Lesson plans', icon: ListChecks, to: 'lesson-notes' },
  { id: 'tests', label: 'Tests and exams', icon: FileQuestion, to: 'questions' },
  { id: 'marking', label: 'Marking schemes', icon: ClipboardCheck, to: 'questions' },
] as const;

function Glass({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'relative isolate overflow-hidden rounded-[24px] border border-white/[0.14] bg-white/[0.09] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md lg:p-6',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** "Thursday, 1 October", from the subscription's renewal date. */
function refillDay(iso?: string): string | null {
  if (!iso) return null;
  const when = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(when.getTime())) return null;
  return new Intl.DateTimeFormat('en-NG', { weekday: 'long', day: 'numeric', month: 'long' }).format(when);
}

/** Two letters for a name, skipping a title such as "Mr." or "Mrs.". */
function letters(name: string): string {
  const words = name.split(/\s+/).filter((w) => w && !w.endsWith('.'));
  return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')).toUpperCase() || '?';
}

export default function AdminAi() {
  const t = useT();
  const { user } = useAuth();
  /* Two tabs on the one GetSchool AI screen: the credits it always had, and
     the guide — ask how to do anything and get step-by-step directions. */
  const [params, setParams] = useSearchParams();
  const tab: 'credits' | 'ask' = params.get('tab') === 'ask' ? 'ask' : 'credits';
  const root = user ? PORTAL_ROOT[user.role] : '/portal/admin';
  /*
   * Teachers get this same screen, with the same two tabs. The one difference
   * is the right-hand panel: Firestore lets a teacher read only their own
   * usage row, so instead of "Who has used it this month" they see their own
   * drafts today. The balance itself is on the school record, which every
   * member may read.
   */
  const teacher = user?.role === 'teacher';

  const { data, loading } = useAsync(
    async () => {
      const month = new Date().toISOString().slice(0, 7);
      if (teacher) {
        const [tenant, today] = await Promise.all([
          getSchoolTenant(),
          user ? getAiUsageToday(user.id).catch(() => null) : Promise.resolve(null),
        ]);
        return { tenant, usage: [] as { id: string; name: string; calls: number }[], month, today: today?.calls ?? 0 };
      }
      const [tenant, usage] = await Promise.all([getSchoolTenant(), getAiUsage(month)]);
      return { tenant, usage, month, today: 0 };
    },
    [teacher, user?.id],
  );

  const teachers = useMemo(
    () => [...(data?.usage ?? [])].filter((u) => u.name).sort((a, b) => b.calls - a.calls),
    [data],
  );

  const allowance = data?.tenant?.aiCreditsPerPeriod ?? 0;
  const left = data?.tenant?.aiCredits ?? 0;
  const used = Math.max(0, allowance - left);
  const low = allowance > 0 && left / allowance < 0.15;
  const share = allowance > 0 ? Math.max(0, Math.min(100, (left / allowance) * 100)) : 0;
  const refills = refillDay(data?.tenant?.renewsAt);

  return (
    <>
      <PagePanel title={t('GetSchool AI')}>
        {tab === 'credits' && (
        <div className="lg:grid lg:grid-cols-12 lg:gap-6">
          {/* ------------------------------------------------ the balance */}
          <Glass className="lg:col-span-7">
            <Squares className="pointer-events-none absolute -bottom-12 -right-10 -z-10 h-44 w-44 -rotate-12 text-white/[0.06]" />
            {loading ? (
              <div className="flex min-h-[168px] items-center justify-center" role="status" aria-label={t('Checking the balance')}>
                <ArtLoader size={20} />
              </div>
            ) : !data?.tenant || allowance === 0 ? (
              <div className="min-h-[168px]">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15" aria-hidden>
                    <Sparkles size={18} />
                  </span>
                  <p className="text-[14px] font-semibold text-white/85">{t('No monthly limit')}</p>
                </div>
                <p className="mt-3 font-display text-[26px] font-bold leading-tight">{t('Unmetered')}</p>
                <p className="mt-2 max-w-md text-[13px] leading-relaxed text-white/70">
                  {t('GetSchool AI is running without a cap for this school. An allowance on the school record limits what can be spent in a month.')}
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15" aria-hidden>
                    <Sparkles size={18} />
                  </span>
                  <p className="text-[14px] font-semibold text-white/85">{t('Credits left this month')}</p>
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-x-2.5">
                  <p className="tabular font-display text-[46px] font-bold leading-none tracking-[-0.03em]">
                    {left.toLocaleString('en-NG')}
                  </p>
                  <p className="pb-1 text-[15px] font-semibold text-white/60">{t('of')} {allowance.toLocaleString('en-NG')}</p>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/15" aria-hidden>
                  <div
                    className={cn('h-full rounded-full transition-[width] duration-700', low ? 'bg-gold-400' : 'bg-white')}
                    style={{ width: `${share}%` }}
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[12.5px] text-white/70">
                  <span>
                    {used.toLocaleString('en-NG')} {t('used so far. One credit is one draft.')}
                  </span>
                  {refills && <span className="font-semibold text-white/85">{t('Refills')} {refills}</span>}
                </div>
                {low && (
                  <p className="mt-4 flex items-start gap-2 rounded-xl bg-gold-400/15 px-3 py-2.5 text-[12.5px] leading-relaxed text-gold-100 ring-1 ring-inset ring-gold-400/30">
                    <TriangleAlert size={15} className="mt-0.5 shrink-0 text-gold-300" aria-hidden />
                    <span>{t('Running low. When credits run out, teachers can still write by hand. Only the drafting stops.')}</span>
                  </p>
                )}
              </>
            )}
          </Glass>

          {/* ------------------------------ how credits work, laptop only */}
          <Glass className="hidden lg:col-span-5 lg:block">
            <p className="text-[14px] font-semibold text-white/85">{t('How credits work')}</p>
            <ul className="mt-4 space-y-3.5">
              {[
                'One credit is one draft: a note, a plan or a test.',
                'They refill with the subscription.',
                'When they run out, teachers can still write by hand. Only the drafting stops.',
              ].map((line) => (
                <li key={line} className="flex items-start gap-3 text-[13.5px] leading-relaxed text-white/80">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15" aria-hidden>
                    <Check size={12} strokeWidth={3} />
                  </span>
                  {line}
                </li>
              ))}
            </ul>
          </Glass>
        </div>
        )}
      </PagePanel>

      <div className="mb-4 mt-2 lg:mt-0">
        <SegmentedControl
          value={tab}
          onChange={(next) => setParams(next === 'ask' ? { tab: 'ask' } : {}, { replace: true })}
          options={[
            { value: 'credits', label: t('Credits & usage') },
            { value: 'ask', label: t('Ask GetSchool AI') },
          ]}
        />
      </div>

      {tab === 'ask' ? (
        <GuideChat />
      ) : (
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        {/* ------------------------------------------------ what it drafts */}
        <section aria-labelledby="ai-drafts">
          <h2 id="ai-drafts" className="px-1 text-[16px] font-bold text-primary">
            {t('What it drafts')}
          </h2>
          <ul className="mt-2.5 overflow-hidden rounded-[22px] border border-hairline surface-card shadow-card">
            {DRAFTS.map((draft) => {
              const Icon = draft.icon;
              return (
                <li key={draft.id} className="border-b border-hairline last:border-b-0">
                  <Link
                    to={`${root}/${draft.to}`}
                    className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-[var(--surface-sunken)] active:bg-[var(--surface-sunken)]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-800 dark:bg-brand-500/15 dark:text-brand-200">
                      <Icon size={19} strokeWidth={1.9} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[16px] font-medium text-primary">{draft.label}</span>
                    <span
                      aria-hidden
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-sunken)] text-secondary"
                    >
                      <ChevronRight size={18} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ------------------------------------- a teacher's own drafts today */}
        {!loading && teacher && (
          <section aria-labelledby="ai-mine">
            <h2 id="ai-mine" className="px-1 text-[16px] font-bold text-primary">
              {t('Your drafts today')}
            </h2>
            <div className="mt-2.5 flex items-center gap-4 rounded-[22px] border border-hairline surface-card px-5 py-5 shadow-card">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-800 dark:bg-brand-500/15 dark:text-brand-200">
                <Sparkles size={20} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="tabular font-display text-[28px] font-bold leading-none text-primary">{data?.today ?? 0}</p>
                <p className="mt-1 text-[13.5px] text-muted">
                  {(data?.today ?? 0) === 1 ? 'draft' : 'drafts'} {t('so far today. Each one uses one of the school’s credits.')}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* ------------------------------------------------- who used it */}
        {!loading && !teacher && (
          <section aria-labelledby="ai-who">
            <h2 id="ai-who" className="px-1 text-[16px] font-bold text-primary">
              {t('Who has used it this month')}
            </h2>
            <div className="mt-2.5 overflow-hidden rounded-[22px] border border-hairline surface-card shadow-card">
              {teachers.length === 0 ? (
                <p className="px-5 py-8 text-center text-[13.5px] text-muted">{t('Nobody has drafted anything yet this month.')}</p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {teachers.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                      <span
                        aria-hidden
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-sunken)] text-[12.5px] font-bold text-secondary"
                      >
                        {letters(t.name)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-primary">{t.name}</span>
                      <span
                        className={cn(
                          'tabular shrink-0 rounded-full px-2.5 py-1 text-[12.5px] font-bold',
                          t.calls > 40
                            ? 'bg-gold-100 text-gold-800 dark:bg-gold-400/15 dark:text-gold-300'
                            : 'bg-[var(--surface-sunken)] text-secondary',
                        )}
                      >
                        {t.calls} {t.calls === 1 ? 'draft' : 'drafts'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
      </div>
      )}
    </>
  );
}
