/**
 * CRM — who has been where, this month.
 *
 *   Field staff (`/portal/field/crm`): their own schools and visits.
 *   Owner (`/portal/owner/crm`): everyone's, narrowed to one person at a time.
 *
 * WHAT CHANGED, AND WHY
 *
 * This screen used to be a wall of cards filtered by sales stage, with each
 * school opening in a dialog. Three things were wrong with that, and all three
 * came from the same mistake — it was built around the SCHOOLS, when the thing
 * actually being managed is the PEOPLE and the MONTHS they work in.
 *
 *   1. STAGE WAS THE WRONG FILTER. "Show me everything at Proposal sent"
 *      spans six staff and four months and answers no question anybody has.
 *      The questions that get asked are "what did Linda do in October" and
 *      "which of these schools has nobody touched" — a person and a month.
 *      So the filters are now a person and a month, and the stage is a badge
 *      on the row rather than a way of slicing the list.
 *
 *   2. CARDS WERE THE WRONG SHAPE. A card is for browsing things you are
 *      choosing between. This is a register: the same handful of facts for
 *      every row, read down a column, compared. That is a list.
 *
 *   3. A DIALOG WAS THE WRONG CONTAINER for a school's trail — see the note
 *      at the top of `CrmSchool.tsx`. Rows are links now, to a real page with
 *      a real address.
 *
 * The month also decides what is fetched, not just what is shown: the visit
 * query is bounded at both ends, so looking at October reads October rather
 * than everything since October. See `listVisits` in `src/lib/crm.ts`.
 */

import { useLang, useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Building2,
  CalendarClock,
  ChevronRight,
  Plus,
  RefreshCw,
  Users,
  Wallet,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Button, Card, EmptyState, SearchInput, Select, StatTile, Tabs } from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { listFieldStaff } from '@/lib/db';
import { todayISO } from '@/lib/format';
import { PORTAL_ROOT } from '@/lib/tiles';
import { placeLabel } from '@/lib/places';
import { cn } from '@/lib/cn';
import {
  PAGE,
  daysAgo,
  listProspects,
  listVisits,
  prettyDay,
  tripCost,
  type Me,
  type Prospect,
  type Visit,
} from '@/lib/crm';
import { InterestDot, LogVisitDialog, StageBadge, dueTone, isOpen } from './CrmParts';
import {
  MonthPicker,
  periodKey,
  periodLabel,
  periodRange,
  thisPeriod,
  type Period,
} from '@/components/MonthPicker';

type Tab = 'activity' | 'schools' | 'followups' | 'staff';

