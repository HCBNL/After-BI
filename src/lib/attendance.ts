/**
 * Clock in and out, wherever the work is.
 *
 * HR and payroll live in FounderBell; AfterBI keeps only the record of who
 * clocked in, when, and exactly where. There is no office boundary: sales
 * people clock in from the road, so every clock in and out carries the
 * phone's own position (latitude, longitude and how sure it is) and, when the
 * map service answers, the place's name. Without the position nobody clocks
 * in, so the record is always worth something.
 *
 * Times are stamped by the server and the rules accept a clock in only for
 * today (Lagos time), so nobody clocks in for yesterday or from a phone with
 * its clock set wrong. A day, once closed with a clock out, never changes.
 *
 * Only the super admin and the administrator see everyone's days and export
 * them; everyone else sees only their own. The days live outside the
 * organisation's shared tree (`attendance/{org}/days`) so no other office role
 * can read them.
 */
import { collection, doc, getDoc, getDocs, limit, query, serverTimestamp, Timestamp, where } from 'firebase/firestore';
import { setDoc, updateDoc } from './changes';
import { db } from './firebase';
import { requireOrg } from './tenant';
import type { Role } from '@/types';

/** Clock in and out: everyone inside the business. Distributors are customers. */
export const CLOCKERS: Role[] = ['super_admin', 'admin', 'staff', 'sales_rep', 'warehouse_manager', 'finance_manager', 'operations_manager', 'sales_support', 'hr'];
/** See and export everyone's days: the super admin and the administrator (IT) only. */
export const ATTENDANCE_MANAGERS: Role[] = ['super_admin', 'admin'];

export interface Spot {
  lat: number;
  lng: number;
  /** How sure the phone is, in metres. */
  acc: number;
}

export interface Day {
  id: string;
  uid: string;
  name: string;
  role: string;
  /** 20261205 */
  day: number;
  /** 2026-12-05 */
  date: string;
  inAt?: Date;
  inSpot?: Spot;
  inPlace?: string;
  outAt?: Date;
  outSpot?: Spot;
  outPlace?: string;
}

/** Today in Lagos, whatever the phone's time zone: `2026-12-05`. */
export function lagosToday(when = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).format(when);
}

const dayNumber = (date: string) => Number(date.replace(/-/g, ''));
const dateOf = (day: number) => `${String(day).slice(0, 4)}-${String(day).slice(4, 6)}-${String(day).slice(6, 8)}`;
const path = () => `attendance/${requireOrg()}/days`;
export const dayId = (uid: string, date: string) => `${uid}_${dayNumber(date)}`;

function asDay(id: string, d: Record<string, unknown>): Day {
  const at = (v: unknown) => (v instanceof Timestamp ? v.toDate() : undefined);
  return {
    id,
    uid: String(d.uid ?? ''),
    name: String(d.name ?? ''),
    role: String(d.role ?? ''),
    day: Number(d.day ?? 0),
    date: dateOf(Number(d.day ?? 0)),
    inAt: at(d.inAt),
    inSpot: (d.inSpot as Spot | undefined) ?? undefined,
    inPlace: (d.inPlace as string | undefined) || undefined,
    outAt: at(d.outAt),
    outSpot: (d.outSpot as Spot | undefined) ?? undefined,
    outPlace: (d.outPlace as string | undefined) || undefined,
  };
}

/* where */

/** The phone's position now, as exact as it can give. Refuses kindly when location is off. */
export function whereAmI(): Promise<Spot> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('This device cannot share its location, so it cannot clock in.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)), acc: Math.round(p.coords.accuracy) }),
      (e) =>
        reject(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? 'Location is blocked. Allow location for AfterBI in your browser or phone settings, then try again.'
              : 'Your location could not be found. Step outside or turn on location, then try again.',
          ),
        ),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  });
}

/**
 * The place's name for a position, as people say it: the nearest landmark if
 * there is one, then the street with its number, the area and the city, for
 * example "Allen Plaza, 12 Market Street, Bariga, Lagos". OpenStreetMap
 * first; if it does not answer, a second service gives at least the area and
 * city. Nothing at all only when both are unreachable.
 */
