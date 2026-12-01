/**
 * CRM — the schools field staff visit, and what happened at each visit.
 *
 * STANDALONE ON PURPOSE
 *
 * Nothing in here reads or writes a school's records. It lives in its own two
 * root collections, `crmProspects` and `crmVisits`, which sit outside the
 * `schools/{schoolId}` tenant tree entirely and have their own block in
 * `firestore.rules`. No other module imports this one except the CRM screens,
 * and nothing here imports anything school-scoped. Delete those two
 * collections and the rest of GetSchool does not notice.
 *
 * A "prospect" is a school a field staff member is selling to — never a
 * tenant. The field is called `prospectId`, not `schoolId`, so the two can
 * never be confused in a query or a rule.
 *
 * WHO SEES WHAT (enforced in `firestore.rules`, not just here)
 *
 *   · Field staff (`agent`) see and write only their own schools and visits.
 *   · The owner sees everyone's, and may add notes to any school.
 *
 * KEPT LIGHT
 *
 * Every list is a bounded query (`limit`), notes have character limits, and
 * a school's timeline is capped. Two composite indexes, both in
 * `firestore.indexes.json`.
 */

import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
} from 'firebase/firestore';
import { requireDb } from './firebase';
import { todayISO } from './format';

export const CRM = {
  prospects: 'crmProspects',
  visits: 'crmVisits',
} as const;

/* ------------------------------------------------------------- vocabulary */

export const STAGES = [
  { id: 'new', label: 'First contact' },
  { id: 'interested', label: 'Interested' },
  { id: 'demo', label: 'Demo done' },
  { id: 'proposal', label: 'Proposal sent' },
  { id: 'negotiating', label: 'Negotiating' },
  { id: 'won', label: 'Signed up' },
  { id: 'lost', label: 'Not interested' },
] as const;
export type Stage = (typeof STAGES)[number]['id'];

export const INTEREST = [
  { id: 'hot', label: 'Hot' },
  { id: 'warm', label: 'Warm' },
  { id: 'cold', label: 'Cold' },
] as const;
export type Interest = (typeof INTEREST)[number]['id'];

export const KINDS = [
  { id: 'visit', label: 'School visit' },
  { id: 'call', label: 'Phone call' },
  { id: 'demo', label: 'Demo' },
  { id: 'message', label: 'WhatsApp / message' },
  { id: 'note', label: 'Note' },
] as const;
export type VisitKind = (typeof KINDS)[number]['id'];

export const CATEGORIES = ['Nursery & Primary', 'Secondary', 'Nursery to Secondary', 'Other'] as const;

export const LIMITS = {
  name: 120,
  address: 200,
  area: 60,
  state: 40,
  contactName: 80,
  contactRole: 60,
  contactPhone: 30,
  feedback: 1000,
  nextStep: 200,
  lastNote: 160,
} as const;

/** How much any one list fetches. A list is a page, never "everything". */
export const PAGE = 150;
const TIMELINE_CAP = 100;

export const stageLabel = (id?: string) => STAGES.find((s) => s.id === id)?.label ?? 'First contact';
export const interestLabel = (id?: string) => INTEREST.find((s) => s.id === id)?.label ?? 'Warm';
export const kindLabel = (id?: string) => KINDS.find((s) => s.id === id)?.label ?? 'Visit';

/* ------------------------------------------------------------------ shapes */

export interface Prospect {
  id: string;
  name: string;
  nameLower: string;
  address?: string;
  area?: string;
  /**
   * WHERE IT IS, AS A CODE AND A NAME FROM A LIST.
   *
   * `countryCode` is an ISO code from `lib/curricula/countries.ts` and `state`
   * is one of that country's first-level divisions from `lib/places.ts` — a
   * State in Nigeria, a County in Kenya, a Region in Ghana. Both are chosen,
   * never typed, so the CRM can actually be grouped by place. See the note at
   * the top of `lib/places.ts` for why that is worth insisting on.
   *
   * Both optional, because every prospect filed before this had neither and a
   * row with no country must still read.
   */
  countryCode?: string;
  state?: string;
  category?: string;
  pupils?: number;
  contactName?: string;
  contactRole?: string;
  contactPhone?: string;
  stage: Stage;
  interest: Interest;
  /** yyyy-mm-dd, or '' for none. */
  nextDate: string;
  /** The field staff member this school belongs to. */
  agentUid: string;
  agentName: string;
  createdAt: string;
  updatedAt: string;
  lastVisitDate?: string;
  lastNote?: string;
  visitCount: number;
}

export interface Visit {
  id: string;
  prospectId: string;
  prospectName: string;
  /** Whose school it is. */
  agentUid: string;
  agentName: string;
  /** Who wrote this entry: the agent, or the owner adding a note. */
  byUid: string;
  byName: string;
  /** yyyy-mm-dd, the day it happened. */
  date: string;
  kind: VisitKind;
  feedback: string;
  stage: Stage;
  interest: Interest;
  nextStep?: string;
  nextDate: string;
  createdAt: string;
  /** Trip expense they claim for this visit, in naira (transport etc.). */
  expense?: number;
  /** What the owner decided to pay, if different. Pay this, not `expense`. */
  approvedExpense?: number;
}

