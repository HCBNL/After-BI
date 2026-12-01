/**
 * Field staff home — the same home as the owner's and the schools':
 * the brand panel with the greeting and the tiles, the page rising over it on
 * a curve, and under the curve a small look at what matters today: salary
 * day, today's attendance and follow-ups due.
 *
 * What each tool does is explained behind the (i) on its own screen, not
 * here — the tiles are a launcher, like every other home in GetSchool.
 */

import { GuideButton } from '@/components/guide/PageGuide';
import { useT } from '@/lib/i18n';
import { EduArt } from '@/components/marketing/contoric';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, Camera, CheckCircle2, Clock3 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { FIELD_NAV, FIELD_ROOT } from '@/components/layout/FieldShell';
import { Squares } from '@/components/home/HomeArt';
import { IconArt } from '@/components/ui/IconArt';
import { greeting } from '@/components/home/HomeHero';
import { Avatar } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { cn } from '@/lib/cn';
import { splitAttendance, getAttendance, getHrSettings, getMyHr, listAttendance, listHolidays, naira, timeOf } from '@/lib/hr';
import { computePay, currentPeriod, iso, prettyIso, workingDays } from '@/lib/payroll';
import { listProspects } from '@/lib/crm';
import type { UserProfile } from '@/types';
import { useBootDone } from '@/lib/boot';

const TILES = FIELD_NAV.filter((i) => i.group);

function todayLine(): string {
  return new Intl.DateTimeFormat('en-NG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Lagos' }).format(new Date());
}

/** Their photo. Tap it to change the photo, the name, the colour or the theme. */
function Photo({ user, size }: { user: UserProfile; size: 'hero' | 'desk' }) {
  const t = useT();
  return (
    <Link
      to={`${FIELD_ROOT}/profile`}
      aria-label={t('Your profile — change your photo and name')}
      title={t('Change your photo and name')}
      className="group relative shrink-0 rounded-full"
    >
      <Avatar name={`${user.firstName} ${user.lastName}`} src={user.photoURL} size={size} className="ring-[3px] ring-white/25 transition-[box-shadow] group-hover:ring-white/60" />
      <span
        aria-hidden
        className={cn(
          'absolute flex items-center justify-center rounded-full bg-white text-[color:var(--hero)] shadow-md ring-2 ring-[color:var(--hero)]',
          size === 'desk' ? 'bottom-0 right-0 h-7 w-7' : '-bottom-0.5 -right-0.5 h-6 w-6',
        )}
      >
        <Camera size={size === 'desk' ? 14 : 12} strokeWidth={2.4} />
      </span>
    </Link>
  );
}

/* ---------------------------------------------------------------- panels */

/** Laptop: the wide panel, as `DeskHero`. */
function DeskPanel({ user }: { user: UserProfile }) {
  const t = useT();
  const hello = useMemo(greeting, []);
  const today = useMemo(todayLine, []);
  return (
    <section className="gs-hero gs-desk relative isolate hidden overflow-hidden pb-[4.75rem] lg:block">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <Squares className="absolute -right-24 -top-28 h-[30rem] w-[30rem] rotate-[14deg] text-white/[0.045]" />
        <Squares className="absolute -bottom-28 left-[42%] h-72 w-72 -rotate-12 text-white/[0.03]" />
      </div>
      <div className="mx-auto max-w-[1440px] px-5 pt-6">
        <div className="flex items-center justify-between gap-4">
          <p className="text-[13.5px] font-medium text-white/65">{today}</p>
          <GuideButton title={t('Home')} />
        </div>
        <div className="mt-4 flex items-center gap-5">
          <Photo user={user} size="desk" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium text-white/70">{hello},</p>
            <h1 className="truncate font-display text-[34px] font-bold leading-[1.12] tracking-[-0.025em] text-white">
              {user.firstName} {user.lastName}
            </h1>
            <p className="mt-1 text-[14px] text-white/60">{t('GetSchool')}</p>
          </div>
        </div>
        {/* Eight to a row: every tile wide enough for its name on one line. */}
        <div className="mt-8 grid grid-cols-4 gap-3 xl:grid-cols-8">
          {TILES.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              title={item.label}
              className="group relative flex min-h-[110px] flex-col items-center justify-center gap-2.5 rounded-[20px] px-2 py-3 text-center transition-colors duration-200 hover:bg-white/[0.08]"
            >
              <IconArt icon={item.Icon} id={item.to} variant="color" halo={0.85} size={52} />
              <span className="max-w-full truncate whitespace-nowrap text-[13.5px] font-semibold leading-tight text-white/90">{t(item.label)}</span>
            </Link>
          ))}
        </div>
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-9 rounded-t-[36px] surface-page shadow-[0_-16px_36px_-18px_rgba(0,0,0,0.5)]"
      />
    </section>
  );
}

