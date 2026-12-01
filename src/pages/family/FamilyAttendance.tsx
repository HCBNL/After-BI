/**
 * Which days your child was not in school.
 *
 * WHY THE DATES AND NOT JUST THE RATE
 *
 * Because "92%" is not information a parent can act on, and "absent on the 3rd,
 * 4th and 17th of October" is. A percentage invites exactly one response — a
 * phone call to the office asking which days — and the office then reads the
 * dates down the phone from the same registers this screen is already holding.
 *
 * It also makes the record checkable. A parent who knows their child was in
 * school on the 17th can say so, and a super administrator can amend the
 * register with an audit entry against their name. A figure nobody can
 * interrogate is a figure that quietly becomes wrong.
 *
 * WHAT A FAMILY IS ALLOWED TO SEE
 *
 * A register is one document per class per day and it names every child who
 * was away that morning — so the security rule cannot filter it down to one
 * child. It grants the whole document to a family with a child in that class
 * (`readsClass`), and this screen shows only their own child's dates from it.
 * That is a deliberate and slightly uncomfortable trade, and it is why the
 * screen never renders another child's name.
 *
 * THE TERM IN PROGRESS, AND ONLY THAT
 *
 * This screen used to offer every term the school had ever run. Each one cost
 * roughly sixty register documents to redraw a figure that had not moved since
 * the term ended — the single most expensive thing a parent could tap, for the
 * least new information, on the slowest connection in the product.
 *
 * A finished term's attendance is already on its report card: present, absent
 * and days open, compiled at publish time and frozen there. So that is where a
 * parent reads it, and this screen answers the only question whose answer can
 * still change — how is my child doing THIS term. The day-by-day records
 * behind a closed term still exist and are still exportable by the office in
 * Settings; they are simply not worth re-reading on every visit by every
 * parent. See `src/lib/sealed.ts`.
 */

import { useT } from '@/lib/i18n';
import { Loading } from '@/components/brand/Loader';
import { useMemo } from 'react';
import { CalendarCheck, CalendarX2, Clock } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { ChildSwitcher } from '@/components/ChildSwitcher';
import {
  Alert,
  Card,
  EmptyState,
  StatTile,
  HintFooter,
} from '@/components/ui';
import { useChildren } from '@/hooks/useChildren';
import { useAsync } from '@/hooks/useAsync';
import { useSchool } from '@/context/SchoolContext';
import { getClassAttendance, summariseAttendance } from '@/lib/db';
import { formatLongDate } from '@/lib/format';
import { cn } from '@/lib/cn';

