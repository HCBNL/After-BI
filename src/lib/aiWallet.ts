/**
 * What is left of the money you put on the API key.
 *
 * WHOSE QUESTION THIS IS
 *
 * Not a school's. A school sees credits — one credit, one generation — and
 * that is the right unit for a head teacher, who neither knows nor should care
 * what a token is. This is the other side of the same meter: you bought $20 of
 * Anthropic API, the schools are spending it a draft at a time, and the only
 * thing you actually need to know is how much is left and roughly when it runs
 * out.
 *
 * WHY IT IS ITS OWN MODULE, IMPORTED BY ONE SCREEN
 *
 * Because nothing here should cost a parent anything. This file is imported
 * only by `src/pages/owner/OwnerWallet.tsx`, which is a lazily-loaded route
 * inside the owner's portal, so none of it reaches the bundle a teacher or a
 * family downloads. That is a deliberate constraint on where this may be used
 * and not merely how it happens to be arranged today: the moment a school
 * screen imports this, every school screen starts carrying the platform's
 * accounting.
 *
 * WHAT IT READS
 *
 * Two root collections, both owner-only, both tiny:
 *
 *   `aiSpend/{YYYY-MM}`   written by the server after every generation — the
 *                         real token counts, per month, with a per-school
 *                         breakdown. One document per month, so a year of
 *                         history is twelve reads and a normal visit is two.
 *   `aiTopUps/{id}`       what you paid, typed in by you. There is no way to
 *                         ask Anthropic what your balance is from here, so
 *                         this is the half only you can supply.
 *
 * Balance is therefore: what you said you paid, minus what the tokens cost at
 * the published price of the model that spent them. It is an estimate, and it
 * is labelled as one on the screen — but it is an estimate built from the real
 * token counts of every call this platform has ever made, not from a guess at
 * an average.
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit as fbLimit,
  query,
  setDoc,
} from 'firebase/firestore';
import { requireDb } from './firebase';
import { deadline } from './deadline';

const SPEND = 'aiSpend';
const TOPUPS = 'aiTopUps';

/* ------------------------------------------------------------------ prices */

/**
 * US dollars per MILLION tokens, as published by Anthropic.
 *
 * Kept as data, here, for one reason: prices change and models are added, and
 * when that happens this should be a one-line edit by somebody reading the
 * pricing page — not an archaeology exercise across three files. `api/
 * lesson-note.ts` stamps the model name onto each month's document, so a month
 * generated on Haiku stays costed at Haiku even after the platform moves on.
 *
 * `FALLBACK` is what an unrecognised model is costed at. It is deliberately
 * the expensive end: a balance that reads low when it is fine sends you to top
 * up a week early, and a balance that reads high when it is empty stops every
 * school mid-term. Only one of those is recoverable.
 */
export interface Price {
  /** $ per million input tokens. */
  input: number;
  /** $ per million output tokens. */
  output: number;
  label: string;
}

export const PRICES: Record<string, Price> = {
  'claude-haiku-4-5': { input: 1, output: 5, label: 'Claude Haiku 4.5' },
  'claude-sonnet-4-5': { input: 3, output: 15, label: 'Claude Sonnet 4.5' },
  'claude-sonnet-4-6': { input: 3, output: 15, label: 'Claude Sonnet 4.6' },
  'claude-opus-4-1': { input: 15, output: 75, label: 'Claude Opus 4.1' },
};

const FALLBACK: Price = { input: 3, output: 15, label: 'Unknown model (priced as Sonnet)' };

/** The price for a model id, matching on prefix so dated snapshots resolve. */
export function priceFor(model: string | undefined): Price {
  if (!model) return FALLBACK;
  const exact = PRICES[model];
  if (exact) return exact;
  const key = Object.keys(PRICES).find((k) => model.startsWith(k));
  return key ? PRICES[key] : FALLBACK;
}

/* -------------------------------------------------------------- the shapes */

export interface SpendMonth {
  /** `YYYY-MM` */
  month: string;
  model?: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  schools: Record<string, { calls?: number; inputTokens?: number; outputTokens?: number }>;
  /** Worked out here, not stored: price × tokens, in US dollars. */
  cost: number;
}

export interface TopUp {
  id: string;
  /** US dollars, as paid. */
  amount: number;
  /** ISO date. */
  at: string;
  note?: string;
}

/* --------------------------------------------------------------- the reads */

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function costOf(inputTokens: number, outputTokens: number, model?: string): number {
  const price = priceFor(model);
  return (inputTokens / 1_000_000) * price.input + (outputTokens / 1_000_000) * price.output;
}

function hydrateSpend(id: string, data: Record<string, unknown>): SpendMonth {
  const inputTokens = num(data.inputTokens);
  const outputTokens = num(data.outputTokens);
  const model = typeof data.model === 'string' ? data.model : undefined;
  return {
    month: typeof data.month === 'string' ? data.month : id,
    model,
    calls: num(data.calls),
    inputTokens,
    outputTokens,
    schools: (data.schools as SpendMonth['schools']) ?? {},
    cost: costOf(inputTokens, outputTokens, model),
  };
}

/** The last `months` calendar months of real usage, newest first. */
export async function listSpend(months = 13): Promise<SpendMonth[]> {
  const ids: string[] = [];
  const cursor = new Date();
  for (let i = 0; i < months; i += 1) {
    ids.push(cursor.toISOString().slice(0, 7));
    cursor.setMonth(cursor.getMonth() - 1);
  }

  const settled = await Promise.allSettled(
    ids.map((id) => deadline(getDoc(doc(requireDb(), SPEND, id)), 10_000, 'API usage')),
  );

  const rows: SpendMonth[] = [];
  settled.forEach((outcome, index) => {
    if (outcome.status !== 'fulfilled' || !outcome.value.exists()) return;
    rows.push(hydrateSpend(ids[index], outcome.value.data() as Record<string, unknown>));
  });

  return rows.sort((a, b) => b.month.localeCompare(a.month));
}

