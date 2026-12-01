const NAIRA = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  maximumFractionDigits: 0,
});

const NAIRA_PRECISE = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  minimumFractionDigits: 2,
});

export function naira(amount: number, precise = false): string {
  return (precise ? NAIRA_PRECISE : NAIRA).format(amount);
}

export function initials(...parts: (string | undefined)[]): string {
  return parts
    .filter(Boolean)
    .map((p) => p!.trim()[0]?.toUpperCase() ?? '')
    .slice(0, 2)
    .join('');
}

/* ------------------------------------------------------------------ dates */

const DATE_FMT = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
const DATE_LONG = new Intl.DateTimeFormat('en-NG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const TIME_FMT = new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit', hour12: true });

function toDate(input: string | number | Date): Date {
  return input instanceof Date ? input : new Date(input);
}

/**
 * Today, as `YYYY-MM-DD`, in the reader's own timezone.
 *
 * NOT `new Date().toISOString().slice(0, 10)`, which is the obvious version
 * and is wrong here. That returns the UTC date, and Nigeria is UTC+1 — so a
 * teacher opening the register at half past midnight would be handed
 * yesterday's date, and one opened at 00:30 on Monday would file against
 * Sunday. The register is keyed `${classId}_${date}` and that key is a
 * one-way door once submitted, so getting the day wrong is not a cosmetic
 * bug.
 *
 * Built from the local parts instead, which is the date the person is
 * actually living in whatever timezone the school is in.
 */
export function todayISO(when: Date = new Date()): string {
  const month = String(when.getMonth() + 1).padStart(2, '0');
  const day = String(when.getDate()).padStart(2, '0');
  return `${when.getFullYear()}-${month}-${day}`;
}

/** Is this date a Saturday or a Sunday? Schools do not open, so nothing is owed. */
export function isWeekend(iso: string): boolean {
  const day = new Date(`${iso}T12:00:00`).getDay();
  return day === 0 || day === 6;
}

export function formatDate(input?: string | number | Date | null): string {
  if (!input) return '-';
  const d = toDate(input);
  return Number.isNaN(d.getTime()) ? '-' : DATE_FMT.format(d);
}

export function formatLongDate(input?: string | number | Date | null): string {
  if (!input) return '-';
  const d = toDate(input);
  return Number.isNaN(d.getTime()) ? '-' : DATE_LONG.format(d);
}

export function formatDateTime(input?: string | number | Date | null): string {
  if (!input) return '-';
  const d = toDate(input);
  if (Number.isNaN(d.getTime())) return '-';
  return `${DATE_FMT.format(d)} · ${TIME_FMT.format(d)}`;
}

/** "3 days ago", "in 2 hours", "just now" */
export function relativeTime(input?: string | number | Date | null): string {
  if (!input) return '-';
  const d = toDate(input);
  if (Number.isNaN(d.getTime())) return '-';

  const diffMs = d.getTime() - Date.now();
  const abs = Math.abs(diffMs);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31_536_000_000],
    ['month', 2_592_000_000],
    ['week', 604_800_000],
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
  ];

  for (const [unit, ms] of units) {
    if (abs >= ms) return rtf.format(Math.round(diffMs / ms), unit);
  }
  return 'just now';
}

/** Nigerian mobile numbers: 0803 123 4567 */
export function formatPhone(raw?: string): string {
  if (!raw) return '-';
  const digits = raw.replace(/\D/g, '');
  const local = digits.startsWith('234') ? `0${digits.slice(3)}` : digits;
  if (local.length !== 11) return raw;
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

