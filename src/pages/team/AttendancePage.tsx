/**
 * Clock in: when, and exactly where.
 *
 * Today's card first: one button that clocks in, then out, each time taking
 * the phone's position and the place's name. Below it the days: your own, or
 * for managers everyone's, by month, each place one tap from the map, and the
 * whole month exportable as a sheet. No office boundary: sales people clock
 * in wherever they are working.
 */
import { useState } from 'react';
import { Download, LogIn, LogOut, MapPin } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { MonthSelect } from '@/components/MonthSelect';
import { Badge, Button, EmptyState, Hint, SegmentedControl, useToast } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { ATTENDANCE_MANAGERS, clockIn, clockOut, clockTime, daysSheet, hoursOf, lagosToday, listDays, mapLink, myToday, placeName, whereAmI, type Day, type Spot } from '@/lib/attendance';
import { downloadCsv } from '@/lib/download';
import { cn } from '@/lib/cn';
import { ROLE_LABEL, type Role } from '@/types';

const monthEnd = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
};

function Place({ spot, place }: { spot?: Spot; place?: string }) {
  if (!spot) return <span className="text-muted">No location</span>;
  return (
    <a href={mapLink(spot)} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-start gap-1 text-[var(--theme)] hover:underline" title="Open on the map">
      <MapPin size={14} className="mt-0.5 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{place ?? 'Place not named, open the map'}</span>
    </a>
  );
}

export default function AttendancePage() {
  const { user } = useAuth();
  const toast = useToast();
  const manager = Boolean(user && ATTENDANCE_MANAGERS.includes(user.role));
  const [scope, setScope] = useState<'mine' | 'all'>(manager ? 'all' : 'mine');
  const [month, setMonth] = useState(lagosToday().slice(0, 7));
  const [busy, setBusy] = useState<'' | 'finding' | 'saving'>('');

  const today = useAsync(() => (user ? myToday(user.id) : Promise.resolve(null)), [user?.id]);
  const days = useAsync(() => (user ? listDays(scope === 'all' ? null : user.id, `${month}-01`, monthEnd(month)) : Promise.resolve([] as Day[])), [user?.id, scope, month]);

  if (!user) return null;
  const t = today.data;
  const step: 'in' | 'out' | 'done' = !t?.inAt ? 'in' : !t.outAt ? 'out' : 'done';

  const punch = async () => {
    setBusy('finding');
    try {
      const spot = await whereAmI();
      const place = await placeName(spot);
      setBusy('saving');
      if (step === 'in') await clockIn({ id: user.id, name: `${user.firstName} ${user.lastName}`.trim(), role: user.role }, spot, place);
      else await clockOut(user.id, spot, place);
      toast.success(step === 'in' ? 'Clocked in' : 'Clocked out', place ?? 'Your location is recorded.');
      today.reload();
      days.reload();
    } catch (err) {
      toast.error(step === 'in' ? 'Not clocked in' : 'Not clocked out', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy('');
    }
  };

  const exportMonth = async () => {
    const rows = days.data ?? [];
    if (!rows.length) return void toast.warning('Nothing to export', 'No one clocked in that month.');
    const out = await downloadCsv(`attendance-${scope === 'all' ? 'everyone' : 'mine'}-${month}.csv`, daysSheet(rows, (r) => ROLE_LABEL[r as Role] ?? r));
    if (out.status === 'unsupported') toast.warning('Not saved', out.reason);
  };

  return (
    <div>
      <PageHeader title="Clock in" description="Clock in and out wherever you are working. Where you were is recorded by name each time." />

      {/* Today */}
      <section className="surface-card rounded-2xl border border-hairline p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-label text-muted">
              {new Date().toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            <p className="mt-1 text-title font-bold text-primary">
              {step === 'in' ? 'Not clocked in yet' : step === 'out' ? `In since ${clockTime(t?.inAt)}` : `Done: ${hoursOf(t!)}`}
            </p>
          </div>
          {/* The button and its (i) on one row. */}
          <div className="flex items-center gap-2">
            {step !== 'done' && (
              <Button
                icon={step === 'in' ? <LogIn size={16} /> : <LogOut size={16} />}
                loading={Boolean(busy)}
                disabled={today.loading}
                variant={step === 'out' ? 'outline' : undefined}
                onClick={() => void punch()}
              >
                {busy === 'finding' ? 'Finding you…' : step === 'in' ? 'Clock in' : 'Clock out'}
              </Button>
            )}
            <Hint label="About clocking in">
              Your phone shares its location once, at the moment you clock in or out. Allow location when your phone asks. The
              time is taken from the server, so it is always right.
            </Hint>
          </div>
        </div>
        {t?.inAt && (
          <dl className="mt-4 grid gap-3 text-label sm:grid-cols-2">
            <div className="rounded-xl surface-sunken p-3">
              <dt className="font-semibold text-secondary">{`In at ${clockTime(t.inAt)}`}</dt>
              <dd className="mt-1">
                <Place spot={t.inSpot} place={t.inPlace} />
              </dd>
            </div>
            {t.outAt && (
              <div className="rounded-xl surface-sunken p-3">
                <dt className="font-semibold text-secondary">{`Out at ${clockTime(t.outAt)}`}</dt>
                <dd className="mt-1">
                  <Place spot={t.outSpot} place={t.outPlace} />
                </dd>
              </div>
            )}
          </dl>
        )}
      </section>

      {/* The days */}
      <div className="mt-6 mb-3 flex flex-wrap items-center gap-3">
        {manager && (
          <SegmentedControl
            label="Whose days"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'all', label: 'Everyone' },
              { value: 'mine', label: 'Mine' },
            ]}
          />
        )}
        <MonthSelect value={month} onChange={setMonth} back={24} />
        <Button variant="outline" size="sm" icon={<Download size={15} />} className="ml-auto" onClick={() => void exportMonth()}>
          Export
        </Button>
      </div>

      {(days.data ?? []).length === 0 && !days.loading ? (
        <EmptyState title="No days yet" description="Clock ins for this month show here." />
      ) : (
        <ul className="surface-card divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-hairline shadow-card">
          {(days.data ?? []).map((d) => (
            <li key={d.id} className="grid gap-2 px-4 py-3 text-label md:grid-cols-[120px_minmax(0,1fr)_minmax(0,1fr)_80px] md:items-start">
              <div>
                <p className="font-semibold text-primary">{new Date(`${d.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                {scope === 'all' && <p className="notranslate truncate text-caption text-muted">{d.name}</p>}
              </div>
              <div className="min-w-0">
                <p className="text-caption font-semibold text-secondary">{`In ${clockTime(d.inAt) || '-'}`}</p>
                <Place spot={d.inSpot} place={d.inPlace} />
              </div>
              <div className="min-w-0">
                <p className="text-caption font-semibold text-secondary">{d.outAt ? `Out ${clockTime(d.outAt)}` : 'Not clocked out'}</p>
                {d.outAt && <Place spot={d.outSpot} place={d.outPlace} />}
              </div>
              <div className={cn('md:text-right')}>{d.outAt ? <Badge tone="neutral">{hoursOf(d)}</Badge> : null}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