/** What a visit's trip costs the company: the owner's figure when set, otherwise the claim. */
export const tripCost = (v: Pick<Visit, 'expense' | 'approvedExpense'>) => v.approvedExpense ?? v.expense ?? 0;

/** The hint in the expense box. Trips usually run ₦2,000–₦5,000. */
export const EXPENSE_HINT = 2000;
export const EXPENSE_MAX = 500000;

export interface Me {
  uid: string;
  name: string;
  isOwner: boolean;
}

export type ProspectInput = Pick<
  Prospect,
  | 'name'
  | 'address'
  | 'area'
  | 'countryCode'
  | 'state'
  | 'category'
  | 'pupils'
  | 'contactName'
  | 'contactRole'
  | 'contactPhone'
>;

export type VisitInput = Pick<Visit, 'date' | 'kind' | 'feedback' | 'stage' | 'interest' | 'nextStep' | 'nextDate' | 'expense'>;

/* ----------------------------------------------------------------- helpers */

const clip = (value: string | undefined, max: number) => (value ?? '').trim().slice(0, max);

function cleanProspect(input: ProspectInput): Omit<ProspectInput, never> & { nameLower: string } {
  const name = clip(input.name, LIMITS.name);
  const pupils = Number(input.pupils);
  return {
    name,
    nameLower: name.toLowerCase(),
    address: clip(input.address, LIMITS.address) || undefined,
    area: clip(input.area, LIMITS.area) || undefined,
    /* Both come from a fixed list, so they are stored as given rather than
       title-cased or otherwise "tidied": the list is the spelling. */
    countryCode: clip(input.countryCode, 2) || undefined,
    state: clip(input.state, LIMITS.state) || undefined,
    category: input.category || undefined,
    pupils: Number.isFinite(pupils) && pupils > 0 ? Math.min(Math.round(pupils), 100000) : undefined,
    contactName: clip(input.contactName, LIMITS.contactName) || undefined,
    contactRole: clip(input.contactRole, LIMITS.contactRole) || undefined,
    contactPhone: clip(input.contactPhone, LIMITS.contactPhone) || undefined,
  };
}

function cleanVisit(input: VisitInput) {
  return {
    date: /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : todayISO(),
    kind: input.kind,
    feedback: clip(input.feedback, LIMITS.feedback),
    stage: input.stage,
    interest: input.interest,
    nextStep: clip(input.nextStep, LIMITS.nextStep) || undefined,
    nextDate: /^\d{4}-\d{2}-\d{2}$/.test(input.nextDate) ? input.nextDate : '',
    expense: cleanAmount(input.expense),
  };
}

function cleanAmount(value: unknown): number | undefined {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, EXPENSE_MAX) : undefined;
}

/** Owner only: set what will actually be paid for a visit's trip. Empty puts the claim back. */
export async function setApprovedExpense(visitId: string, amount: number | null): Promise<void> {
  const n = amount === null ? undefined : cleanAmount(amount);
  await updateDoc(doc(requireDb(), CRM.visits, visitId), {
    approvedExpense: n === undefined ? (amount === 0 ? 0 : deleteField()) : n,
  });
}

const asProspect = (id: string, data: Record<string, unknown>) => ({ ...(data as Omit<Prospect, 'id'>), id });
const asVisit = (id: string, data: Record<string, unknown>) => ({ ...(data as Omit<Visit, 'id'>), id });

/** Newest first: by the day it happened, then by when it was written. */
export function byNewest(a: Visit, b: Visit): number {
  return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
}

/* ------------------------------------------------------------------- reads */

/**
 * Schools, most recently touched first.
 *
 * Field staff always pass their own uid — the rule refuses a query that could
 * return someone else's. The owner passes a uid to look at one person, or
 * nothing for everyone.
 */
export async function listProspects(agentUid: string | null, max = PAGE): Promise<Prospect[]> {
  const parts: QueryConstraint[] = [];
  if (agentUid) parts.push(where('agentUid', '==', agentUid));
  parts.push(orderBy('updatedAt', 'desc'), limit(max));
  const snap = await getDocs(query(collection(requireDb(), CRM.prospects), ...parts));
  return snap.docs.map((d) => asProspect(d.id, d.data()));
}

/**
 * Visits and notes, newest first, optionally inside a date range.
 *
 * `toDate` is inclusive, and the two bounds are on the same field, so this is
 * still one range filter as far as Firestore is concerned — the index in
 * `firestore.indexes.json` covers it unchanged.
 */
export async function listVisits(
  agentUid: string | null,
  fromDate: string | null,
  max = PAGE,
  toDate: string | null = null,
): Promise<Visit[]> {
  const parts: QueryConstraint[] = [];
  if (agentUid) parts.push(where('agentUid', '==', agentUid));
  if (fromDate) parts.push(where('date', '>=', fromDate));
  if (toDate) parts.push(where('date', '<=', toDate));
  parts.push(orderBy('date', 'desc'), limit(max));
  const snap = await getDocs(query(collection(requireDb(), CRM.visits), ...parts));
  return snap.docs.map((d) => asVisit(d.id, d.data())).sort(byNewest);
}

