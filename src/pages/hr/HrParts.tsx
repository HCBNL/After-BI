/**
 * HR pieces shared by the staff screen and the owner's: the salary
 * card, clock in and out, the attendance strip and a counting number.
 */

import { useT } from '@/lib/i18n';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Ban, CalendarDays, Check, Clock3, Hourglass, LogIn, LogOut, PartyPopper, RotateCcw } from 'lucide-react';
import { Button, useToast } from '@/components/ui';
import { Art } from '@/components/marketing/art';
import { EduArt } from '@/components/marketing/contoric';
import { cn } from '@/lib/cn';
import { fromIso, isWeekendIso, prettyIso, workingDays, daysBetween, type PayPeriod } from '@/lib/payroll';
import { clockIn, clockOut, getAttendance, hoursBetween, timeOf, type Attendance } from '@/lib/hr';

/* ------------------------------------------------------------------ time */


/** A number that counts up to its value when it first appears or changes. */
export function CountUp({ value, format, duration = 1100 }: { value: number; format: (n: number) => string; duration?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const begin = from.current;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      const v = begin + (value - begin) * eased;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{format(shown)}</>;
}

/* --------------------------------------------------------------- salary */

/**
 * The salary card. Calm on purpose: no ticking timer, no countdown. The pay
 * date, the period it covers and a slim bar of working days, on the theme
 * colour (`gs-hero`) with the owner's calendar artwork beside it, the way
 * AfterBI draws it. A salary is counted in days, not seconds.
 */
export function PayCountdown({
  period,
  holidays,
  today,
  footer,
}: {
  period: PayPeriod;
  holidays: Set<string>;
  today: string;
  footer?: ReactNode;
}) {
  const t = useT();
  const isPayday = today === period.payDay;
  const wd = workingDays(period.start, period.end, holidays);
  const done = Math.min(wd.filter((x) => x <= today).length, wd.length);

  return (
    <section className="gs-hero relative isolate overflow-hidden rounded-[26px] p-5 text-white shadow-card sm:p-6">
      <Art name="fourfold" speed={0.4} className="pointer-events-none absolute -bottom-24 -right-20 -z-10 h-60 w-60 opacity-80" />

      <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-5 md:grid-cols-[auto_minmax(0,1fr)] md:gap-7">
        <div className="hidden h-36 w-36 shrink-0 items-center justify-center rounded-[22px] bg-white md:flex">
          <EduArt name="billing-calendar" className="h-32 w-32" eager />
        </div>

        <div className="hr-rise min-w-0">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em]">
            {isPayday ? <PartyPopper size={12} aria-hidden /> : <CalendarDays size={12} aria-hidden />}
            {isPayday ? t('Salary day') : t('Next salary')}
          </p>
          <h2 className="mt-2.5 font-display text-[1.7rem] font-bold leading-tight tracking-[-0.03em] sm:text-[2.3rem]">
            {isPayday ? t('It’s salary day') : prettyIso(period.payDay, { weekday: 'long', day: 'numeric', month: 'long' })}
          </h2>
          <p className="mt-1 text-[13px] text-white/70">
            {t('{month} salary, for {from} to {to}', {
              month: period.label,
              from: prettyIso(period.start, { day: 'numeric', month: 'short' }),
              to: prettyIso(period.end, { day: 'numeric', month: 'short' }),
            })}
          </p>

          <div className="mt-4 max-w-xl">
            <div className="h-2 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-white transition-[width] duration-1000" style={{ width: `${wd.length ? (done / wd.length) * 100 : 0}%` }} />
            </div>
            <p className="mt-1.5 text-[12px] font-semibold text-white/80">{t('Working day {n} of {total}', { n: done, total: wd.length })}</p>
          </div>
          {footer && <div className="mt-4">{footer}</div>}
        </div>
      </div>
    </section>
  );
}

/** Same component under its later name, so both imports work. */
export const PayCycle = PayCountdown;

/* ----------------------------------------------------------------- clock */