export async function listTopUps(): Promise<TopUp[]> {
  const snap = await deadline(
    getDocs(query(collection(requireDb(), TOPUPS), fbLimit(200))),
    12_000,
    'Your top-ups',
  );
  return snap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        amount: num(data.amount),
        at: typeof data.at === 'string' ? data.at : '',
        note: typeof data.note === 'string' && data.note ? data.note : undefined,
      };
    })
    .sort((a, b) => (b.at || '').localeCompare(a.at || ''));
}

export async function addTopUp(amount: number, at: string, note?: string): Promise<TopUp> {
  const id = `t-${Date.now().toString(36)}`;
  const row: TopUp = { id, amount, at, note: note?.trim() || undefined };
  await deadline(
    setDoc(
      doc(requireDb(), TOPUPS, id),
      Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)),
    ),
    12_000,
    'Saving the top-up',
  );
  return row;
}

export async function removeTopUp(id: string): Promise<void> {
  await deadline(deleteDoc(doc(requireDb(), TOPUPS, id)), 12_000, 'Removing the top-up');
}

/* ------------------------------------------------------------ the maths */

export interface Wallet {
  /** Everything you have told this screen you paid, in US dollars. */
  paid: number;
  /** What the tokens have cost, at each month's own model price. */
  spent: number;
  /** What should be left on the key. */
  balance: number;
  /** Generations made, all time. */
  calls: number;
  inputTokens: number;
  outputTokens: number;
  /**
   * The observed cost of one generation — total spend over total calls.
   *
   * This is the number worth trusting on the whole screen, because it is
   * measured rather than assumed. A guess at "about two cents a draft" is
   * wrong the moment a teacher starts pasting long existing notes in as
   * context; this moves with whatever they are actually doing.
   *
   * Null until something has been generated. A screen showing "$0.00 per
   * draft" on day one would be a confident lie.
   */
  perCall: number | null;
  /** How many more drafts the balance buys, at the observed rate. */
  callsLeft: number | null;
  /** Average spend per day over the window below. */
  perDay: number | null;
  /** Days of balance left at that rate. */
  daysLeft: number | null;
  /** The date it runs out, if the current rate holds. */
  runsOut: Date | null;
  /** Spend in the last 30 days — what `perDay` is measured over. */
  recent: number;
  /** True once the balance is inside the warning band. */
  low: boolean;
}

/** Below this fraction of the last top-up, say so loudly. */
const LOW_FRACTION = 0.2;
/** …or below this many dollars outright, whichever is hit first. */
const LOW_DOLLARS = 3;

export function buildWallet(spend: SpendMonth[], topUps: TopUp[]): Wallet {
  const paid = topUps.reduce((sum, t) => sum + t.amount, 0);
  const spent = spend.reduce((sum, m) => sum + m.cost, 0);
  const calls = spend.reduce((sum, m) => sum + m.calls, 0);
  const inputTokens = spend.reduce((sum, m) => sum + m.inputTokens, 0);
  const outputTokens = spend.reduce((sum, m) => sum + m.outputTokens, 0);
  const balance = paid - spent;

  const perCall = calls > 0 ? spent / calls : null;
  const callsLeft = perCall && perCall > 0 ? Math.max(0, Math.floor(balance / perCall)) : null;

  /*
   * The burn rate, measured over this month and last.
   *
   * Not over all time, which would be flattened by however many quiet months
   * preceded the schools actually adopting the feature, and not over this
   * month alone, which on the 2nd of the month is two days of evidence
   * projected across a term. Two months is enough to survive a school holiday
   * without pretending the holiday is the new normal.
   */
  const now = new Date();
  const thisMonth = now.toISOString().slice(0, 7);
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().slice(0, 7);
  const recent = spend
    .filter((m) => m.month === thisMonth || m.month === prev)
    .reduce((sum, m) => sum + m.cost, 0);

  /* Days covered by that window: last month in full plus today's date. */
  const daysInPrev = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  const windowDays = daysInPrev + now.getDate();
  const perDay = recent > 0 ? recent / windowDays : null;

  const daysLeft = perDay && perDay > 0 ? Math.max(0, Math.floor(balance / perDay)) : null;
  const runsOut =
    daysLeft !== null && Number.isFinite(daysLeft)
      ? new Date(now.getTime() + daysLeft * 86_400_000)
      : null;

  const lastTopUp = topUps[0]?.amount ?? 0;
  const low =
    paid > 0 && (balance <= LOW_DOLLARS || (lastTopUp > 0 && balance <= lastTopUp * LOW_FRACTION));

  return {
    paid,
    spent,
    balance,
    calls,
    inputTokens,
    outputTokens,
    perCall,
    callsLeft,
    perDay,
    daysLeft,
    runsOut,
    recent,
    low,
  };
}

/** `$12.34`, or `$0.0182` when the figure is small enough that cents hide it. */
export function usd(value: number): string {
  const sign = value < 0 ? '-' : '';
  const n = Math.abs(value);
  if (n > 0 && n < 0.01) return `${sign}$${n.toFixed(4)}`;
  return `${sign}$${n.toFixed(2)}`;
}

export function tokens(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(value);
}
