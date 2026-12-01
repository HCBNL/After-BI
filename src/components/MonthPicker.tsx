/**
 * A year, then a month inside it — or the whole year — as a small calendar.
 *
 * WHAT IT REPLACED, TWICE
 *
 * First a single dropdown holding "November 2026, October 2026, September
 * 2026…" eighteen deep. That failed for two reasons which are really one:
 * it grows by a row every month and repeats the year on every one of them,
 * and it has no row at all for "the whole of 2026", which is the question an
 * owner asks in January.
 *
 * Then a pair of plain dropdowns, year and month. Correct, and dull: picking
 * a month meant opening a list of twelve words and reading down it, when the
 * twelve are a shape everybody has known since they were six. A calendar
 * shows all twelve at once and you hit the one you want — one glance, one
 * tap, and you can see where you are in the year while you do it.
 *
 * HOW IT IS LAID OUT, AND WHY
 *
 *   · The button says the period and nothing else, with a `Now` chip when it
 *     is the current month. That chip is the whole reason the control can be
 *     left alone: somebody glancing at a screenshot can tell whether they are
 *     looking at live figures or at history.
 *   · Inside, the year has arrows AND its two neighbours in a row beneath it.
 *     The arrows are for stepping; the neighbours are for the move that is
 *     actually made most often, "last year", without aiming at a 9px chevron.
 *   · Twelve months, three across — the shape of a wall calendar. Short names,
 *     because "Jan" is unambiguous and "January" makes the grid a list again.
 *   · `Whole year` sits under the grid, full width. It belongs to the year
 *     above it, not among the months, and the figures it produces answer a
 *     different question from any single month's.
 *
 * NOTHING IN THE FUTURE IS OFFERED
 *
 * No year after this one and, in this year, no month after this one. There is
 * no work logged in a month that has not happened, so a month that can only
 * ever show zero is a trap rather than a choice — it is drawn, greyed, in its
 * place in the grid, because a calendar with holes in it is harder to read
 * than one with quiet squares.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';

/**
 * A stretch of time this control can name.
 *
 * `month` is 1–12, or null for the whole year. Null rather than a magic 0 or
 * 13 because "the whole year" is genuinely the absence of a month, and code
 * that forgets to handle it then fails loudly instead of silently reading
 * January.
 */
export interface Period {
  year: number;
  month: number | null;
}