/**
 * Clock in / clock out. Times are the server's, not the phone's.
 */
export function ClockCard({
  uid,
  name,
  today,
  holidayName,
  onChanged,
}: {
  uid: string;
  name: string;
  today: string;
  holidayName?: string;
  onChanged?: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const [record, setRecord] = useState<Attendance | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  const load = () =>
    void getAttendance(uid, today)
      .then(setRecord)
      .catch(() => setRecord(null));
  useEffect(load, [uid, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const weekend = isWeekendIso(today);
  const offDay = weekend || Boolean(holidayName);

  const act = async (kind: 'in' | 'out') => {
    setBusy(true);
    try {
      if (kind === 'in') await clockIn(uid, name, today);
      else await clockOut(uid, today);
      toast.success(kind === 'in' ? t('Clocked in') : t('Clocked out'), kind === 'in' ? t('Have a good day.') : t('See you tomorrow.'));
      load();
      onChanged?.();
    } catch (err) {
      toast.error(t('Could not do that'), err instanceof Error ? err.message : 'Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const state = !record ? 'out' : record.absent ? 'absent' : record.outAt || record.manual ? 'done' : 'in';

  return (
    <section className="relative overflow-hidden rounded-[24px] border border-hairline surface-card p-5 shadow-card sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.1em] text-muted">
            <Clock3 size={14} aria-hidden /> {t('Attendance')}
          </p>
          <p className="mt-0.5 text-[13px] text-secondary">{prettyIso(today, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide',
            state === 'in' || state === 'done'
              ? 'gs-theme-soft'
              : state === 'absent'
                ? 'bg-brand-600/10 text-brand-700 dark:text-brand-300'
                : 'bg-[var(--surface-sunken)] text-muted',
          )}
        >
          <span className={cn('h-1.5 w-1.5 rounded-full bg-current', state === 'in' && 'hr-blink')} />
          {state === 'in' ? t('On duty') : state === 'done' ? t('Done for today') : state === 'absent' ? t('Marked absent') : t('Not clocked in')}
        </span>
      </div>

      {/* No ticking clock: the owner's artwork, and the day's two times below. */}
      <div className="mt-4 flex h-28 items-center justify-center rounded-[20px] bg-[var(--surface-sunken)]">
        <EduArt name="team-onboarding" className="h-24 w-24" eager />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl surface-sunken px-3.5 py-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{t('In')}</p>
          <p className="mt-0.5 text-[17px] font-bold text-primary tabular">{record?.absent ? 'Absent' : record?.manual && !record.inAt ? 'Marked' : timeOf(record?.inAt)}</p>
        </div>
        <div className="rounded-2xl surface-sunken px-3.5 py-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{t('Out')}</p>
          <p className="mt-0.5 text-[17px] font-bold text-primary tabular">{timeOf(record?.outAt)}</p>
        </div>
      </div>

      <div className="mt-5">
        {record === undefined ? (
          <Button full size="lg" variant="outline" loading>
            {t('Checking')}
          </Button>
        ) : offDay && state === 'out' ? (
          <p className="rounded-2xl border border-dashed border-hairline px-4 py-3.5 text-center text-[13.5px] text-secondary">
            {holidayName ? t('{name} (a holiday).', { name: holidayName }) : t('Weekend.')} {t('No clock-in needed today.')}
          </p>
        ) : state === 'out' ? (
          <Button full size="lg" icon={<LogIn size={18} />} loading={busy} onClick={() => void act('in')}>
            {t('Clock in')}
          </Button>
        ) : state === 'in' ? (
          <Button full size="lg" icon={<LogOut size={18} />} loading={busy} onClick={() => void act('out')} variant="outline">
            {t('Clock out')}
          </Button>
        ) : state === 'absent' ? (
          <p className="rounded-2xl bg-brand-600/10 px-4 py-3.5 text-center text-[14px] font-semibold text-brand-700 dark:text-brand-300">
            {t('The office has marked you absent today. This day is not paid.')}
          </p>
        ) : (
          <p className="gs-theme-soft rounded-2xl px-4 py-3.5 text-center text-[14px] font-semibold">
            {record?.manual ? t('Marked present for today.') : t('You worked {hours} today. Well done.', { hours: hoursBetween(record?.inAt, record?.outAt) })}
          </p>
        )}
      </div>
    </section>
  );
}

/* -------------------------------------------------------- attendance strip */

export type DayState =
  | 'worked'
  | 'auto'
  | 'reissued'
  | 'pending'
  | 'off'
  | 'missed'
  | 'today'
  | 'future'
  | 'weekend'
  | 'holiday'
  | 'before';

export function dayState(
  date: string,
  opts: {
    today: string;
    holidays: Set<string>;
    attended: Set<string>;
    resumption?: string;
    autoUntil?: string;
    autoAll?: boolean;
    reissued?: Set<string>;
    requests?: Map<string, string>;
    absent?: Set<string>;
  },
): DayState {
  if (isWeekendIso(date)) return 'weekend';
  if (opts.holidays.has(date)) return 'holiday';
  if (opts.resumption && date < opts.resumption) return 'before';
  if (opts.absent?.has(date)) return 'off';
  if (opts.reissued?.has(date)) return 'reissued';
  if (opts.attended.has(date)) return 'worked';
  if (opts.autoUntil && date <= opts.autoUntil) return 'auto';
  if (opts.autoAll && date <= opts.today) return 'auto';
  if (opts.requests?.get(date) === 'pending') return 'pending';
  if (date === opts.today) return 'today';
  if (date < opts.today) return 'missed';
  return 'future';
}

const CELL: Record<DayState, string> = {
  worked: 'gs-theme border-transparent',
  auto: 'gs-theme border-transparent opacity-75',
  reissued: 'gs-theme border-transparent ring-2 ring-inset ring-white/60',
  pending: 'gs-theme-soft border-dashed border-[var(--theme-ink)]',
  off: 'bg-brand-600 text-white border-transparent',
  missed: 'border-brand-600/45 text-brand-700 dark:text-brand-300 bg-brand-600/[0.06]',
  today: 'border-brand-600 text-primary ring-2 ring-brand-600/25',
  future: 'border-hairline text-muted',
  weekend: 'border-transparent text-muted/50 opacity-45',
  holiday: 'border-dashed border-hairline bg-[var(--surface-sunken)] text-secondary',
  before: 'border-dashed border-hairline text-muted/60 opacity-60',
};

const LABEL: Record<DayState, string> = {
  worked: 'present',
  auto: 'present (before clock-in started)',
  reissued: 'present — reissued',
  pending: 'reissue requested, waiting',
  off: 'marked absent by the office — not paid',
  missed: 'absent',
  today: 'today',
  future: 'to come',
  weekend: 'weekend',
  holiday: 'holiday',
  before: 'before resumption',
};

function CellIcon({ st }: { st: DayState }) {
  const cls = 'mt-0.5 h-3 w-3 sm:h-3.5 sm:w-3.5';
  if (st === 'worked' || st === 'auto') return <Check className={cls} strokeWidth={3} aria-hidden />;
  if (st === 'reissued') return <RotateCcw className={cls} strokeWidth={3} aria-hidden />;
  if (st === 'pending') return <Hourglass className={cls} strokeWidth={2.5} aria-hidden />;
  if (st === 'off') return <Ban className={cls} strokeWidth={2.6} aria-hidden />;
  return null;
}

/**
 * The pay period as a calendar. The owner taps a day to mark it present or
 * clear it (`onToggle`); staff tap a missed day to ask for a reissue
 * (`onRequest`).
 */
export function AttendanceStrip({
  period,
  today,
  holidays,
  attended,
  resumption,
  autoUntil,
  autoAll,
  reissued,
  requests,
  absent,
  onToggle,
  onRequest,
}: {
  period: PayPeriod;
  today: string;
  holidays: Set<string>;
  attended: Set<string>;
  resumption?: string;
  autoUntil?: string;
  autoAll?: boolean;
  reissued?: Set<string>;
  requests?: Map<string, string>;
  absent?: Set<string>;
  onToggle?: (date: string, present: boolean) => void;
  onRequest?: (date: string) => void;
}) {
  const t = useT();
  const days = daysBetween(period.start, period.end);
  const any = (st: DayState) => days.some((d) => dayState(d, { today, holidays, attended, resumption, autoUntil, autoAll, reissued, requests, absent }) === st);
  return (
    <div className="max-w-[460px]">
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => (
          <span key={i} className="text-center text-[10.5px] font-bold uppercase text-muted">
            {w}
          </span>
        ))}
        {Array.from({ length: (fromIso(days[0]).getDay() + 6) % 7 }, (_, i) => (
          <span key={`pad-${i}`} />
        ))}
        {days.map((date, i) => {
          const st = dayState(date, { today, holidays, attended, resumption, autoUntil, autoAll, reissued, requests, absent });
          /* The owner may change any working day: present days (clocked, automatic or reissued) to absent, anything else to present. */
          const toggles = Boolean(onToggle) && !['weekend', 'holiday', 'before', 'future'].includes(st);
          const countsNow = st === 'worked' || st === 'auto' || st === 'reissued';
          const asks = Boolean(onRequest) && st === 'missed';
          const clickable = toggles || asks;
          return (
            <button
              key={date}
              type="button"
              disabled={!clickable}
              onClick={() => {
                if (toggles) onToggle?.(date, !countsNow);
                else if (asks) onRequest?.(date);
              }}
              title={`${prettyIso(date)} — ${LABEL[st]}${asks ? ' · tap to request a reissue' : ''}`}
              style={{ animationDelay: `${i * 18}ms` }}
              className={cn(
                'hr-rise relative flex aspect-square flex-col items-center justify-center rounded-xl border text-[12.5px] font-bold leading-none tabular transition-transform',
                CELL[st],
                clickable ? 'cursor-pointer hover:scale-105' : 'cursor-default',
                asks && 'hover:border-brand-600 hover:bg-brand-600/10',
              )}
            >
              {fromIso(date).getDate()}
              <CellIcon st={st} />
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11.5px] text-muted">
        <Legend className="gs-theme">{t('Present')}</Legend>
        {any('auto') && <Legend className="gs-theme opacity-75">{t('Counted present')}</Legend>}
        {any('reissued') && <Legend className="gs-theme ring-2 ring-inset ring-white/60">{t('Reissued')}</Legend>}
        {any('pending') && <Legend className="gs-theme-soft border border-dashed border-[var(--theme-ink)]">{t('Reissue waiting')}</Legend>}
        {any('off') && <Legend className="bg-brand-600">{t('Marked absent')}</Legend>}
        <Legend className="border border-brand-600/50 bg-brand-600/10">{t('Absent')}</Legend>
        <Legend className="border border-dashed border-hairline bg-[var(--surface-sunken)]">{t('Holiday')}</Legend>
        <Legend className="border border-hairline">{t('To come')}</Legend>
        {resumption && any('before') && <Legend className="border border-dashed border-hairline">{t('Before resumption')}</Legend>}
      </div>
      {onRequest && any('missed') && (
        <p className="mt-2.5 text-[12px] text-secondary">{t('Missed a day you worked? Tap the red day to request a reissue.')}</p>
      )}
    </div>
  );
}

function Legend({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('h-2.5 w-2.5 rounded-[4px]', className)} />
      {children}
    </span>
  );
}

export function PeriodNote({ period }: { period: PayPeriod }) {
  return (
    <p className="flex items-center gap-1.5 text-[12.5px] text-muted">
      <CalendarDays size={13} aria-hidden />
      {prettyIso(period.start, { day: 'numeric', month: 'short' })} – {prettyIso(period.end, { day: 'numeric', month: 'short', year: 'numeric' })}
    </p>
  );
}
