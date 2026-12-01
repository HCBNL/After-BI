/**
 * HR for field staff: the next salary day, clock in / clock out,
 * this month's attendance and what it has earned so far.
 *
 * The owner's version is `OwnerHr.tsx`. Rules and arithmetic: `src/lib/hr.ts`
 * and `src/lib/payroll.ts`.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Banknote, CalendarCheck2, Hourglass, Info, RotateCcw, TrendingUp, XCircle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Badge, Button, Card, Field, Modal, Textarea, useToast } from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { getHrSettings, getMyHr, listAttendance, listHolidays, listMyReissues, naira, splitAttendance, nairaPrecise, requestReissue, type Reissue } from '@/lib/hr';
import { computePay, currentPeriod, iso, ordinal, prettyIso, workingDays } from '@/lib/payroll';
import { AttendanceStrip, ClockCard, CountUp, PayCycle, PeriodNote } from './HrParts';

export default function HrPage() {
  const t = useT();
  const { user } = useAuth();
  const uid = user?.id ?? '';
  const name = user ? `${user.firstName} ${user.lastName}`.trim() : '';
  const today = iso(new Date());
  const [tick, setTick] = useState(0);
  const [asking, setAsking] = useState<string | null>(null);

  const base = useAsync(
    async () => {
      const [settings, holidays, me] = await Promise.all([getHrSettings(), listHolidays(), getMyHr(uid)]);
      return { settings, holidays, me };
    },
    [uid],
    { handleError: true },
  );

  const holidaySet = useMemo(() => new Set((base.data?.holidays ?? []).map((h) => h.id)), [base.data]);
  const rules = useMemo(() => (base.data ? { ...base.data.settings, holidays: holidaySet } : null), [base.data, holidaySet]);
  const period = useMemo(() => (rules ? currentPeriod(today, rules) : null), [rules, today]);

  const reissues = useAsync(
    () => (period ? listMyReissues(uid, period.start, period.end) : Promise.resolve([] as Reissue[])),
    [uid, period?.start, period?.end, tick],
    { handleError: true },
  );

  const att = useAsync(
    () => (period ? listAttendance(uid, period.start, period.end) : Promise.resolve([])),
    [uid, period?.start, period?.end, tick],
    { handleError: true },
  );

  if (base.error) {
    return (
      <>
        <PageHeader title="HR" />
        <Alert tone="critical" title={t('Could not load HR')}>
          {base.error.message}
        </Alert>
      </>
    );
  }
  if (!base.data || !period) return <Loading label={t('Opening HR')} />;

  const me = base.data.me;
  const { attended, absent, reissued } = splitAttendance(att.data ?? []);
  const requests = new Map((reissues.data ?? []).map((r) => [r.date, r.status]));
  const holidayToday = base.data.holidays.find((h) => h.id === today)?.name;
  const pay = me
    ? computePay({ salary: me.salary, resumption: me.resumption, period, holidays: holidaySet, attended, today, autoUntil: rules?.autoUntil, absent })
    : null;
  const ahead = me
    ? workingDays(period.start, period.end, holidaySet).filter((d) => d > today && d >= (me.resumption || '') && !absent.has(d) && !(rules?.autoUntil && d <= rules.autoUntil)).length
    : 0;
  const upcomingHolidays = base.data.holidays
    .filter((h) => h.id >= today)
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, 4);

  return (
    <div className="space-y-5">
      <PageHeader
        title="HR"
        description={`Your salary day, your clock-in, and what this month has earned so far. Each month covers the ${ordinal(base.data.settings.cycleStart)} of last month to the ${ordinal(base.data.settings.cycleStart - 1)} of this month, Monday to Friday only. Salary is paid on the ${ordinal(base.data.settings.payDay)}, or the working day before if that is a weekend or holiday.`}
      />

      <PayCycle period={period} holidays={holidaySet} today={today} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <ClockCard uid={uid} name={name} today={today} holidayName={holidayToday} onChanged={() => setTick((n) => n + 1)} />

        <section className="rounded-[24px] border border-hairline surface-card p-5 shadow-card sm:p-6">
          <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.1em] text-muted">
            <Banknote size={14} aria-hidden /> {t('Earned so far ·')} {period.label}
          </p>
          {!me ? (
            <Alert tone="info" className="mt-4" title={t('Salary not set up yet')} icon={<Info size={16} />}>
              {t('Your salary has not been set up yet. Your clock-ins still count — the office will add your salary and resumption date.')}
            </Alert>
          ) : (
            <>
              <p className="mt-3 font-display text-[2.6rem] font-extrabold leading-none tracking-[-0.025em] text-primary tabular sm:text-[3.2rem]">
                <CountUp value={pay!.pay} format={naira} />
              </p>
              <p className="mt-1.5 text-[13px] text-secondary">
                {t('of')} {naira(me.salary)} {t('monthly ·')} {pay!.worked} {t('of')} {pay!.eligible} working days
              </p>
              <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-[var(--surface-sunken)]">
                <div
                  className="gs-theme h-full rounded-full transition-[width] duration-1000"
                  style={{ width: `${me.salary ? Math.min(100, (pay!.pay / me.salary) * 100) : 0}%` }}
                />
              </div>
              <div className="mt-5 grid grid-cols-3 gap-2.5">
                <Stat label={t('Daily rate')} value={nairaPrecise(pay!.daily)} />
                <Stat label={t('Working days')} value={String(pay!.workingDays)} />
                <Stat label={t('Missed')} value={String(pay!.missed)} tone={pay!.missed ? 'bad' : undefined} />
              </div>
              {ahead > 0 && (
                <p className="mt-4 flex items-start gap-2 rounded-2xl surface-sunken px-3.5 py-3 text-[13px] text-secondary">
                  <TrendingUp size={16} className="gs-theme-text mt-0.5 shrink-0" aria-hidden />
                  <span>
                    {t('Clock in on the')} {ahead} {t('working')} {ahead === 1 ? 'day' : 'days'} left and this month pays{' '}
                    <b className="text-primary">{naira(pay!.pay + pay!.daily * ahead)}</b>.
                  </span>
                </p>
              )}
            </>
          )}
        </section>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[15px] font-bold text-primary">
            <CalendarCheck2 size={17} aria-hidden /> {t('This pay period')}
          </p>
          <PeriodNote period={period} />
        </div>
        {att.data ? (
          <AttendanceStrip
            period={period}
            today={today}
            holidays={holidaySet}
            attended={attended}
            resumption={me?.resumption}
            autoUntil={rules?.autoUntil}
            reissued={reissued}
            requests={requests}
            absent={absent}
            onRequest={setAsking}
          />
        ) : (
          <Loading label={t('Fetching your days')} compact />
        )}
        {(reissues.data ?? []).length > 0 && (
          <div className="mt-5 border-t border-hairline pt-4">
            <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-muted">{t('Your reissue requests')}</p>
            <ul className="space-y-2">
              {[...(reissues.data ?? [])]
                .sort((a, b) => b.day - a.day)
                .map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-3 rounded-2xl surface-sunken px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-bold text-primary">{prettyIso(r.date, { weekday: 'long', day: 'numeric', month: 'short' })}</p>
                      {r.reason && <p className="mt-0.5 text-[12.5px] text-secondary">{r.reason}</p>}
                    </div>
                    <Badge
                      tone={r.status === 'approved' ? 'info' : r.status === 'declined' ? 'critical' : 'warning'}
                      icon={r.status === 'approved' ? <RotateCcw size={11} /> : r.status === 'declined' ? <XCircle size={11} /> : <Hourglass size={11} />}
                    >
                      {r.status === 'approved' ? 'Reissued' : r.status === 'declined' ? 'Declined' : 'Waiting'}
                    </Badge>
                  </li>
                ))}
            </ul>
          </div>
        )}
        {upcomingHolidays.length > 0 && (
          <div className="mt-5 border-t border-hairline pt-4">
            <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-muted">{t('Coming holidays')}</p>
            <ul className="flex flex-wrap gap-2">
              {upcomingHolidays.map((h) => (
                <li key={h.id} className="rounded-full surface-sunken px-3 py-1 text-[12.5px] font-semibold text-secondary">
                  {h.name} · {prettyIso(h.id)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <ReissueDialog
        date={asking}
        uid={uid}
        name={name}
        declined={asking ? requests.get(asking) === 'declined' : false}
        onClose={() => setAsking(null)}
        onSent={() => {
          setAsking(null);
          setTick((n) => n + 1);
        }}
      />
    </div>
  );
}

function ReissueDialog({
  date,
  uid,
  name,
  declined,
  onClose,
  onSent,
}: {
  date: string | null;
  uid: string;
  name: string;
  declined: boolean;
  onClose: () => void;
  onSent: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  if (!date) return null;
  const send = async () => {
    setBusy(true);
    try {
      await requestReissue(uid, name, date, reason);
      toast.success(t('Reissue requested'), t('The office will review it. The day turns blue once approved.'));
      setReason('');
      onSent();
    } catch (err) {
      toast.error(t('Could not send it'), err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={t('Request a reissue')}
      description={prettyIso(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button icon={<RotateCcw size={15} />} loading={busy} onClick={() => void send()}>
            {t('Send request')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-[13.5px] leading-relaxed text-secondary">
          {t('Worked this day but it shows as absent? Ask for it to be counted. Once the office approves, the day turns blue with the reissue mark and is paid.')}
        </p>
        {declined && <Alert tone="warning">{t('Your last request for this day was declined. You can ask again.')}</Alert>}
        <Field label={t('Comment (optional)')}>
          <Textarea
            rows={3}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('I forgot to clock in — I was at Royal Kids Academy from 9am.')}
          />
        </Field>
      </div>
    </Modal>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'bad' }) {
  return (
    <div className="rounded-2xl surface-sunken px-3 py-2.5">
      <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">{label}</p>
      <p className={`mt-0.5 whitespace-nowrap text-[13px] font-bold tabular sm:text-[15px] ${tone === 'bad' ? 'text-status-critical' : 'text-primary'}`}>
        {value}
      </p>
    </div>
  );
}