/** One school by id — for an activity entry whose school is not in the loaded page. */
export async function getProspect(id: string): Promise<Prospect | null> {
  const snap = await getDoc(doc(requireDb(), CRM.prospects, id));
  return snap.exists() ? asProspect(snap.id, snap.data()) : null;
}

/**
 * One school's timeline.
 *
 * Equality filters only, sorted here: that needs no composite index. Field
 * staff add their own uid, because the rule only lets them list their own.
 */
export async function listTimeline(prospect: Prospect, me: Me): Promise<Visit[]> {
  const parts: QueryConstraint[] = [where('prospectId', '==', prospect.id)];
  if (!me.isOwner) parts.push(where('agentUid', '==', me.uid));
  parts.push(limit(TIMELINE_CAP));
  const snap = await getDocs(query(collection(requireDb(), CRM.visits), ...parts));
  return snap.docs.map((d) => asVisit(d.id, d.data())).sort(byNewest);
}

/* ------------------------------------------------------------------ writes */

/**
 * A new school and its first visit, in one atomic write.
 * The school belongs to whoever logs it.
 */
export async function createProspect(me: Me, school: ProspectInput, visit: VisitInput): Promise<Prospect> {
  const db = requireDb();
  const now = new Date().toISOString();
  const v = cleanVisit(visit);
  const s = cleanProspect(school);
  if (!s.name) throw new Error('Type the school’s name.');

  const pRef = doc(collection(db, CRM.prospects));
  const prospect: Omit<Prospect, 'id'> = {
    ...s,
    stage: v.stage,
    interest: v.interest,
    nextDate: v.nextDate,
    agentUid: me.uid,
    agentName: me.name,
    createdAt: now,
    updatedAt: now,
    lastVisitDate: v.date,
    lastNote: v.feedback.slice(0, LIMITS.lastNote) || undefined,
    visitCount: 1,
  };

  const batch = writeBatch(db);
  batch.set(pRef, prospect);
  batch.set(doc(collection(db, CRM.visits)), {
    ...v,
    prospectId: pRef.id,
    prospectName: s.name,
    agentUid: me.uid,
    agentName: me.name,
    byUid: me.uid,
    byName: me.name,
    createdAt: now,
  });
  await batch.commit();
  return { ...prospect, id: pRef.id };
}

/** Another visit or note on a school already in the list. */
export async function addVisit(me: Me, prospect: Prospect, visit: VisitInput): Promise<void> {
  const db = requireDb();
  const now = new Date().toISOString();
  const v = cleanVisit(visit);
  if (!v.feedback) throw new Error('Write what happened — a line is enough.');

  const batch = writeBatch(db);
  batch.set(doc(collection(db, CRM.visits)), {
    ...v,
    prospectId: prospect.id,
    prospectName: prospect.name,
    agentUid: prospect.agentUid,
    agentName: prospect.agentName,
    byUid: me.uid,
    byName: me.name,
    createdAt: now,
  });
  /* The school card carries the latest state, so a list never has to read timelines. */
  const newer = !prospect.lastVisitDate || v.date >= prospect.lastVisitDate;
  batch.update(doc(db, CRM.prospects, prospect.id), {
    updatedAt: now,
    visitCount: increment(1),
    ...(newer
      ? {
          stage: v.stage,
          interest: v.interest,
          nextDate: v.nextDate,
          lastVisitDate: v.date,
          lastNote: v.feedback.slice(0, LIMITS.lastNote),
        }
      : {}),
  });
  await batch.commit();
}

/** Correct a school's details. Who it belongs to never changes. */
export async function updateProspect(prospect: Prospect, school: ProspectInput): Promise<void> {
  const s = cleanProspect(school);
  if (!s.name) throw new Error('Type the school’s name.');
  /* A field emptied on the form is removed from the document, not left behind. */
  const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  for (const [key, value] of Object.entries(s)) patch[key] = value === undefined ? deleteField() : value;
  await updateDoc(doc(requireDb(), CRM.prospects, prospect.id), patch);
}

/** Owner only (the rule says so): the school and every entry on it. */
export async function deleteProspect(prospect: Prospect): Promise<void> {
  const db = requireDb();
  const snap = await getDocs(
    query(collection(db, CRM.visits), where('prospectId', '==', prospect.id), limit(450)),
  );
  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, CRM.prospects, prospect.id));
  await batch.commit();
}

/* ------------------------------------------------------------------ dates */

export function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return todayISO(d);
}

/*
 * THE MONTH HELPERS THAT WERE HERE HAVE MOVED.
 *
 * A period is a year and an optional month now, not a `yyyy-mm` string, and
 * the type, the range and the labels live beside the control that produces
 * them — `src/components/MonthPicker.tsx`. They were only ever used by the
 * CRM screen, and a date vocabulary split across a data module and a picker
 * is how the two drift apart.
 */

/** "Thu 8 Oct 2026" from "2026-10-08", read as a local day (not UTC midnight). */
export function prettyDay(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}
