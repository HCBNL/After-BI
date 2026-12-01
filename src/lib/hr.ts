/**
 * HR — salaries, resumption dates, holidays, and clock in / clock out for
 * GetSchool's own staff (field staff, role `agent`). The owner runs it.
 *
 * STANDALONE, like the CRM: four root collections (`hrStaff`, `hrHolidays`,
 * `hrAttendance`, `hrSettings`) that touch nothing under `schools/`, with
 * their own block in `firestore.rules`. The arithmetic lives in `payroll.ts`.
 *
 * Clock times are SERVER timestamps, and the rule checks that a clock-in is
 * for today (Lagos) and stamped now, so nobody can clock in for yesterday or
 * from a phone with its date set wrong. Only the owner can mark a day by hand.
 *
 * Bounded reads: one pay period of attendance at a time, staff and holiday
 * lists capped.
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { requireDb } from './firebase';
import { DEFAULT_CYCLE_START, DEFAULT_PAY_DAY, dayNumber, dayString, type PayRules } from './payroll';

export const HR = {
  staff: 'hrStaff',
  holidays: 'hrHolidays',
  attendance: 'hrAttendance',
  settings: 'hrSettings',
  reissues: 'hrReissues',
} as const;

/* ------------------------------------------------------------------ shapes */

/** PayRules without the holidays, which live in their own collection. */
export type HrSettings = Omit<PayRules, 'holidays'>;

/**
 * Defaults, and what GetSchool started with: cycles of 24th → 23rd, paid on
 * the 25th, October 2026 paid on the 24th, and everyone counted present up to
 * 10 October 2026 because clocking in started on the 11th.
 */