export default function CrmPage() {
  const t = useT();
  const { lang } = useLang();
  const { user } = useAuth();
  const navigate = useNavigate();
  const me: Me = useMemo(
    () => ({
      uid: user?.id ?? '',
      name: user ? `${user.firstName} ${user.lastName}`.trim() : '',
      isOwner: user?.role === 'owner',
    }),
    [user],
  );
  const root = `${PORTAL_ROOT[user?.role ?? 'owner']}/crm`;

  /* The owner may narrow to one person; field staff are always themselves. */
  const [staffFilter, setStaffFilter] = useState<string>('');
  const agentUid = me.isOwner ? staffFilter || null : me.uid;

  /* Which stretch of time the trail is read over. See `MonthPicker`. */
  const [period, setPeriod] = useState<Period>(() => thisPeriod());
  const [tab, setTab] = useState<Tab>(me.isOwner ? 'activity' : 'schools');
  const [q, setQ] = useState('');
  const [pPages, setPPages] = useState(1);
  const [vPages, setVPages] = useState(1);
  const [logging, setLogging] = useState(false);

  const range = periodRange(period);
  /* "November 2026", or "2026" for a whole year — one quiet line on a tile. */
  const span = periodLabel(period, lang);

  const staff = useAsync(() => (me.isOwner ? listFieldStaff() : Promise.resolve([])), [me.isOwner], {
    handleError: true,
    label: t('The field staff'),
  });
  const prospects = useAsync(() => listProspects(agentUid, PAGE * pPages), [agentUid, pPages], {
    handleError: true,
    key: `${agentUid}|${pPages}`,
    label: t('The schools'),
  });
  const visits = useAsync(
    () => listVisits(agentUid, range.from, PAGE * vPages, range.to),
    [agentUid, periodKey(period), vPages],
    { handleError: true, key: `${agentUid}|${periodKey(period)}|${vPages}`, label: t('The visits') },
  );

  const reload = () => {
    prospects.reload();
    visits.reload();
  };

  const allProspects = prospects.data ?? [];
  const allVisits = visits.data ?? [];
  const today = todayISO();

  /* ------------------------------------------------------------- filtered */

  const term = q.trim().toLowerCase();
  const matchP = (p: Prospect) =>
    !term ||
    p.nameLower.includes(term) ||
    (p.area ?? '').toLowerCase().includes(term) ||
    (p.contactName ?? '').toLowerCase().includes(term) ||
    p.agentName.toLowerCase().includes(term);
  const matchV = (v: Visit) =>
    !term ||
    v.prospectName.toLowerCase().includes(term) ||
    v.feedback.toLowerCase().includes(term) ||
    v.agentName.toLowerCase().includes(term) ||
    v.byName.toLowerCase().includes(term);

  const shownProspects = allProspects.filter(matchP);
  const shownVisits = allVisits.filter(matchV);
  const followUps = allProspects
    .filter((p) => isOpen(p) && p.nextDate && p.nextDate <= daysAgo(-7))
    .filter(matchP)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const overdue = allProspects.filter((p) => isOpen(p) && p.nextDate && p.nextDate <= today).length;

  /* The month's entries, grouped by the day they happened. */
  const byDay = useMemo(() => {
    const groups: { day: string; items: Visit[] }[] = [];
    for (const v of shownVisits) {
      const last = groups[groups.length - 1];
      if (last && last.day === v.date) last.items.push(v);
      else groups.push({ day: v.date, items: [v] });
    }
    return groups;
  }, [shownVisits]);

  /* The owner's per-person summary, from what is loaded. */
  const people = useMemo(() => {
    if (!me.isOwner) return [];
    const rows = new Map<
      string,
      { uid: string; name: string; schools: number; open: number; won: number; entries: number; lastDate: string; active: boolean; spend: number }
    >();
    const ensure = (uid: string, name: string, active = true) => {
      if (!rows.has(uid)) rows.set(uid, { uid, name, schools: 0, open: 0, won: 0, entries: 0, lastDate: '', active, spend: 0 });
      return rows.get(uid)!;
    };
    for (const s of staff.data ?? []) ensure(s.id, `${s.firstName} ${s.lastName}`, s.status !== 'suspended');
    for (const p of allProspects) {
      const r = ensure(p.agentUid, p.agentName);
      r.schools += 1;
      if (isOpen(p)) r.open += 1;
      if (p.stage === 'won') r.won += 1;
    }
    for (const v of allVisits) {
      if (v.byUid !== v.agentUid) continue;
      const r = ensure(v.agentUid, v.agentName);
      r.entries += 1;
      r.spend += tripCost(v);
      if (v.date > r.lastDate) r.lastDate = v.date;
    }
    return [...rows.values()].sort((a, b) => b.entries - a.entries || a.name.localeCompare(b.name));
  }, [me.isOwner, staff.data, allProspects, allVisits]);

  const visitsInMonth = allVisits.filter((v) => v.byUid === v.agentUid).length;
  const schoolsInMonth = new Set(allVisits.map((v) => v.prospectId)).size;
  const spendInMonth = allVisits.reduce((sum, v) => sum + tripCost(v), 0);
  const claimedInMonth = allVisits.reduce((sum, v) => sum + (v.expense ?? 0), 0);

  const loadError = prospects.error || visits.error;
  const loading = !prospects.data || !visits.data;

  const tabs = [
    ...(me.isOwner ? [{ id: 'activity', label: t('Activity'), count: shownVisits.length }] : []),
    { id: 'schools', label: me.isOwner ? t('Schools') : t('My schools'), count: shownProspects.length },
    { id: 'followups', label: t('Follow-ups'), count: followUps.length },
    ...(!me.isOwner ? [{ id: 'activity', label: t('My visits'), count: shownVisits.length }] : []),
    ...(me.isOwner && !staffFilter ? [{ id: 'staff', label: t('Staff'), count: people.length }] : []),
  ];

  const selectedName = staffFilter
    ? people.find((p) => p.uid === staffFilter)?.name ?? (staffFilter === me.uid ? me.name : '')
    : '';

  return (
    <>
      <PageHeader
        title="CRM"
        description={
          me.isOwner
            ? t('Pick a person and a month to see exactly what they did: every school, every visit, every naira of trip money.')
            : t('Every school you visit, in one place. After each visit, tap Log a visit. Been there before? Open the school and add to it.')
        }
        actions={
          <>
            <Button
              variant="outline"
              icon={<RefreshCw size={16} />}
              onClick={reload}
              loading={prospects.loading || visits.loading}
            >
              <span className="hidden sm:inline">{t('Refresh')}</span>
            </Button>
            <Button icon={<Plus size={16} />} onClick={() => setLogging(true)}>
              {t('Log a visit')}
            </Button>
          </>
        }
      />

      {/* ------------------------------------------------------- filters */}
      {/*
        Person, then month, then search — in that order on every screen size,
        because that is the order the question is asked in: whose work, which
        month, and only then "where is that one school".
      */}
      <div className="mb-4 flex flex-col gap-2.5 lg:flex-row lg:items-center">
        {me.isOwner && (
          <div className="lg:w-60">
            <Select
              value={staffFilter}
              onChange={(e) => {
                setStaffFilter(e.target.value);
                setPPages(1);
                setVPages(1);
                if (tab === 'staff') setTab('activity');
              }}
              aria-label={t('Field staff')}
            >
              <option value="">{t('All field staff')}</option>
              {(staff.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.firstName} {s.lastName}
                  {s.status === 'suspended' ? ' (suspended)' : ''}
                </option>
              ))}
              <option value={me.uid}>
                {me.name} {t('(me)')}
              </option>
            </Select>
          </div>
        )}

        {/*
          The year, then the month — see `MonthPicker` for why it is two
          controls and not a list of every month there has ever been.
        */}
        <MonthPicker value={period} onChange={(next) => { setPeriod(next); setVPages(1); }} since={2026} className="lg:w-[15.5rem]" />

        <div className="min-w-0 flex-1">
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder={me.isOwner ? t('Search school, area, contact or staff') : t('Search school, area or contact')}
          />
        </div>
      </div>

      {/* --------------------------------------------------------- tiles */}
      {/*
        FOUR FIGURES, ONE WORD EACH.

        It was five, and each caption carried the period — "VISITS · NOVEMBER
        2026" — which on a laptop wrapped to three lines and left a 30px
        numeral sitting under a paragraph. The period is already chosen in the
        control directly above, and repeating it five times says nothing the
        reader does not know. It is one quiet line under the number now, for
        the one case where it matters: a screenshot with no filters in it.

        Four, because four fits: two by two on a phone, four across on a
        laptop, no orphan on a second row. The fifth — schools signed up — was
        a lifetime total standing among three figures about one month, which
        is the kind of mismatch that makes a reader distrust all four. It
        lives on the Schools tab, where it is in context.

        Washed in the interface accent, four strengths across the row — see
        `.gs-tiles` in index.css. Four white cards on a white page read as
        furniture, and four unrelated hues read as four unrelated subjects;
        one hue in four strengths says what they are, which is four facts
        about one month.
      */}
      <div className="gs-tiles mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {/*
          Follow-ups is last on purpose. It is the only tile allowed to break
          the accent wash — it goes red when something is overdue — and a tile
          that can shout belongs at the end of the row rather than beside the
          strongest wash, where the two would read as two alarms.
        */}
        <StatTile
          label={t('Visits')}
          value={loading ? '…' : visitsInMonth}
          icon={<Activity size={16} />}
          hint={selectedName || span}
        />
        <StatTile
          label={t('Schools')}
          value={loading ? '…' : schoolsInMonth}
          icon={<Building2 size={16} />}
          /* One word in the label and the qualifier underneath, so the
             caption never wraps to two lines on a phone and shoves the
             figure down. */
          hint={t('seen · {month}', { month: span })}
        />
        <StatTile
          label={t('Trip money')}
          value={loading ? '…' : `₦${spendInMonth.toLocaleString('en-NG')}`}
          icon={<Wallet size={16} />}
          hint={
            loading
              ? undefined
              : claimedInMonth !== spendInMonth
                ? t('claimed ₦{amount}', { amount: claimedInMonth.toLocaleString('en-NG') })
                : span
          }
        />
        <StatTile
          /* The one tone that still paints: a figure that means something is
             wrong. Nothing overdue and it is washed like its neighbours. */
          tone={overdue ? 'critical' : 'brand'}
          label={t('Follow-ups')}
          value={loading ? '…' : overdue}
          icon={<CalendarClock size={16} />}
          hint={overdue ? t('due or overdue') : t('all clear')}
        />
      </div>

      {loadError && (
        <Alert tone="critical" className="mb-4" title={t('Could not load the CRM')}>
          {loadError.message}
          {/index/i.test(loadError.message) &&
            t(' — the database is still building its index for this view. Try again in a few minutes.')}
        </Alert>
      )}

      <Tabs items={tabs} active={tab} onChange={(id) => setTab(id as Tab)} className="mb-4" />

      {loading && !loadError ? (
        <Loading label={t('Fetching the CRM')} />
      ) : tab === 'activity' ? (
        /* ------------------------------------------------------ activity */
        byDay.length === 0 ? (
          <Card>
            <EmptyState
              icon={<Activity size={22} />}
              title={term ? t('Nothing matches that search') : t('No visits in {month}', { month: span })}
              description={
                me.isOwner
                  ? t('Visits appear here as field staff log them. Try another month.')
                  : t('Tap Log a visit after each school you see.')
              }
            />
          </Card>
        ) : (
          <div className="space-y-5">
            {byDay.map((g) => (
              <section key={g.day}>
                <h3 className="mb-2 flex items-center gap-2 text-[13px] font-bold text-secondary">
                  {g.day === today ? t('Today') : prettyDay(g.day)}
                  <span className="rounded-full surface-sunken px-2 py-0.5 text-[11px] font-bold text-muted">
                    {g.items.length}
                  </span>
                </h3>
                <ul className="overflow-hidden rounded-2xl border border-hairline surface-card shadow-card">
                  {g.items.map((v) => (
                    <EntryRow key={v.id} v={v} to={`${root}/${v.prospectId}`} showAgent={me.isOwner} />
                  ))}
                </ul>
              </section>
            ))}
            {allVisits.length >= PAGE * vPages && (
              <div className="flex justify-center">
                <Button variant="outline" onClick={() => setVPages((n) => n + 1)} loading={visits.loading}>
                  {t('Load more')}
                </Button>
              </div>
            )}
          </div>
        )
      ) : tab === 'schools' ? (
        /* ------------------------------------------------------- schools */
        /*
          Every school this person has, not only the ones touched this month.
          The month scopes the WORK — the activity, the figures, the trip
          money. The roster is the roster, and a school nobody has been to
          since March is exactly the row somebody needs to see.
        */
        shownProspects.length === 0 ? (
          <Card>
            <EmptyState
              icon={<Building2 size={22} />}
              title={term ? t('No schools match') : t('No schools yet')}
              description={
                me.isOwner
                  ? t('Schools appear here once field staff log a visit.')
                  : t('Tap Log a visit to add the first school you have been to.')
              }
            />
          </Card>
        ) : (
          <>
            <div className="overflow-hidden rounded-2xl border border-hairline surface-card shadow-card">
              <div className="hidden grid-cols-[2fr_1fr_1fr_1fr] gap-3 border-b border-hairline surface-sunken px-4 py-2.5 text-[11.5px] font-bold uppercase tracking-wide text-muted md:grid">
                <span>{t('School')}</span>
                <span>{t('Stage')}</span>
                <span>{me.isOwner ? t('Field staff') : t('Entries')}</span>
                <span>{t('Last entry')}</span>
              </div>
              <ul className="divide-y divide-[var(--border-hairline)]">
                {shownProspects.map((p) => (
                  <SchoolRow key={p.id} p={p} to={`${root}/${p.id}`} showAgent={me.isOwner && !staffFilter} />
                ))}
              </ul>
            </div>
            {allProspects.length >= PAGE * pPages && (
              <div className="mt-4 flex justify-center">
                <Button variant="outline" onClick={() => setPPages((n) => n + 1)} loading={prospects.loading}>
                  {t('Load more schools')}
                </Button>
              </div>
            )}
          </>
        )
      ) : tab === 'followups' ? (
        /* ----------------------------------------------------- follow-ups */
        followUps.length === 0 ? (
          <Card>
            <EmptyState
              icon={<CalendarClock size={22} />}
              title={t('No follow-ups in the next 7 days')}
              description={t('Set a revisit date when you log a visit and it shows here.')}
            />
          </Card>
        ) : (
          <ul className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-hairline surface-card shadow-card">
            {followUps.map((p) => {
              const tone = dueTone(p.nextDate);
              return (
                <li key={p.id}>
                  <Link
                    to={`${root}/${p.id}`}
                    className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-[var(--surface-sunken)]"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[14.5px] font-bold text-primary">{p.name}</span>
                      <span className="block truncate text-[12.5px] text-muted">
                        {[me.isOwner ? p.agentName : '', p.area, p.lastNote].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'shrink-0 text-[13px] font-bold',
                        tone === 'critical'
                          ? 'text-status-critical'
                          : tone === 'warning'
                            ? 'text-[#8a6100] dark:text-[#fab219]'
                            : 'text-secondary',
                      )}
                    >
                      {tone === 'critical' ? `${t('Overdue')} · ` : tone === 'warning' ? `${t('Today')} · ` : ''}
                      {prettyDay(p.nextDate)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )
      ) : /* ---------------------------------------------------- staff (owner) */
      people.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users size={22} />}
            title={t('No field staff yet')}
            description={t('Create them under Field staff.')}
          />
        </Card>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-hairline surface-card shadow-card">
          <div className="hidden grid-cols-[1.6fr_repeat(5,1fr)_1.2fr] gap-3 border-b border-hairline surface-sunken px-4 py-2.5 text-[11.5px] font-bold uppercase tracking-wide text-muted md:grid">
            <span>{t('Name')}</span>
            <span>{t('Visits')}</span>
            <span>{t('Schools')}</span>
            <span>{t('Open')}</span>
            <span>{t('Signed')}</span>
            <span>{t('Trip costs')}</span>
            <span>{t('Last visit')}</span>
          </div>
          <ul className="divide-y divide-[var(--border-hairline)]">
            {people.map((r) => (
              <li key={r.uid}>
                <button
                  type="button"
                  onClick={() => {
                    setStaffFilter(r.uid);
                    setTab('activity');
                  }}
                  className="grid w-full grid-cols-2 gap-x-3 gap-y-1 px-4 py-3 text-left text-[13.5px] hover:bg-[var(--surface-sunken)] md:grid-cols-[1.6fr_repeat(5,1fr)_1.2fr] md:items-center"
                >
                  <span className="col-span-2 font-bold text-primary md:col-span-1">
                    {r.name}
                    {!r.active && (
                      <span className="ml-1.5 text-[11px] font-semibold text-status-critical">{t('suspended')}</span>
                    )}
                  </span>
                  <span className="text-secondary">
                    <span className="md:hidden">{t('Visits')}: </span>
                    <b className="text-primary">{r.entries}</b>
                  </span>
                  <span className="text-secondary">
                    <span className="md:hidden">{t('Schools')}: </span>
                    {r.schools}
                  </span>
                  <span className="text-secondary">
                    <span className="md:hidden">{t('Open')}: </span>
                    {r.open}
                  </span>
                  <span className="text-secondary">
                    <span className="md:hidden">{t('Signed')}: </span>
                    {r.won}
                  </span>
                  <span className="font-semibold text-primary">
                    <span className="font-normal text-secondary md:hidden">{t('Trip costs')}: </span>₦
                    {r.spend.toLocaleString('en-NG')}
                  </span>
                  <span className={cn('col-span-2 md:col-span-1', r.lastDate ? 'text-secondary' : 'text-muted')}>
                    <span className="md:hidden">{t('Last visit')}: </span>
                    {r.lastDate ? prettyDay(r.lastDate) : t('none in {month}', { month: span })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <LogVisitDialog
        open={logging}
        onClose={() => setLogging(false)}
        me={me}
        prospects={allProspects}
        /*
          Both paths end on the school's own page rather than back at the
          list. Picking an existing school means "I want to add to this one",
          and a school just created is a page with one entry on it and more to
          come — in both cases the next thing the person does is there.
        */
        onPickExisting={(p) => {
          setLogging(false);
          navigate(`${root}/${p.id}`);
        }}
        onSaved={(made) => {
          setLogging(false);
          reload();
          navigate(`${root}/${made.id}`);
        }}
      />
    </>
  );
}

/* --------------------------------------------------------------- the rows */

/**
 * One school in the register.
 *
 * Four columns on a laptop, two stacked lines on a phone — the same facts
 * either way, because a row that drops its stage on a small screen makes the
 * list useless exactly where it is most used.
 */
function SchoolRow({ p, to, showAgent }: { p: Prospect; to: string; showAgent?: boolean }) {
  const t = useT();
  return (
    <li>
      <Link
        to={to}
        className="group grid grid-cols-1 items-center gap-x-3 gap-y-1.5 px-4 py-3 transition-colors hover:bg-[var(--surface-sunken)] md:grid-cols-[2fr_1fr_1fr_1fr]"
      >
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <InterestDot interest={p.interest} />
            <span className="truncate text-[14.5px] font-bold text-primary">{p.name}</span>
          </span>
          {(p.area || p.state || p.countryCode || p.lastNote) && (
            <span className="mt-0.5 block truncate text-[12.5px] text-muted">
              {[[p.area, placeLabel(p.countryCode, p.state)].filter(Boolean).join(', '), p.lastNote]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </span>

        <span className="flex items-center gap-2">
          <StageBadge stage={p.stage} />
          {p.nextDate && isOpen(p) && dueTone(p.nextDate) !== 'neutral' && (
            <span className="text-[11.5px] font-bold text-status-critical">{t('due')}</span>
          )}
        </span>

        <span className="truncate text-[13px] text-secondary">
          {showAgent ? p.agentName : t('{n} entries', { n: p.visitCount })}
        </span>

        <span className="flex items-center justify-between gap-2 text-[13px] text-secondary">
          <span className="truncate">{p.lastVisitDate ? prettyDay(p.lastVisitDate) : t('never')}</span>
          <ChevronRight
            size={15}
            aria-hidden
            className="hidden shrink-0 text-muted transition-transform group-hover:translate-x-0.5 md:block"
          />
        </span>
      </Link>
    </li>
  );
}

/**
 * One entry in the day's activity.
 *
 * The feedback is the point of the row, so it is the widest thing on it and
 * it is clamped rather than cut to one line: two lines is usually the whole
 * note, and the rest is one tap away on the school's own page.
 */
function EntryRow({ v, to, showAgent }: { v: Visit; to: string; showAgent?: boolean }) {
  const t = useT();
  const byOther = v.byUid !== v.agentUid;
  const paid = tripCost(v);
  return (
    <li className="border-b border-hairline last:border-0">
      <Link to={to} className="group block px-4 py-3 transition-colors hover:bg-[var(--surface-sunken)]">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-[14.5px] font-bold text-primary">{v.prospectName}</span>
          <StageBadge stage={v.stage} />
          {showAgent && (
            <span className="text-[12.5px] text-muted">
              {v.byName}
              {byOther && ` ${t('(note)')}`}
            </span>
          )}
          {paid > 0 && (
            <span className="ml-auto shrink-0 text-[12.5px] font-semibold text-secondary">
              ₦{paid.toLocaleString('en-NG')}
            </span>
          )}
        </span>
        {v.feedback && <span className="mt-1 block line-clamp-2 text-[13.5px] leading-relaxed text-secondary">{v.feedback}</span>}
        {v.nextStep && (
          <span className="mt-1 flex items-center gap-1.5 text-[12.5px] text-muted">
            <CalendarClock size={13} aria-hidden />
            {v.nextStep}
            {v.nextDate && ` — ${prettyDay(v.nextDate)}`}
          </span>
        )}
      </Link>
    </li>
  );
}
