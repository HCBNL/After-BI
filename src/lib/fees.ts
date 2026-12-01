/**
 * School fees — the arithmetic, and nothing else.
 *
 * No imports, on purpose: `npm run check:fees` loads this file directly and
 * holds it to its sums. Everything that reads or writes lives in `db.ts`.
 *
 * THE ONE RULE
 *
 *   payable = schedule total − discount
 *   balance = payable − paid
 *
 * Nothing here is stored except `paid` and `discount` on the account; see
 * `FeeRecord` in `src/types/index.ts` for why.
 */

import type { FeeItem, FeeRecord, FeeSchedule, FeeStatus, SchoolBankAccount } from '@/types';

export const MAX_AMOUNT = 100_000_000;

/** Whole naira only. A typed "12,500" or "12500.00" is 12500; nonsense is NaN. */
export function parseNaira(raw: string | number): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? Math.round(raw) : NaN;
  const clean = raw.replace(/[₦,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return NaN;
  return Math.round(Number(clean));
}

export function sumItems(items: FeeItem[]): number {
  return items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
}

/**
 * A schedule's items, tidied and checked. Blank rows are dropped; anything
 * else wrong is refused with a sentence the bursar can act on.
 */
export function cleanItems(items: { label: string; amount: string | number }[]): FeeItem[] {
  const out: FeeItem[] = [];
  for (const [i, item] of items.entries()) {
    const label = String(item.label ?? '').trim();
    const blankAmount = String(item.amount ?? '').trim() === '';
    if (!label && blankAmount) continue;
    if (!label) throw new Error(`Item ${i + 1} needs a name.`);
    const amount = parseNaira(item.amount);
    if (!Number.isFinite(amount) || amount < 0) throw new Error(`“${label}” needs an amount in naira.`);
    if (amount > MAX_AMOUNT) throw new Error(`“${label}” is more than ₦100,000,000.`);
    out.push({ label: label.slice(0, 80), amount });
  }
  return out;
}

export interface FeeStanding {
  /** Schedule total. */
  total: number;
  discount: number;
  /** What this pupil is actually charged. */
  payable: number;
  paid: number;
  /** What is left. Negative means they have paid ahead. */
  balance: number;
  status: FeeStatus;
  /** 0–100, for a progress bar. */
  percent: number;
  overdue: boolean;
}

export function feeStanding(
  schedule: Pick<FeeSchedule, 'total' | 'dueDate'> | null | undefined,
  account: Pick<FeeRecord, 'paid' | 'discount'> | null | undefined,
  today = new Date().toISOString().slice(0, 10),
): FeeStanding {
  const total = schedule?.total ?? 0;
  const discount = Math.min(account?.discount ?? 0, total);
  const payable = Math.max(0, total - discount);
  const paid = account?.paid ?? 0;
  const balance = payable - paid;
  const status: FeeStatus = !schedule
    ? 'no-fees'
    : balance < 0
      ? 'overpaid'
      : balance === 0
        ? 'paid'
        : paid > 0
          ? 'part-paid'
          : 'unpaid';
  return {
    total,
    discount,
    payable,
    paid,
    balance,
    status,
    percent: payable > 0 ? Math.min(100, Math.round((paid / payable) * 100)) : status === 'paid' ? 100 : 0,
    overdue: Boolean(schedule?.dueDate && balance > 0 && today > schedule.dueDate),
  };
}

export const STATUS_LABEL: Record<FeeStatus, string> = {
  'no-fees': 'No fees set',
  unpaid: 'Not paid',
  'part-paid': 'Part paid',
  paid: 'Paid in full',
  overpaid: 'Paid ahead',
};

export const STATUS_TONE: Record<FeeStatus, 'neutral' | 'critical' | 'warning' | 'good' | 'info'> = {
  'no-fees': 'neutral',
  unpaid: 'critical',
  'part-paid': 'warning',
  paid: 'good',
  overpaid: 'info',
};

export function money(amount: number): string {
  const sign = amount < 0 ? '−' : '';
  return `${sign}₦${Math.abs(Math.round(amount)).toLocaleString('en-NG')}`;
}

/** R-2026-000123. The sequence is the school's; the year is when it was recorded. */
export function receiptNumber(sequence: number, when = new Date()): string {
  return `R-${when.getFullYear()}-${String(sequence).padStart(6, '0')}`;
}

export const CHANNEL_LABEL = { cash: 'Cash', 'bank-transfer': 'Bank transfer', pos: 'POS' } as const;

/* ---------------------------------------------------------- in words */

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function hundreds(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const tail = rest < 20 ? ONES[rest] : `${TENS[Math.floor(rest / 10)]}${rest % 10 ? `-${ONES[rest % 10]}` : ''}`;
  if (!h) return tail;
  return `${ONES[h]} hundred${tail ? ` and ${tail}` : ''}`;
}

/**
 * "Two hundred and fifty thousand naira only" — the line every Nigerian
 * receipt carries under the figures, because a figure can be altered with a
 * pen and a sentence cannot.
 */
export function nairaInWords(amount: number): string {
  let n = Math.round(Math.abs(amount));
  if (n === 0) return 'Zero naira only';
  const scales = ['', 'thousand', 'million', 'billion'];
  const parts: string[] = [];
  for (let i = 0; n > 0 && i < scales.length; i += 1) {
    const chunk = n % 1000;
    if (chunk) parts.unshift(`${hundreds(chunk)}${scales[i] ? ` ${scales[i]}` : ''}`);
    n = Math.floor(n / 1000);
  }
  // "one million, two hundred thousand and fifty" reads the way people write it.
  let words = parts.join(', ');
  const last = parts.at(-1) ?? '';
  if (parts.length > 1 && !last.includes('hundred') && !last.includes(' ')) {
    words = `${parts.slice(0, -1).join(', ')} and ${last}`;
  }
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} naira only`;
}

/* ------------------------------------------------------- the school's bank */

/**
 * Is there an account worth showing a parent?
 *
 * All three fields or none: a bank name with no number, or a number with no
 * name on the account, is worse than nothing — a parent either cannot pay
 * with it or, worse, pays into it and cannot prove to whom. So every surface
 * that prints the account asks this first and otherwise stays silent, rather
 * than printing a half-filled block with "—" in it.
 */
export function hasBankDetails(bank?: SchoolBankAccount | null): bank is SchoolBankAccount {
  return Boolean(bank?.bankName?.trim() && bank?.accountName?.trim() && bank?.accountNumber?.trim());
}

/**
 * An account number in the groups people read it in: 0123 456 789.
 *
 * A Nigerian NUBAN is ten digits and is read aloud, copied by hand and typed
 * into a banking app under time pressure. Unbroken, it is the single easiest
 * thing on a fee notice to get wrong. Grouping is presentation only — the
 * stored value keeps every character the school typed, so copy-to-clipboard
 * still yields the plain number.
 */
export function groupAccountNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 10) return raw.trim();
  return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
}