/** The month we are in. */
export function thisPeriod(): Period {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/**
 * The first and last day of the period, inclusive, as `yyyy-mm-dd`.
 *
 * Day 0 of the following month is the last day of this one, which is how this
 * knows about February and about leap years without being told.
 */
export function periodRange(p: Period): { from: string; to: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  if (p.month === null) return { from: `${p.year}-01-01`, to: `${p.year}-12-31` };
  const last = new Date(p.year, p.month, 0).getDate();
  return { from: `${p.year}-${pad(p.month)}-01`, to: `${p.year}-${pad(p.month)}-${pad(last)}` };
}

const locale = (lang: string) => (lang === 'fr' ? 'fr-FR' : 'en-GB');

/** "October 2026", or "2026" for a whole year. */
export function periodLabel(p: Period, lang = 'en'): string {
  if (p.month === null) return String(p.year);
  return new Date(p.year, p.month - 1, 1).toLocaleDateString(locale(lang), { month: 'long', year: 'numeric' });
}

/** Stable across renders, for a `useAsync` key or a dependency list. */
export const periodKey = (p: Period): string => `${p.year}-${p.month ?? 'all'}`;

/** True when the period is the month we are actually in. */
export function isNow(p: Period): boolean {
  const now = thisPeriod();
  return p.year === now.year && p.month === now.month;
}

export function MonthPicker({
  value,
  onChange,
  /**
   * The earliest year to offer.
   *
   * The year the records begin, not an arbitrary window: offering 2019 to
   * somebody whose first visit was logged in 2026 is six dead choices, and
   * cutting the list to "the last three years" hides data that is still
   * there.
   */
  since,
  className,
}: {
  value: Period;
  onChange: (next: Period) => void;
  since?: number;
  className?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  const now = new Date();
  const thisYear = now.getFullYear();
  const thisMonthNumber = now.getMonth() + 1;
  const floor = Math.min(since ?? thisYear, value.year, thisYear);

  /*
   * The year the PANEL is showing, which is not the same as the year that is
   * chosen. Stepping to 2025 to look at what is there must not change the
   * figures on the screen behind — nothing is applied until a month is
   * pressed. It resyncs whenever the panel opens, so it never opens on a year
   * the person has since moved away from.
   */
  const [shownYear, setShownYear] = useState(value.year);
  useEffect(() => {
    if (open) setShownYear(value.year);
  }, [open, value.year]);

  /* Close on a click anywhere else, and on Escape. */
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const months = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const m = i + 1;
        return {
          m,
          short: new Date(2000, i, 1).toLocaleDateString(undefined, { month: 'short' }),
          long: new Date(2000, i, 1).toLocaleDateString(undefined, { month: 'long' }),
          /* A month that has not happened has nothing in it. */
          ahead: shownYear === thisYear && m > thisMonthNumber,
        };
      }),
    [shownYear, thisYear, thisMonthNumber],
  );

  const pick = (next: Period) => {
    setOpen(false);
    onChange(next);
  };

  const label = periodLabel(value);
  const current = isNow(value);

  return (
    <div ref={wrap} className={cn('relative min-w-0', className)}>
      <button
        type="button"
        onClick={() => setOpen((was) => !was)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex h-10 w-full items-center gap-1.5 rounded-xl border border-hairline surface-card px-2.5 text-left transition-colors hover:bg-[var(--surface-sunken)]"
      >
        <CalendarDays size={16} aria-hidden className="shrink-0 text-muted" />
        {/* Everything beside the label is `shrink-0`, so the label is the
            only thing that can give — and at the widths this is used at it
            never has to. The truncate is the safety net, not the plan. */}
        <span className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-primary">{label}</span>
        {current && (
          /* Not decoration: it is how somebody can tell live figures from
             history at a glance, in the app or in a screenshot of it. */
          <span className="shrink-0 rounded-full bg-[#0ca30c]/12 px-1.5 py-0.5 text-[10.5px] font-bold text-[#0a7a0a] dark:text-[#4ec54e]">
            {t('Now')}
          </span>
        )}
        <ChevronDown
          size={15}
          aria-hidden
          className={cn('shrink-0 text-muted transition-transform duration-150', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('Choose a month')}
          /*
            Left-aligned to the button and width-capped to the viewport, so a
            300px panel under a control near the right edge of a 360px screen
            still lands on the screen.
          */
          className="absolute left-0 top-full z-[55] mt-1.5 w-[min(19rem,calc(100vw-1.5rem))] rounded-2xl border border-hairline surface-card p-3 shadow-[var(--shadow-pop)] animate-[slide-down_0.14s_cubic-bezier(0.16,1,0.3,1)_both]"
        >
          {/* ------------------------------------------------------- the year */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={shownYear <= floor}
              onClick={() => setShownYear(shownYear - 1)}
              aria-label={t('The year before')}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-[var(--surface-sunken)] hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <ChevronLeft size={16} aria-hidden />
            </button>
            <p className="text-[17px] font-extrabold tabular text-primary">{shownYear}</p>
            <button
              type="button"
              disabled={shownYear >= thisYear}
              onClick={() => setShownYear(shownYear + 1)}
              aria-label={t('The year after')}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-[var(--surface-sunken)] hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <ChevronRight size={16} aria-hidden />
            </button>
          </div>

          {/* The two neighbours, for the jump that is actually made. */}
          <div className="mt-1 flex items-center justify-center gap-1.5">
            {[shownYear - 1, shownYear, shownYear + 1].map((y) => {
              const reachable = y >= floor && y <= thisYear;
              const here = y === shownYear;
              return (
                <button
                  key={y}
                  type="button"
                  disabled={!reachable}
                  onClick={() => setShownYear(y)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-[12.5px] font-bold tabular transition-colors',
                    here
                      ? 'surface-sunken text-primary'
                      : reachable
                        ? 'text-muted hover:bg-[var(--surface-sunken)] hover:text-primary'
                        : 'text-muted opacity-35',
                  )}
                >
                  {y}
                </button>
              );
            })}
          </div>

          {/* ----------------------------------------------------- the months */}
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {months.map(({ m, short, long, ahead }) => {
              const chosen = value.year === shownYear && value.month === m;
              const isThisMonth = shownYear === thisYear && m === thisMonthNumber;
              return (
                <button
                  key={m}
                  type="button"
                  disabled={ahead}
                  onClick={() => pick({ year: shownYear, month: m })}
                  aria-label={`${long} ${shownYear}`}
                  aria-pressed={chosen}
                  className={cn(
                    'relative rounded-xl py-2.5 text-[13px] font-bold capitalize transition-colors',
                    chosen && 'bg-brand-600 text-white shadow-card hover:bg-brand-700',
                    !chosen && ahead && 'text-muted opacity-35',
                    !chosen && !ahead && 'text-secondary hover:bg-[var(--surface-sunken)] hover:text-primary',
                  )}
                >
                  {short}
                  {/* A dot on today's month, so the grid says where "now" is
                      even while you are looking at another year. */}
                  {isThisMonth && !chosen && (
                    <span
                      aria-hidden
                      className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-brand-600 dark:bg-brand-400"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* ------------------------------------------------------ the whole */}
          <button
            type="button"
            onClick={() => pick({ year: shownYear, month: null })}
            aria-pressed={value.year === shownYear && value.month === null}
            className={cn(
              'mt-2 w-full rounded-xl border py-2 text-[12.5px] font-bold transition-colors',
              value.year === shownYear && value.month === null
                ? 'border-brand-600 bg-brand-600 text-white hover:bg-brand-700'
                : 'border-hairline text-secondary hover:bg-[var(--surface-sunken)] hover:text-primary',
            )}
          >
            {t('All of {year}', { year: shownYear })}
          </button>
        </div>
      )}
    </div>
  );
}