export const DEFAULT_SETTINGS: HrSettings = {
  payDay: DEFAULT_PAY_DAY,
  cycleStart: DEFAULT_CYCLE_START,
  overrides: { '2026-10': '2026-10-24' },
  /* Off: the owner marks days present himself (one tap per person in HR). */
  autoUntil: '',
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export interface HrStaff {
  /** = the user's uid. */
  id: string;
  name: string;
  /** Monthly, in naira. */
  salary: number;
  /** yyyy-mm-dd */
  resumption: string;
  active: boolean;
  /** No clock-in needed: every working day from resumption counts as present. */
  autoPresent?: boolean;
  updatedAt: string;
}

export interface Holiday {
  /** = the date, yyyy-mm-dd. */
  id: string;
  name: string;
}

export interface Attendance {
  id: string;
  uid: string;
  name: string;
  /** yyyymmdd */
  day: number;
  date: string;
  inAt?: Date;
  outAt?: Date;
  /** Marked present by the owner rather than clocked. */
  manual: boolean;
  /** Times corrected by the owner. */
  edited: boolean;
  /** Granted through an approved reissue request. */
  reissue: boolean;
  /**
   * Marked absent by the owner: this day is not worked and not paid, whatever
   * else is true of it — a clock-in, or the automatic present before clocking
   * started. It also stops the person clocking in again that day.
   */
  absent: boolean;
}

/**
 * A reissue: a staff member asking for a missed day to be counted. The owner
 * approves (the day turns present, marked as a reissue) or declines it.
 * One per person per day, id `{uid}_{yyyymmdd}`.
 */
export interface Reissue {
  id: string;
  uid: string;
  name: string;
  day: number;
  date: string;
  reason: string;
  status: 'pending' | 'approved' | 'declined';
  createdAt: string;
  decidedAt?: string;
}

const toDate = (t: unknown) => (t && typeof (t as Timestamp).toDate === 'function' ? (t as Timestamp).toDate() : undefined);

function asAttendance(id: string, data: Record<string, unknown>): Attendance {
  const day = Number(data.day);
  return {
    id,
    uid: String(data.uid ?? ''),
    name: String(data.name ?? ''),
    day,
    date: dayString(day),
    inAt: toDate(data.inAt),
    outAt: toDate(data.outAt),
    manual: Boolean(data.manual),
    edited: Boolean(data.edited),
    reissue: Boolean(data.reissue),
    absent: Boolean(data.absent),
  };
}

export const attendanceId = (uid: string, date: string) => `${uid}_${dayNumber(date)}`;

/* ---------------------------------------------------------------- settings */

export async function getHrSettings(): Promise<HrSettings> {
  const snap = await getDoc(doc(requireDb(), HR.settings, 'pay'));
  if (!snap.exists()) return DEFAULT_SETTINGS;
  const data = snap.data();
  const payDay = Number(data.payDay);
  const cycleStart = Number(data.cycleStart);
  const overrides: Record<string, string> = {};
  for (const [k, v] of Object.entries((data.overrides ?? {}) as Record<string, unknown>)) {
    if (/^\d{4}-\d{2}$/.test(k) && typeof v === 'string' && ISO.test(v)) overrides[k] = v;
  }
  return {
    payDay: payDay >= 1 && payDay <= 28 ? payDay : DEFAULT_PAY_DAY,
    cycleStart: cycleStart >= 2 && cycleStart <= 28 ? cycleStart : DEFAULT_CYCLE_START,
    overrides,
    /* Automatic present days are switched off for good, whatever an older save says. */
    autoUntil: '',
  };
}

export async function saveHrSettings(s: HrSettings): Promise<void> {
  await setDoc(doc(requireDb(), HR.settings, 'pay'), {
    payDay: Math.round(s.payDay),
    cycleStart: Math.round(s.cycleStart),
    overrides: s.overrides,
    autoUntil: s.autoUntil,
  });
}

/* ------------------------------------------------------------------- staff */

export async function listHrStaff(): Promise<HrStaff[]> {
  const snap = await getDocs(query(collection(requireDb(), HR.staff), limit(300)));
  return snap.docs.map((d) => ({ ...(d.data() as Omit<HrStaff, 'id'>), id: d.id }));
}

export async function getMyHr(uid: string): Promise<HrStaff | null> {
  const snap = await getDoc(doc(requireDb(), HR.staff, uid));
  return snap.exists() ? { ...(snap.data() as Omit<HrStaff, 'id'>), id: snap.id } : null;
}

export async function saveHrStaff(s: Omit<HrStaff, 'updatedAt'>): Promise<void> {
  await setDoc(doc(requireDb(), HR.staff, s.id), {
    name: s.name.slice(0, 100),
    salary: Math.max(0, Math.round(s.salary)),
    resumption: s.resumption,
    active: s.active,
    autoPresent: Boolean(s.autoPresent),
    updatedAt: new Date().toISOString(),
  });
}

/* ---------------------------------------------------------------- holidays */

export async function listHolidays(): Promise<Holiday[]> {
  const snap = await getDocs(query(collection(requireDb(), HR.holidays), orderBy('date', 'desc'), limit(200)));
  return snap.docs.map((d) => ({ id: d.id, name: String(d.data().name ?? '') }));
}

export async function addHoliday(date: string, name: string): Promise<void> {
  await setDoc(doc(requireDb(), HR.holidays, date), { date, name: name.trim().slice(0, 60) || 'Holiday' });
}

export async function removeHoliday(date: string): Promise<void> {
  await deleteDoc(doc(requireDb(), HR.holidays, date));
}

/* -------------------------------------------------------------- attendance */

/** One person's (or, for the owner, everyone's) days in a date range. */
export async function listAttendance(uid: string | null, from: string, to: string): Promise<Attendance[]> {
  const parts = [
    ...(uid ? [where('uid', '==', uid)] : []),
    where('day', '>=', dayNumber(from)),
    where('day', '<=', dayNumber(to)),
    limit(uid ? 40 : 2000),
  ];
  const snap = await getDocs(query(collection(requireDb(), HR.attendance), ...parts));
  return snap.docs.map((d) => asAttendance(d.id, d.data()));
}

export async function getAttendance(uid: string, date: string): Promise<Attendance | null> {
  const snap = await getDoc(doc(requireDb(), HR.attendance, attendanceId(uid, date)));
  return snap.exists() ? asAttendance(snap.id, snap.data()) : null;
}

/** Today, stamped by the server. The rule refuses any other day. */
export async function clockIn(uid: string, name: string, today: string): Promise<void> {
  await setDoc(doc(requireDb(), HR.attendance, attendanceId(uid, today)), {
    uid,
    name: name.slice(0, 100),
    day: dayNumber(today),
    inAt: serverTimestamp(),
    manual: false,
  });
}

export async function clockOut(uid: string, today: string): Promise<void> {
  await updateDoc(doc(requireDb(), HR.attendance, attendanceId(uid, today)), { outAt: serverTimestamp() });
}

/**
 * Owner only: mark a day present, or mark it absent.
 *
 * Absent is a record of its own (`absent: true`), not a deletion, so it
 * overrides a clock-in and the automatic present days, and the person cannot
 * clock in over it.
 */
export async function setPresent(uid: string, name: string, date: string, present: boolean): Promise<void> {
  const ref = doc(requireDb(), HR.attendance, attendanceId(uid, date));
  await setDoc(
    ref,
    present
      ? { uid, name: name.slice(0, 100), day: dayNumber(date), manual: true }
      : { uid, name: name.slice(0, 100), day: dayNumber(date), manual: true, absent: true },
  );
}

/** Owner only: mark several days present in one go, skipping any day that already has a record (clocked, present or absent). */
export async function markDaysPresent(uid: string, name: string, dates: string[], existing: Set<string>): Promise<number> {
  const todo = dates.filter((d) => !existing.has(d));
  for (let i = 0; i < todo.length; i += 400) {
    const batch = writeBatch(requireDb());
    for (const d of todo.slice(i, i + 400)) {
      batch.set(doc(requireDb(), HR.attendance, attendanceId(uid, d)), { uid, name: name.slice(0, 100), day: dayNumber(d), manual: true });
    }
    await batch.commit();
  }
  return todo.length;
}

/** Present days and marked-absent days, from one person's attendance records. */
export function splitAttendance(list: Attendance[]): { attended: Set<string>; absent: Set<string>; reissued: Set<string> } {
  return {
    attended: new Set(list.filter((a) => !a.absent).map((a) => a.date)),
    absent: new Set(list.filter((a) => a.absent).map((a) => a.date)),
    reissued: new Set(list.filter((a) => a.reissue && !a.absent).map((a) => a.date)),
  };
}

/** Owner only: set or correct a day's clock-in and clock-out times ('08:30'). */
export async function setTimes(uid: string, name: string, date: string, inTime: string, outTime: string): Promise<void> {
  const at = (t: string) => {
    if (!/^\d{2}:\d{2}$/.test(t)) return undefined;
    const [h, m] = t.split(':').map(Number);
    const [y, mo, d] = date.split('-').map(Number);
    return new Date(y, mo - 1, d, h, m, 0);
  };
  const inAt = at(inTime);
  const outAt = at(outTime);
  if (!inAt) throw new Error('Type the clock-in time.');
  if (outAt && outAt <= inAt) throw new Error('Clock-out must be after clock-in.');
  await setDoc(doc(requireDb(), HR.attendance, attendanceId(uid, date)), {
    uid,
    name: name.slice(0, 100),
    day: dayNumber(date),
    inAt,
    ...(outAt ? { outAt } : {}),
    manual: false,
    edited: true,
  });
}

/** Owner only: mark several people present on one day (skips anyone already in). */
export async function markAllPresent(people: { uid: string; name: string }[], date: string, already: Set<string>): Promise<number> {
  const todo = people.filter((p) => !already.has(p.uid));
  await Promise.all(todo.map((p) => setPresent(p.uid, p.name, date, true)));
  return todo.length;
}

/* ---------------------------------------------------------------- reissues */

function asReissue(id: string, data: Record<string, unknown>): Reissue {
  const day = Number(data.day);
  return {
    id,
    uid: String(data.uid ?? ''),
    name: String(data.name ?? ''),
    day,
    date: dayString(day),
    reason: String(data.reason ?? ''),
    status: (data.status as Reissue['status']) ?? 'pending',
    createdAt: String(data.createdAt ?? ''),
    decidedAt: data.decidedAt ? String(data.decidedAt) : undefined,
  };
}

/** Staff: ask for a missed day to be counted. Asking again after a decline replaces the old request. */
export async function requestReissue(uid: string, name: string, date: string, reason: string): Promise<void> {
  await setDoc(doc(requireDb(), HR.reissues, attendanceId(uid, date)), {
    uid,
    name: name.slice(0, 100),
    day: dayNumber(date),
    reason: reason.trim().slice(0, 300),
    status: 'pending',
    createdAt: new Date().toISOString(),
  });
}

/** One person's requests in a date range (staff see only their own). */
export async function listMyReissues(uid: string, from: string, to: string): Promise<Reissue[]> {
  const snap = await getDocs(
    query(collection(requireDb(), HR.reissues), where('uid', '==', uid), where('day', '>=', dayNumber(from)), where('day', '<=', dayNumber(to)), limit(60)),
  );
  return snap.docs.map((d) => asReissue(d.id, d.data()));
}

/** Owner: everything waiting for a decision, oldest day first. */
export async function listPendingReissues(): Promise<Reissue[]> {
  const snap = await getDocs(query(collection(requireDb(), HR.reissues), where('status', '==', 'pending'), limit(200)));
  return snap.docs.map((d) => asReissue(d.id, d.data())).sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));
}

/** Owner: approve (the day becomes present, marked as a reissue) or decline. */
export async function decideReissue(r: Reissue, approve: boolean): Promise<void> {
  const db = requireDb();
  const batch = writeBatch(db);
  batch.update(doc(db, HR.reissues, r.id), { status: approve ? 'approved' : 'declined', decidedAt: new Date().toISOString() });
  if (approve) {
    batch.set(doc(db, HR.attendance, attendanceId(r.uid, r.date)), {
      uid: r.uid,
      name: r.name,
      day: r.day,
      manual: true,
      reissue: true,
    });
  }
  await batch.commit();
}

/** "08:30" from a Date, for a time input. */
export const hhmm = (d?: Date) => (d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '');

/* --------------------------------------------------------------- formatting */

export const naira = (n: number) =>
  `₦${Math.round(n).toLocaleString('en-NG')}`;

export const nairaPrecise = (n: number) =>
  `₦${n.toLocaleString('en-NG', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export function timeOf(d?: Date): string {
  return d ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—';
}

export function hoursBetween(a?: Date, b?: Date): string {
  if (!a || !b) return '';
  const mins = Math.max(0, Math.round((b.getTime() - a.getTime()) / 60000));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}