export default function FamilyAttendance() {
  const t = useT();
  const { startedTerms, currentTerm } = useSchool();
  const { children, selected, selectedId, select, loading, error } = useChildren();

  /*
   * The current term, full stop.
   *
   * `startedTerms` is still read so the screen can say how many closed terms
   * exist and point at where their figures live, but none of them is offered
   * as a choice and none of them is ever fetched.
   */
  const closedCount = useMemo(
    () => startedTerms.filter((t) => t.id !== currentTerm?.id).length,
    [startedTerms, currentTerm?.id],
  );
  const term = currentTerm;

  /*
   * Tagged with the child and term it belongs to.
   *
   * `useAsync` keeps the last result while the next loads, so switching child
   * rendered one sibling's absence dates under the other's name — on the one
   * screen in the app whose whole design note is about being careful with
   * whose data is shown.
   */
  const { data, loading: loadingDays } = useAsync(
    async () => {
      if (!selected || !term) return null;
      const days = await getClassAttendance(selected.classId, term.id);
      return {
        studentId: selected.id,
        termId: term.id,
        summary: summariseAttendance(selected.id, days, 0),
      };
    },
    [selected?.id, selected?.classId, term?.id],
    { handleError: true },
  );

  if (error) {
    return (
      <>
        <PageHeader title={t('Attendance')} />
        <Alert tone="critical" title={t('Could not load this')}>
          {error instanceof Error ? error.message : 'Check your connection and try again.'}
        </Alert>
      </>
    );
  }

  const summary =
    data && data.studentId === selected?.id && data.termId === term?.id ? data.summary : null;
  /* Not yet known for THIS child, which is not the same as "none". */
  const settling = Boolean(selected) && data !== null && summary === null;
  /*
   * `daysOpen: 0` means no register has been taken for this class this term —
   * which is a different thing from "your child attended nothing", and saying
   * the second when the first is true would be a serious accusation to make by
   * accident.
   */
  const noRegisters = summary !== null && summary !== undefined && summary.daysOpen === 0;

  return (
    <>
      <PageHeader title={t('Attendance')} />

      <div className="mb-5 space-y-3">
        {children.length > 1 && (
          <ChildSwitcher
            children={children}
            selectedId={selectedId}
            onSelect={select}
            loading={loading}
          />
        )}

        {/*
          A line, not a picker. The term is fixed, so a control offering one
          option would be furniture — but a parent arriving from last term's
          report card has to be told which term they are looking at.
        */}
        <p className="text-[12.5px] text-muted">
          {term?.name} · {term?.sessionName}
          {closedCount > 0 && ' — earlier terms are on their report cards'}
        </p>
      </div>

      {loading || loadingDays || settling ? (
        <div className="space-y-4">
          <Loading label={t('Loading')} />
        </div>
      ) : !selected ? (
        <EmptyState
          icon={<CalendarCheck size={22} />}
          title={t('No child is linked to this account')}
          description={t('Ask the school office to link your children to your sign-in.')}
        />
      ) : noRegisters ? (
        <EmptyState
          icon={<CalendarCheck size={22} />}
          title={t('No register has been taken yet this term')}
          description={`${selected.firstName}'s teacher marks the register each morning. Once they have, the days show up here.`}
        />
      ) : summary ? (
        <div className="space-y-5">
          {/* --------------------------------------------------- the figures */}
          <div className="gs-tiles grid gap-3 sm:grid-cols-4">
            <StatTile
              label={t('Attendance')}
              value={`${summary.rate}%`}
              tone={summary.rate >= 90 ? 'good' : summary.rate >= 80 ? 'warning' : 'critical'}
            />
            <StatTile label={t('Days present')} value={String(summary.present)} />
            <StatTile label={t('Days absent')} value={String(summary.absent)} />
            <StatTile label={t('Times late')} value={String(summary.late)} />
          </div>

          {summary.rate < 85 && (
            <Alert tone="warning" title={t('Below the usual threshold')}>
              {selected.firstName} has attended {summary.present} {t('of')} {summary.daysOpen} {t('days marked so far. Most schools expect 85% or better. If any of the days below is wrong, tell the school office — they can correct the register.')}
            </Alert>
          )}

          {/* ----------------------------------------------------- the days */}
          <Card>
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-primary">
              <CalendarX2 size={16} className="text-[#b3261e] dark:text-red-300" aria-hidden />
              {t('Days away')}
            </h2>

            {summary.absentDates?.length ? (
              <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
                {summary.absentDates.map((date) => (
                  <li key={date} className="flex items-center gap-3 py-2.5">
                    <span className="size-2 shrink-0 rounded-full bg-[#b3261e]" aria-hidden />
                    <span className="text-[13.5px] text-primary">{formatLongDate(date)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[13.5px] leading-relaxed text-secondary">
                {selected.firstName} has not missed a day this term.
              </p>
            )}
          </Card>

          {summary.lateDates?.length ? (
            <Card>
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-primary">
                <Clock size={16} className="text-gold-600 dark:text-gold-300" aria-hidden />
                {t('Days late')}
              </h2>
              <HintFooter>
                {t('Counted as present. Recorded separately so the school can see a pattern.')}
              </HintFooter>
              <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
                {summary.lateDates.map((date) => (
                  <li key={date} className="flex items-center gap-3 py-2.5">
                    <span className="size-2 shrink-0 rounded-full bg-gold-500" aria-hidden />
                    <span className="text-[13.5px] text-primary">{formatLongDate(date)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <p className={cn('text-[12.5px] leading-relaxed text-muted')}>
            {t('Counted out of the')} {summary.daysOpen} {t('day')}{summary.daysOpen === 1 ? '' : 's'} {t('a register has been taken this term, not out of the whole term — a day nobody marked is not a day anybody was absent.')}
          </p>
        </div>
      ) : null}
    </>
  );
}