export async function placeName(s: Spot): Promise<string | undefined> {
  const get = async (url: string) => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } });
      return r.ok ? ((await r.json()) as Record<string, unknown>) : null;
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  };
  const tidy = (parts: (string | undefined)[]) => {
    const seen = new Set<string>();
    const out = parts
      .map((p) => p?.trim())
      .filter((p): p is string => Boolean(p))
      .filter((p) => (seen.has(p.toLowerCase()) ? false : (seen.add(p.toLowerCase()), true)));
    return out.length ? out.join(', ').slice(0, 300) : undefined;
  };

  const osm = await get(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${s.lat}&lon=${s.lng}`);
  if (osm?.address) {
    const a = osm.address as Record<string, string | undefined>;
    const street = [a.house_number, a.road ?? a.pedestrian ?? a.footway].filter(Boolean).join(' ');
    const landmark = typeof osm.name === 'string' && osm.name && osm.name !== a.road ? osm.name : a.amenity ?? a.shop ?? a.building ?? a.office;
    const area = a.suburb ?? a.neighbourhood ?? a.quarter ?? a.city_district ?? a.village;
    const city = a.city ?? a.town ?? a.county ?? a.state;
    const named = tidy([landmark, street, area, city]);
    if (named) return named;
  }

  const bdc = await get(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${s.lat}&longitude=${s.lng}&localityLanguage=en`);
  if (bdc) return tidy([bdc.locality as string, bdc.city as string, bdc.principalSubdivision as string]);
  return undefined;
}

/** A link that opens the exact spot on a map. */
export const mapLink = (s: Spot) => `https://www.google.com/maps?q=${s.lat},${s.lng}`;

/* records */

export async function myToday(uid: string): Promise<Day | null> {
  const snap = await getDoc(doc(db, path(), dayId(uid, lagosToday())));
  return snap.exists() ? asDay(snap.id, snap.data()) : null;
}

/** One person's days, or everyone's (managers), between two dates, newest first. */
export async function listDays(uid: string | null, from: string, to: string): Promise<Day[]> {
  const snap = await getDocs(
    query(
      collection(db, path()),
      ...(uid ? [where('uid', '==', uid)] : []),
      where('day', '>=', dayNumber(from)),
      where('day', '<=', dayNumber(to)),
      limit(uid ? 62 : 5000),
    ),
  );
  return snap.docs.map((d) => asDay(d.id, d.data())).sort((a, b) => b.day - a.day || a.name.localeCompare(b.name));
}

export async function clockIn(person: { id: string; name: string; role: string }, spot: Spot, place?: string): Promise<void> {
  const date = lagosToday();
  await setDoc(doc(db, path(), dayId(person.id, date)), {
    uid: person.id,
    name: person.name.slice(0, 100),
    role: person.role,
    day: dayNumber(date),
    inAt: serverTimestamp(),
    inSpot: spot,
    ...(place ? { inPlace: place } : {}),
  });
}

export async function clockOut(uid: string, spot: Spot, place?: string): Promise<void> {
  await updateDoc(doc(db, path(), dayId(uid, lagosToday())), {
    outAt: serverTimestamp(),
    outSpot: spot,
    ...(place ? { outPlace: place } : {}),
  });
}

/* export */

const time = (d?: Date) => (d ? d.toLocaleTimeString('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit' }) : '');

export function hoursOf(d: Day): string {
  if (!d.inAt || !d.outAt) return '';
  const m = Math.max(0, Math.round((d.outAt.getTime() - d.inAt.getTime()) / 60000));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

/** The days as a sheet: one row per person per day, with both places by name. */
export function daysSheet(days: Day[], roleLabel: (r: string) => string): (string | number)[][] {
  return [
    ['Date', 'Name', 'Role', 'Clock in', 'Clock in place', 'Clock out', 'Clock out place', 'Hours'],
    ...days.map((d) => [
      d.date,
      d.name,
      roleLabel(d.role),
      time(d.inAt),
      d.inPlace ?? (d.inSpot ? 'Place not named' : ''),
      time(d.outAt),
      d.outPlace ?? (d.outSpot ? 'Place not named' : ''),
      hoursOf(d),
    ]),
  ];
}

export { time as clockTime };