/** Phone: the panel, as `HomeHero` with Tiles. */
function PhonePanel({ user }: { user: UserProfile }) {
  const t = useT();
  const hello = useMemo(greeting, []);
  const today = useMemo(todayLine, []);
  return (
    <section className="gs-hero relative isolate -mx-3 -mb-3 -mt-4 overflow-hidden pb-12 sm:-mx-5 sm:-mt-6 lg:hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <Squares className="absolute -right-20 -top-14 h-72 w-72 rotate-[14deg] text-white/[0.045]" />
      </div>
      {/* The phone's status bar sits on the panel's own colour. */}
      <div aria-hidden className="app-top-inset" />
      <div className="px-5 pb-6 pt-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[12.5px] font-medium text-white/60">{today}</p>
          <GuideButton title={t('Home')} />
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Photo user={user} size="hero" />
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-medium text-white/70">{hello},</p>
            <h1 className="mt-0.5 break-words font-display text-[24px] font-bold leading-[1.15] tracking-[-0.02em] text-white">
              {user.firstName} {user.lastName}
            </h1>
          </div>
        </div>
      </div>
      <div className="px-4">
        <div className="grid grid-cols-4 gap-2.5">
          {TILES.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="relative flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-[18px] px-1 py-2 text-center transition-[background-color,transform] duration-150 hover:bg-white/[0.08] active:scale-[0.97]"
            >
              <IconArt icon={item.Icon} id={item.to} variant="color" halo={0.85} size={46} />
              <span className="line-clamp-2 text-[11px] font-semibold leading-[1.25] text-white/90">{t(item.label)}</span>
            </Link>
          ))}
        </div>
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-7 rounded-t-[28px] surface-page shadow-[0_-14px_30px_-16px_rgba(0,0,0,0.5)]"
      />
    </section>
  );
}

/* ----------------------------------------------------------- under the curve */

