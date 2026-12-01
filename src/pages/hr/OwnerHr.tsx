/**
 * Owner → HR. Set each staff member's salary and resumption date, keep the
 * holiday list, see who clocked in today, and read the payroll for any month.
 *
 * Arithmetic: `src/lib/payroll.ts`. Data and rules: `src/lib/hr.ts`.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState, type FormEvent } from 'react';
import { CalendarPlus, Check, CheckCheck, Pencil, RotateCcw, X, ChevronLeft, ChevronRight, Download, RefreshCw, Save, Trash2, Users, Wand2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Modal, Select, Switch, useToast } from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { listFieldStaff } from '@/lib/db';
import { downloadCsv } from '@/lib/download';
import { cn } from '@/lib/cn';
import {
  addHoliday,
  getHrSettings,
  hoursBetween,
  listAttendance,
  listHolidays,
  listHrStaff,
  naira,
  nairaPrecise,
  removeHoliday,
  saveHrSettings,
  saveHrStaff,
  setPresent,
  markDaysPresent,
  splitAttendance,
  listPendingReissues,
  decideReissue,
  type Reissue,
  setTimes,
  markAllPresent,
  hhmm,
  DEFAULT_SETTINGS,
  type HrSettings,
  timeOf,
  type Attendance,
  type HrStaff,
} from '@/lib/hr';
import { computePay, currentPeriod, iso, isWeekendIso, ordinal, prettyIso, shiftPeriod, workingDays, type PayPeriod } from '@/lib/payroll';
import { AttendanceStrip, CountUp, PayCycle, PeriodNote } from './HrParts';

type Tab = 'payroll' | 'reissues' | 'today' | 'staff' | 'holidays' | 'settings';

interface Person {
  uid: string;
  name: string;
  suspended: boolean;
  joined: string;
  hr: HrStaff | null;
}

export default function OwnerHr() {
  const t = useT();
  const toast = useToast();
  const today = iso(new Date());
  const [tab, setTab] = useState<Tab>('payroll');
  const [offset, setOffset] = useState(0);
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState<Person | null>(null);
  const [bulk, setBulk] = useState(false);

  const base = useAsync(
    async () => {
      const [settings, holidays, users, hr] = await Promise.all([getHrSettings(), listHolidays(), listFieldStaff(), listHrStaff()]);
      return { settings, holidays, users, hr };
    },
    [tick],
    { handleError: true },
  );

  const holidaySet = useMemo(() => new Set((base.data?.holidays ?? []).map((h) => h.id)), [base.data]);
  const rules = useMemo(() => ({ ...(base.data?.settings ?? DEFAULT_SETTINGS), holidays: holidaySet }), [base.data, holidaySet]);
  const current = useMemo(() => currentPeriod(today, rules), [today, rules]);
  const period = useMemo(() => shiftPeriod(current, offset, rules), [current, offset, rules]);

  const att = useAsync(() => listAttendance(null, period.start, period.end), [period.start, period.end, tick], { handleError: true });
  const pending = useAsync(() => listPendingReissues(), [tick], { handleError: true });
  const todayAtt = useAsync(() => listAttendance(null, today, today), [today, tick], { handleError: true });

  const people: Person[] = useMemo(() => {
    if (!base.data) return [];
    const hrBy = new Map(base.data.hr.map((h) => [h.id, h]));
    return base.data.users.map((u) => ({
      uid: u.id,
      name: `${u.firstName} ${u.lastName}`.trim(),
      suspended: u.status === 'suspended',
      /* When the account was made — the default resumption date until the owner sets one. */
      joined: (u.createdAt || '').slice(0, 10),
      hr: hrBy.get(u.id) ?? null,
    }));
  }, [base.data]);

  const byPerson = useMemo(() => {
    const m = new Map<string, Attendance[]>();
    for (const a of att.data ?? []) m.set(a.uid, [...(m.get(a.uid) ?? []), a]);
    return m;
  }, [att.data]);

  const rows = people
    .filter((p) => p.hr && p.hr.active)
    .map((p) => {
      const { attended, absent } = splitAttendance(byPerson.get(p.uid) ?? []);
      return { p, attended, r: computePay({ salary: p.hr!.salary, resumption: p.hr!.resumption, period, holidays: holidaySet, attended, absent, today, autoUntil: rules.autoUntil }) };
    });
  const total = rows.reduce((s, x) => s + x.r.pay, 0);
  const unset = people.filter((p) => !p.hr && !p.suspended);

  const exportCsv = () =>
    void downloadCsv(`getschool-payroll-${period.label.toLowerCase().replace(/\s+/g, '-')}.csv`, [
      ['GetSchool payroll', period.label, `${period.start} to ${period.end}`, `Paid ${period.payDay}`],
      [],
      ['Name', 'Monthly salary', 'Working days', 'Daily rate', 'Eligible days', 'Days worked', 'Pay'],
      ...rows.map(({ p, r }) => [p.name, p.hr!.salary, r.workingDays, r.daily, r.eligible, r.worked, r.pay]),
      [],
      ['Total', '', '', '', '', '', total],
    ]);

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
  if (!base.data) return <Loading label={t('Opening HR')} />;

  const clockedToday = new Map((todayAtt.data ?? []).map((a) => [a.uid, a]));

  const markEveryone = async () => {
    setBulk(true);
    try {
      const list = people.filter((p) => !p.suspended && p.hr?.active).map((p) => ({ uid: p.uid, name: p.name }));
      const n = await markAllPresent(list, today, new Set(clockedToday.keys()));
      toast.success(n ? `${n} marked present` : 'Everyone is already in');
      setTick((x) => x + 1);
    } catch (err) {
      toast.error(t('Could not mark them'), err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBulk(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="HR"
        description={t('Salaries, resumption dates, holidays and attendance for your staff. Pay = monthly salary ÷ working days (Mon–Fri, minus holidays) × days actually clocked in, from resumption.')}
        actions={
          <Button variant="outline" icon={<RefreshCw size={16} />} onClick={() => setTick((n) => n + 1)} loading={att.loading}>
            {t('Refresh')}
          </Button>
        }
      />

      <PayCycle
        period={current}
        holidays={holidaySet}
        today={today}
        footer={
          <p className="text-[13px] text-white/65">
            {current.label} payroll so far:{' '}
            <b className="text-white">{offset === 0 ? naira(total) : '—'}</b>
            {offset !== 0 && ' (open this month in Payroll)'} · {clockedToday.size} {t('of')} {people.filter((p) => !p.suspended).length} clocked in today
            {(pending.data?.length ?? 0) > 0 && (
              <button type="button" onClick={() => setTab('reissues')} className="ml-1 font-bold text-white underline underline-offset-2">
                · {pending.data!.length} {t('reissue')} {pending.data!.length === 1 ? 'request' : 'requests'} {t('waiting')}
              </button>
            )}
          </p>
        }
      />

      {/* One section picker, not a row of tabs (the Contoric rule). */}
      <div className="max-w-xs">
        <Select value={tab} onChange={(event) => setTab(event.target.value as Tab)} aria-label={t('Section')}>
          {[
            { id: 'payroll', label: t('Payroll') },
            { id: 'reissues', label: t('Reissues'), count: pending.data?.length ?? 0 },
            { id: 'today', label: t('Today'), count: clockedToday.size },
            { id: 'staff', label: t('Staff & salaries'), count: people.length },
            { id: 'holidays', label: t('Holidays'), count: base.data.holidays.length },
            { id: 'settings', label: t('Salary day') },
          ].map((item) => (
            <option key={item.id} value={item.id}>
              {item.count ? `${item.label} (${item.count})` : item.label}
            </option>
          ))}
        </Select>
      </div>

      {tab === 'payroll' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" aria-label={t('Previous month')} onClick={() => setOffset((n) => n - 1)}>
                <ChevronLeft size={16} />
              </Button>
              <div className="min-w-[10rem] text-center">
                <p className="text-[16px] font-bold text-primary">{period.label}</p>
                <PeriodNote period={period} />
              </div>
              <Button variant="outline" size="sm" aria-label={t('Next month')} onClick={() => setOffset((n) => n + 1)} disabled={offset >= 1}>
                <ChevronRight size={16} />
              </Button>
              {offset !== 0 && (
                <Button variant="ghost" size="sm" onClick={() => setOffset(0)}>
                  {t('This month')}
                </Button>
              )}
            </div>
            <Button variant="outline" icon={<Download size={16} />} onClick={exportCsv} disabled={!rows.length}>
              {t('Download CSV')}
            </Button>
          </div>

          {unset.length > 0 && (
            <Alert tone="warning" title={`${unset.length} staff without a salary`}>
              {unset.map((p) => p.name).join(', ')} {t('— set their salary and resumption date under Staff &amp; salaries.')}
            </Alert>
          )}

          {!att.data ? (
            <Loading label={t('Working out the payroll')} />
          ) : rows.length === 0 ? (
            <Card>
              <EmptyState icon={<Users size={22} />} title={t('Nobody on the payroll yet')} description={t('Set a salary under Staff & salaries.')} />
            </Card>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-hairline surface-card shadow-card">
              <div className="hidden grid-cols-[1.5fr_1fr_1fr_1fr_1.1fr] gap-3 border-b border-hairline surface-sunken px-4 py-2.5 text-[11.5px] font-bold uppercase tracking-wide text-muted md:grid">
                <span>{t('Staff')}</span>
                <span>{t('Salary')}</span>
                <span>{t('Days worked')}</span>
                <span>{t('Daily rate')}</span>
                <span className="text-right">{t('Pay')}</span>
              </div>
              <ul className="divide-y divide-[var(--border-hairline)]">
                {rows.map(({ p, r }) => (
                  <li key={p.uid}>
                    <button
                      type="button"
                      onClick={() => setOpen(p)}
                      className="grid w-full grid-cols-2 gap-x-3 gap-y-1 px-4 py-3.5 text-left text-[13.5px] hover:bg-[var(--surface-sunken)] md:grid-cols-[1.5fr_1fr_1fr_1fr_1.1fr] md:items-center"
                    >
                      <span className="font-bold text-primary">
                        {p.name}
                        {r.missed > 0 && <span className="ml-2 text-[11px] font-semibold text-status-critical">{r.missed} {t('missed')}</span>}
                      </span>
                      <span className="text-right font-display text-[16px] font-extrabold text-primary md:order-last">{naira(r.pay)}</span>
                      <span className="text-secondary">
                        <span className="md:hidden">{t('Salary')} </span>
                        {naira(p.hr!.salary)}
                      </span>
                      <span className="text-secondary">
                        <span className="md:hidden">{t('Worked')} </span>
                        <b className="text-primary">{r.worked}</b> / {r.eligible}
                        {r.eligible < r.workingDays && <span className="text-muted"> (of {r.workingDays})</span>}
                      </span>
                      <span className="col-span-2 text-secondary md:col-span-1">
                        <span className="md:hidden">{t('Daily')} </span>
                        {nairaPrecise(r.daily)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="gs-hero flex items-center justify-between gap-3 border-t border-hairline px-4 py-4 text-white">
                <span className="text-[13px] font-semibold text-white/70">
                  {t('Total · paid')} {prettyIso(period.payDay, { weekday: 'short', day: 'numeric', month: 'short' })}
                </span>
                <span className="font-display text-[1.5rem] font-extrabold tracking-[-0.03em]">
                  <CountUp value={total} format={naira} />
                </span>
              </div>
            </div>
          )}
          <p className="text-[12px] text-muted">{t('Tap a name to see their days and mark a day present or absent by hand.')}</p>
        </section>
      )}

      {tab === 'reissues' && (
        <Reissues
          list={pending.data}
          onChanged={() => setTick((n) => n + 1)}
        />
      )}

      {tab === 'today' && (
        <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] text-secondary">{prettyIso(today, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          {!isWeekendIso(today) && (
            <Button
              size="sm"
              variant="outline"
              icon={<CheckCheck size={15} />}
              loading={bulk}
              onClick={() => void markEveryone()}
            >
              {t('Mark everyone present')}
            </Button>
          )}
        </div>
        <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {people
            .filter((p) => !p.suspended)
            .map((p) => {
              const a = clockedToday.get(p.uid);
              return (
                <li key={p.uid} className="flex items-center justify-between gap-3 rounded-2xl border border-hairline surface-card p-4 shadow-card">
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-bold text-primary">{p.name}</p>
                    <p className="text-[12.5px] text-muted">
                      {a ? (a.manual ? 'Marked present' : `In ${timeOf(a.inAt)} · Out ${timeOf(a.outAt)}`) : isWeekendIso(today) ? 'Weekend' : 'Not clocked in'}
                      {a?.outAt && ` · ${hoursBetween(a.inAt, a.outAt)}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <Badge tone={a ? (a.outAt ? 'info' : 'good') : 'neutral'} dot>
                      {a ? (a.outAt ? 'Done' : 'On duty') : 'Absent'}
                    </Badge>
                    {p.hr && (
                      <button type="button" onClick={() => setOpen(p)} className="text-[12px] font-bold text-brand-700 hover:underline dark:text-brand-300">
                        {a ? 'Correct' : 'Mark / correct'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
        </ul>
        </section>
      )}

      {tab === 'staff' && (
        <StaffSetup
          people={people}
          onSaved={() => {
            toast.success(t('Saved'));
            setTick((n) => n + 1);
          }}
        />
      )}

      {tab === 'holidays' && <Holidays holidays={base.data.holidays} today={today} onChanged={() => setTick((n) => n + 1)} />}

      {tab === 'settings' && <PaySettings value={base.data.settings} onSaved={() => setTick((n) => n + 1)} />}

      <PersonDays
        person={open}
        period={period}
        today={today}
        holidays={holidaySet}
        autoUntil={rules.autoUntil}
        records={open ? byPerson.get(open.uid) ?? [] : []}
        onClose={() => setOpen(null)}
        onChanged={() => setTick((n) => n + 1)}
      />
    </div>
  );
}

/* ------------------------------------------------------- one person's days */

function PersonDays({
  person,
  period,
  today,
  holidays,
  autoUntil,
  records,
  onClose,
  onChanged,
}: {
  person: Person | null;
  period: PayPeriod;
  today: string;
  holidays: Set<string>;
  autoUntil: string;
  records: Attendance[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<Attendance | null>(null);
  if (!person?.hr) return null;
  const { attended, absent, reissued } = splitAttendance(records);
  const r = computePay({ salary: person.hr.salary, resumption: person.hr.resumption, period, holidays, attended, absent, today, autoUntil });

  const toggle = async (date: string, present: boolean) => {
    setBusy(date);
    try {
      await setPresent(person.uid, person.name, date, present);
      toast.success(present ? 'Marked present' : 'Marked absent', `${prettyIso(date)} · ${present ? 'paid' : 'not paid'}`);
      onChanged();
    } catch (err) {
      toast.error(t('Could not change that day'), err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  const markAll = async (dates: string[]) => {
    setBusy('all');
    try {
      const n = await markDaysPresent(person.uid, person.name, dates, new Set(records.map((x) => x.date)));
      toast.success(`${n} ${n === 1 ? 'day' : 'days'} marked present`, t('Tap any day to mark it absent.'));
      onChanged();
    } catch (err) {
      toast.error(t('Could not mark them'), err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal open onClose={onClose} size="lg" title={person.name} description={`${period.label} · resumed ${prettyIso(person.hr.resumption, { day: 'numeric', month: 'short', year: 'numeric' })}`}>
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Mini label={t('Pay')} value={naira(r.pay)} strong />
          <Mini label={t('Worked')} value={`${r.worked} / ${r.eligible}`} />
          <Mini label={t('Daily rate')} value={nairaPrecise(r.daily)} />
          <Mini label={t('Missed')} value={String(r.missed)} />
        </div>
        {(() => {
          /* Working days so far this period, from resumption, with nothing recorded yet. */
          const from = person.hr.resumption > period.start ? person.hr.resumption : period.start;
          const to = today < period.end ? today : period.end;
          const blank = workingDays(period.start, period.end, holidays).filter((d) => d >= from && d <= to && !records.some((x) => x.date === d));
          if (!blank.length) return null;
          return (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-hairline px-4 py-3">
              <p className="text-[13px] text-secondary">
                <b className="text-primary">{blank.length}</b> {t('working')} {blank.length === 1 ? 'day' : 'days'} so far with no clock-in.
              </p>
              <Button
                size="sm"
                variant="outline"
                icon={<CheckCheck size={15} />}
                loading={busy === 'all'}
                onClick={() => void markAll(blank)}
              >
                {t('Mark')} {blank.length === 1 ? 'it' : 'them all'} {t('present')}
              </Button>
            </div>
          );
        })()}
        <div className={cn(busy && 'pointer-events-none opacity-70')}>
          <AttendanceStrip
            period={period}
            today={today}
            holidays={holidays}
            attended={attended}
            resumption={person.hr.resumption}
            autoUntil={autoUntil}
            reissued={reissued}
            absent={absent}
            onToggle={(d, present) => void toggle(d, present)}
          />
        </div>
        <p className="text-[12.5px] text-muted">
          <b className="text-primary">{t('Tap any day to change it.')}</b> {t('A green or blue day (clocked in, marked present or reissued) becomes')} <b className="text-[#a52929] dark:text-[#f08080]">marked absent</b> {t('— not paid, even if they clocked in. Tap a red or empty past day to mark it present. To fix clock-in times instead, use Edit below or Correct times.')}
        </p>
        <TimeEditor key={editing?.date ?? 'new'} person={person} period={period} today={today} record={editing} onSaved={() => { setEditing(null); onChanged(); }} />
        {records.length > 0 && (
          <ul className="divide-y divide-[var(--border-hairline)] rounded-2xl border border-hairline text-[13px]">
            {[...records]
              .sort((a, b) => b.day - a.day)
              .map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-3.5 py-2">
                  <span className="font-semibold text-primary">{prettyIso(a.date)}</span>
                  <span className="flex items-center gap-2 text-secondary tabular">
                    <span>
                      {a.absent ? 'Marked absent by you' : a.reissue ? 'Reissued' : a.manual ? 'Marked by you' : `${timeOf(a.inAt)} – ${timeOf(a.outAt)}`}
                      {a.outAt && <span className="text-muted"> · {hoursBetween(a.inAt, a.outAt)}</span>}
                      {a.edited && <span className="ml-1.5 text-[11px] font-semibold text-muted">{t('corrected')}</span>}
                    </span>
                    <Button size="sm" variant="ghost" icon={<Pencil size={13} />} onClick={() => setEditing(a)}>
                      {t('Edit')}
                    </Button>
                  </span>
                </li>
              ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/** Set or correct one day's clock-in and clock-out. */
function TimeEditor({
  person,
  period,
  today,
  record,
  onSaved,
}: {
  person: Person;
  period: PayPeriod;
  today: string;
  record: Attendance | null;
  onSaved: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const [date, setDate] = useState(record?.date ?? (today <= period.end ? today : period.end));
  const [inT, setInT] = useState(hhmm(record?.inAt) || '08:00');
  const [outT, setOutT] = useState(hhmm(record?.outAt) || '17:00');
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (isWeekendIso(date)) {
      toast.error(t('That is a weekend'), t('Weekends are not working days.'));
      return;
    }
    setBusy(true);
    try {
      await setTimes(person.uid, person.name, date, inT, outT);
      toast.success(t('Times saved'), `${person.name} · ${prettyIso(date)}`);
      onSaved();
    } catch (err) {
      toast.error(t('Could not save'), err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(e) => void save(e)} className={cn('rounded-2xl border p-4', record ? 'border-brand-500/40' : 'border-hairline')}>
      <p className="mb-3 text-[13.5px] font-bold text-primary">{record ? `Correct ${prettyIso(record.date)}` : 'Correct times'}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.3fr_1fr_1fr_auto] sm:items-end">
        <Field label={t('Day')} className="col-span-2 sm:col-span-1">
          <Input type="date" value={date} min={period.start} max={today < period.end ? today : period.end} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field label={t('Clock in')}>
          <Input type="time" value={inT} onChange={(e) => setInT(e.target.value)} required />
        </Field>
        <Field label={t('Clock out')}>
          <Input type="time" value={outT} onChange={(e) => setOutT(e.target.value)} />
        </Field>
        <Button type="submit" loading={busy} icon={<Save size={15} />} className="col-span-2 sm:col-span-1">
          {t('Save')}
        </Button>
      </div>
    </form>
  );
}

function Mini({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('rounded-2xl px-3 py-2.5', strong ? 'gs-hero text-white' : 'surface-sunken')}>
      <p className={cn('text-[10.5px] font-bold uppercase tracking-wide', strong ? 'text-white/60' : 'text-muted')}>{label}</p>
      <p className={cn('mt-0.5 text-[16px] font-extrabold tabular', strong ? 'text-white' : 'text-primary')}>{value}</p>
    </div>
  );
}

/* ---------------------------------------------------------------- reissues */

function Reissues({ list, onChanged }: { list: Reissue[] | undefined; onChanged: () => void }) {
  const t = useT();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  if (!list) return <Loading label={t('Fetching requests')} />;
  if (list.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<RotateCcw size={22} />}
          title={t('No reissue requests waiting')}
          description={t('When staff miss a day they worked, they tap it on their HR calendar and ask for a reissue. Requests land here.')}
        />
      </Card>
    );
  }
  const decide = async (r: Reissue, approve: boolean) => {
    setBusy(r.id + (approve ? '+' : '-'));
    try {
      await decideReissue(r, approve);
      toast.success(approve ? 'Reissued' : 'Declined', `${r.name} · ${prettyIso(r.date)}`);
      onChanged();
    } catch (err) {
      toast.error(t('Could not save that'), err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };
  return (
    <ul className="grid gap-3 lg:grid-cols-2">
      {list.map((r) => (
        <li key={r.id} className="flex flex-col rounded-2xl border border-hairline surface-card p-4 shadow-card sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold text-primary">{r.name}</p>
              <p className="text-[13px] text-secondary">{prettyIso(r.date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            </div>
            <Badge tone="warning">{t('Waiting')}</Badge>
          </div>
          <p className={cn('mt-3 rounded-xl surface-sunken px-3 py-2.5 text-[13.5px] leading-relaxed', r.reason ? 'text-primary' : 'italic text-muted')}>
            {r.reason || 'No comment left.'}
          </p>
          <p className="mt-2 text-[11.5px] text-muted">{t('Asked')} {r.createdAt ? new Date(r.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" icon={<Check size={15} />} loading={busy === r.id + '+'} disabled={Boolean(busy)} onClick={() => void decide(r, true)} className="flex-1">
              {t('Approve')}
            </Button>
            <Button size="sm" variant="outline" icon={<X size={15} />} loading={busy === r.id + '-'} disabled={Boolean(busy)} onClick={() => void decide(r, false)} className="flex-1">
              {t('Decline')}
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/* --------------------------------------------------------------- the staff */

function StaffSetup({ people, onSaved }: { people: Person[]; onSaved: () => void }) {
  const t = useT();
  if (people.length === 0) {
    return (
      <Card>
        <EmptyState icon={<Users size={22} />} title={t('No staff yet')} description={t('Create them under Field staff, then set their salary here.')} />
      </Card>
    );
  }
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {people.map((p) => (
        <StaffRow key={p.uid} person={p} onSaved={onSaved} />
      ))}
    </div>
  );
}

function StaffRow({ person, onSaved }: { person: Person; onSaved: () => void }) {
  const t = useT();
  const toast = useToast();
  const [salary, setSalary] = useState(person.hr ? String(person.hr.salary) : '');
  const [resumption, setResumption] = useState(person.hr?.resumption ?? (person.joined || iso(new Date())));
  const [active, setActive] = useState(person.hr?.active ?? true);
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(salary.replace(/[^\d.]/g, ''));
    if (!n || n <= 0) {
      toast.error(t('Type a salary'), t('The monthly amount in naira.'));
      return;
    }
    setBusy(true);
    try {
      await saveHrStaff({ id: person.uid, name: person.name, salary: n, resumption, active, autoPresent: false });
      onSaved();
    } catch (err) {
      toast.error(t('Could not save'), err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void save(e)} className="rounded-2xl border border-hairline surface-card p-4 shadow-card sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="truncate text-[15px] font-bold text-primary">{person.name}</p>
        {person.suspended ? <Badge tone="critical">{t('Suspended')}</Badge> : !person.hr ? <Badge tone="warning">{t('Not set')}</Badge> : <Badge tone="good">{t('On payroll')}</Badge>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Monthly salary (₦)')} required>
          <Input inputMode="numeric" value={salary} onChange={(e) => setSalary(e.target.value)} placeholder="80000" leading={<span className="text-[13px] font-bold">₦</span>} />
        </Field>
        <Field label={t('Resumption date')} required hint={t('The day they started. Days before it are not paid. Filled in from when their account was made — change it if they started on another day.')}>
          <Input type="date" value={resumption} onChange={(e) => setResumption(e.target.value)} required />
        </Field>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-[12rem] flex-1 space-y-2.5">
          <Switch checked={active} onChange={setActive} label={t('On the payroll')} />
        </div>
        <Button type="submit" size="sm" icon={<Save size={14} />} loading={busy}>
          {t('Save')}
        </Button>
      </div>
    </form>
  );
}

/* ---------------------------------------------------------------- holidays */

/** Western Easter Sunday (Anonymous Gregorian algorithm). */
function easter(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day, 12);
}

function nigerianFixed(year: number): { date: string; name: string }[] {
  const e = easter(year);
  const gf = new Date(e);
  gf.setDate(e.getDate() - 2);
  const em = new Date(e);
  em.setDate(e.getDate() + 1);
  return [
    { date: `${year}-01-01`, name: 'New Year’s Day' },
    { date: iso(gf), name: 'Good Friday' },
    { date: iso(em), name: 'Easter Monday' },
    { date: `${year}-05-01`, name: 'Workers’ Day' },
    { date: `${year}-06-12`, name: 'Democracy Day' },
    { date: `${year}-10-01`, name: 'Independence Day' },
    { date: `${year}-12-25`, name: 'Christmas Day' },
    { date: `${year}-12-26`, name: 'Boxing Day' },
  ];
}

function Holidays({ holidays, today, onChanged }: { holidays: { id: string; name: string }[]; today: string; onChanged: () => void }) {
  const t = useT();
  const toast = useToast();
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const year = Number(today.slice(0, 4));

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!date) return;
    setBusy(true);
    try {
      await addHoliday(date, name);
      setDate('');
      setName('');
      onChanged();
    } catch (err) {
      toast.error(t('Could not add it'), err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const addCommon = async (y: number) => {
    setBusy(true);
    try {
      const have = new Set(holidays.map((h) => h.id));
      const list = nigerianFixed(y).filter((h) => !have.has(h.date));
      for (const h of list) await addHoliday(h.date, h.name);
      toast.success(list.length ? `${list.length} holidays added` : 'Already there', t('Add Eid and any declared holidays yourself — their dates are announced each year.'));
      onChanged();
    } catch (err) {
      toast.error(t('Could not add them'), err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await removeHoliday(id);
      onChanged();
    } catch (err) {
      toast.error(t('Could not remove it'), err instanceof Error ? err.message : 'Try again.');
    }
  };

  const sorted = [...holidays].sort((a, b) => b.id.localeCompare(a.id));

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <Card>
        <form onSubmit={(e) => void add(e)} className="space-y-4">
          <p className="text-[15px] font-bold text-primary">{t('Add a holiday')}</p>
          <Field label={t('Date')} required>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label={t('Name')}>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={t('Eid-el-Fitr')} />
          </Field>
          <Button type="submit" icon={<CalendarPlus size={16} />} loading={busy} full>
            {t('Add holiday')}
          </Button>
        </form>
        <div className="mt-5 border-t border-hairline pt-4">
          <p className="mb-2 text-[13px] text-secondary">{t('Add Nigeria&rsquo;s fixed public holidays (and Easter) in one go:')}</p>
          <div className="flex flex-wrap gap-2">
            {[year, year + 1].map((y) => (
              <Button key={y} type="button" size="sm" variant="outline" icon={<Wand2 size={14} />} onClick={() => void addCommon(y)} disabled={busy}>
                {y}
              </Button>
            ))}
          </div>
        </div>
      </Card>
      <Card padded={false}>
        {sorted.length === 0 ? (
          <EmptyState icon={<CalendarPlus size={22} />} title={t('No holidays yet')} description={t('Holidays are left out of the working days, so the daily rate goes up.')} />
        ) : (
          <ul className="divide-y divide-[var(--border-hairline)]">
            {sorted.map((h) => (
              <li key={h.id} className={cn('flex items-center justify-between gap-3 px-4 py-3', h.id < today && 'opacity-55')}>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-primary">{h.name}</p>
                  <p className="text-[12.5px] text-muted">
                    {prettyIso(h.id, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                    {isWeekendIso(h.id) && ' · weekend anyway'}
                  </p>
                </div>
                <Button size="sm" variant="ghost" aria-label={`Remove ${h.name}`} onClick={() => void remove(h.id)}>
                  <Trash2 size={15} />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------ salary day */

function PaySettings({ value, onSaved }: { value: HrSettings; onSaved: () => void }) {
  const t = useT();
  const toast = useToast();
  const [payDay, setPayDay] = useState(String(value.payDay));
  const [cycleStart, setCycleStart] = useState(String(value.cycleStart));
  const autoUntil = '';
  const [overrides, setOverrides] = useState<Record<string, string>>(value.overrides);
  const [oneOff, setOneOff] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const p = Number(payDay);
    const c = Number(cycleStart);
    if (!(p >= 1 && p <= 28) || !(c >= 2 && c <= 28)) {
      toast.error(t('Check the days'), t('Salary day 1–28, cycle start 2–28.'));
      return;
    }
    setBusy(true);
    try {
      await saveHrSettings({ payDay: p, cycleStart: c, autoUntil, overrides });
      toast.success(t('Saved'), `Cycles run ${ordinal(c)} → ${ordinal(c - 1)}, paid on the ${ordinal(p)}.`);
      onSaved();
    } catch (err) {
      toast.error(t('Could not save'), err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const addOneOff = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(oneOff)) return;
    setOverrides((o) => ({ ...o, [oneOff.slice(0, 7)]: oneOff }));
    setOneOff('');
  };

  const c = Number(cycleStart) || 24;
  return (
    <Card className="max-w-2xl">
      <form onSubmit={(e) => void save(e)} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Salary day of the month')} hint={t('If it lands on a Saturday, Sunday or holiday, pay moves to the working day before.')}>
            <Input type="number" min={1} max={28} value={payDay} onChange={(e) => setPayDay(e.target.value)} />
          </Field>
          <Field label={t('Cycle starts on day')} hint={t('Each month\'s salary covers this day of last month up to the day before it this month, so no day is counted twice.')}>
            <Input type="number" min={2} max={28} value={cycleStart} onChange={(e) => setCycleStart(e.target.value)} />
          </Field>
        </div>
        <p className="rounded-2xl surface-sunken px-4 py-3 text-[13px] text-secondary">
          {t('A month&rsquo;s salary covers the')} <b className="text-primary">{ordinal(c)}</b> of last month to the{' '}
          <b className="text-primary">{ordinal(c - 1)}</b> {t('of this month, paid on the')} <b className="text-primary">{ordinal(Number(payDay) || 25)}</b>.
        </p>

        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-secondary">{t('One-off salary days')}</p>
          <div className="flex gap-2">
            <Input type="date" value={oneOff} onChange={(e) => setOneOff(e.target.value)} aria-label={t('One-off salary day')} />
            <Button type="button" variant="outline" onClick={addOneOff} icon={<CalendarPlus size={15} />}>
              {t('Add')}
            </Button>
          </div>
          {Object.keys(overrides).length > 0 && (
            <ul className="mt-2.5 flex flex-wrap gap-2">
              {Object.entries(overrides)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([month, date]) => (
                  <li key={month} className="inline-flex items-center gap-1.5 rounded-full surface-sunken py-1 pl-3 pr-1 text-[12.5px] font-semibold text-secondary">
                    {prettyIso(date, { month: 'long', year: 'numeric' })} {t('salary →')} {prettyIso(date, { weekday: 'short', day: 'numeric', month: 'short' })}
                    <button
                      type="button"
                      aria-label={t('Remove')}
                      onClick={() => setOverrides((o) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== month)))}
                      className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/10"
                    >
                      <Trash2 size={12} />
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>

        <Button type="submit" icon={<Save size={16} />} loading={busy}>
          {t('Save')}
        </Button>
      </form>
    </Card>
  );
}