function SalaryGlance({ uid }: { uid: string }) {
  const t = useT();
  const today = iso(new Date());
  const { data } = useAsync(
    async () => {
      const [settings, holidays, me] = await Promise.all([getHrSettings(), listHolidays(), getMyHr(uid)]);
      const hol = new Set(holidays.map((h) => h.id));
      const rules = { ...settings, holidays: hol };
      const period = currentPeriod(today, rules);
      const att = await listAttendance(uid, period.start, period.end).catch(() => []);
      const { attended, absent } = splitAttendance(att);
      const pay = me ? computePay({ salary: me.salary, resumption: me.resumption, period, holidays: hol, attended, absent, today, autoUntil: rules.autoUntil }) : null;
      return { period, pay, wd: workingDays(period.start, period.end, hol).length };
    },
    [uid],
    { handleError: true },
  );

  const period = data?.period;

  /* No countdown: the pay date and what has been earned, on the theme colour,
     with the owner's calendar artwork. */
  return (
    <Link
      to={`${FIELD_ROOT}/hr`}
      className="gs-hero group relative isolate flex items-center gap-5 overflow-hidden rounded-[24px] p-5 text-white shadow-card transition-transform hover:-translate-y-0.5 sm:p-6"
    >
      <span className="flex h-[104px] w-[104px] shrink-0 items-center justify-center rounded-[20px] bg-white">
        <EduArt name="billing-calendar" className="h-[92px] w-[92px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">{t('Next salary')}</p>
        <p className="mt-1 font-display text-[1.35rem] font-extrabold leading-tight tracking-[-0.03em] sm:text-[1.6rem]">
          {period ? prettyIso(period.payDay, { weekday: 'long', day: 'numeric', month: 'long' }) : '\u2026'}
        </p>
        {data?.pay ? (
          <p className="mt-1.5 text-[13px] text-white/75">
            {t('Earned so far')} <b className="text-white">{naira(data.pay.pay)}</b> · {data.pay.worked}/{data.pay.eligible} {t('days')}
          </p>
        ) : (
          period && <p className="mt-1.5 text-[13px] text-white/75">{period.label} {t('salary')}</p>
        )}
        <span className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-bold text-white/80 group-hover:text-white">
          {t('Open HR')} <ArrowRight size={14} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

function TodayGlance({ uid }: { uid: string }) {
  const t = useT();
  const today = iso(new Date());
  const { data } = useAsync(
    async () => {
      const [att, schools] = await Promise.all([getAttendance(uid, today).catch(() => null), listProspects(uid, 150).catch(() => [])]);
      const due = schools.filter((p) => p.stage !== 'won' && p.stage !== 'lost' && p.nextDate && p.nextDate <= today).length;
      return { att, due };
    },
    [uid],
    { handleError: true },
  );
  const weekend = [0, 6].includes(new Date().getDay());
  const att = data?.att;
  const state = att ? (att.outAt ? 'done' : 'in') : 'out';

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
      <Link
        to={`${FIELD_ROOT}/hr`}
        className="flex items-center gap-4 rounded-[20px] border border-hairline surface-card p-4 shadow-card transition-transform hover:-translate-y-0.5"
      >
        <span
          className={cn(
            'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl',
            state === 'out' ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300' : 'bg-[#0ca30c]/12 text-[#0a7a0a] dark:text-[#4ec54e]',
          )}
        >
          {state === 'out' ? <Clock3 size={22} aria-hidden /> : <CheckCircle2 size={22} aria-hidden />}
        </span>
        <span className="min-w-0">
          <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('Attendance')}</span>
          <span className="block truncate text-[15px] font-bold text-primary">
            {!data ? 'Checking…' : state === 'in' ? `Clocked in at ${timeOf(att?.inAt)}` : state === 'done' ? 'Done for today' : weekend ? 'Weekend — no clock-in' : 'Not clocked in yet'}
          </span>
          {state === 'out' && !weekend && data && <span className="block text-[12.5px] font-semibold text-brand-700 dark:text-brand-300">{t('Tap to clock in')}</span>}
        </span>
      </Link>
      <Link
        to={`${FIELD_ROOT}/crm`}
        className="flex items-center gap-4 rounded-[20px] border border-hairline surface-card p-4 shadow-card transition-transform hover:-translate-y-0.5"
      >
        <span
          className={cn(
            'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl',
            data?.due ? 'bg-[#fab219]/15 text-[#8a6100] dark:text-[#fab219]' : 'bg-[#2a78d6]/10 text-[#1c5cab] dark:text-[#7cb1f0]',
          )}
        >
          <CalendarClock size={22} aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('Follow-ups')}</span>
          <span className="block truncate text-[15px] font-bold text-primary">
            {!data ? 'Checking…' : data.due ? `${data.due} school${data.due === 1 ? '' : 's'} to revisit` : 'None due today'}
          </span>
        </span>
      </Link>
    </div>
  );
}

export default function FieldHome() {
  const { user } = useAuth();
  useBootDone(Boolean(user));
  if (!user) return null;
  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <PhonePanel user={user} />
      <DeskPanel user={user} />
      <div className="grid gap-4 lg:-mt-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <SalaryGlance uid={user.id} />
        <TodayGlance uid={user.id} />
      </div>
    </div>
  );
}
