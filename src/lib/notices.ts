/**
 * Platform notices — one message from GetSchool to everybody using it.
 *
 * WHAT THIS IS NOT
 *
 * It is not a school's own announcements. Those belong to the school, live at
 * `schools/{id}/announcements`, and are written by its head teacher for its own
 * parents. This is the other direction: the platform speaking to every school
 * at once, in the strip above the summary cards. "Results are being published
 * a day late this week." "Do not believe the message going round WhatsApp."
 * A school cannot write one and cannot silence one.
 *
 * WHY IT IS TIME-BOUND
 *
 * Because the alternative never gets taken down. A banner that has to be
 * removed by hand is a banner that is still there in March saying something
 * about December, and every one after it is read as furniture. So a notice
 * carries the day it starts and the day it stops, the strip only draws inside
 * that window, and the summary cards close the gap by themselves when it ends.
 *
 * WHERE IT IS READ
 *
 * Once per visit, in `SchoolContext`, alongside the term and class list. Not
 * on every visit to the home screen — that screen is the one everybody opens
 * first and it does not need another query on it.
 */

import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { requireDb } from './firebase';

const NOTICES = 'notices';

/** More than a handful at once is a noticeboard, not a notice. */
const MAX = 20;

export type NoticeTone = 'brand' | 'warning' | 'info';

export interface Notice {
  id: string;
  /** The line that scrolls. One sentence; it has to be readable going past. */
  title: string;
  /** The whole thing, in markdown, for the page behind the strip. */
  body: string;
  /** What the strip's link says. Defaults to "Learn more". */
  cta?: string;
  /**
   * One picture, on the card behind the strip. Never on the strip itself.
   *
   * The strip is a single scrolling line above everybody's summary cards and
   * an image in it would be a banner advertisement on the screen every head
   * teacher opens first. This is for the notice page: a release note with a
   * screenshot of the thing that changed, a fee-schedule flyer. Same rule as
   * a school's own notice — one image, not a gallery.
   */
  imageURL?: string;
  tone: NoticeTone;
  /** ISO dates. `endsAt` is the last day it shows, inclusive. */
  startsAt: string;
  endsAt: string;
  /**
   * Off means nobody but the owner can even read it — the rule tests this
   * field, so an unfinished notice is refused by the database rather than
   * merely hidden by the screen.
   */
  active: boolean;
  updatedAt?: string;
}

function hydrate(id: string, data: Record<string, unknown>): Notice {
  const text = (key: string, fallback = ''): string => {
    const value = data[key];
    return typeof value === 'string' ? value : fallback;
  };
  const tone = data.tone;
  return {
    id,
    title: text('title', 'Notice'),
    body: text('body'),
    cta: text('cta') || undefined,
    imageURL: text('imageURL') || undefined,
    tone: tone === 'warning' || tone === 'info' ? tone : 'brand',
    startsAt: text('startsAt'),
    endsAt: text('endsAt'),
    active: data.active === true,
    updatedAt: text('updatedAt') || undefined,
  };
}

/** Today, in Lagos, as `YYYY-MM-DD`. The school day is what the window means. */
export function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
}

/** Is this notice inside its own window right now? */
export function showing(notice: Notice, on = today()): boolean {
  if (!notice.active) return false;
  if (notice.startsAt && notice.startsAt > on) return false;
  if (notice.endsAt && notice.endsAt < on) return false;
  return true;
}

/**
 * What should be on the strip.
 *
 * Filtered by date here rather than in the query, and that is a deliberate
 * trade: `where('active','==',true)` alone runs on the automatic single-field
 * index, while adding two date ranges would need a composite index published
 * by hand before the strip worked at all. At twenty rows the difference is
 * nothing, and a feature that works the moment it is deployed beats one that
 * is marginally cheaper and dead until somebody remembers a console step.
 *
 * Never throws. This sits above the home screen of every person in every
 * school; a notice that could not be fetched must cost nothing more than not
 * being shown.
 */
export async function listActiveNotices(): Promise<Notice[]> {
  try {
    const snap = await getDocs(query(collection(requireDb(), NOTICES), where('active', '==', true), limit(MAX)));
    const on = today();
    return snap.docs
      .map((d) => hydrate(d.id, d.data()))
      .filter((n) => showing(n, on))
      .sort((a, b) => (b.startsAt || '').localeCompare(a.startsAt || ''));
  } catch {
    return [];
  }
}

/** Everything, including what is switched off and what has expired. Owner only. */
export async function listAllNotices(): Promise<Notice[]> {
  const snap = await getDocs(query(collection(requireDb(), NOTICES), limit(MAX * 5)));
  return snap.docs
    .map((d) => hydrate(d.id, d.data()))
    .sort((a, b) => (b.startsAt || '').localeCompare(a.startsAt || ''));
}

export async function getNotice(id: string): Promise<Notice | null> {
  try {
    const snap = await getDoc(doc(requireDb(), NOTICES, id.trim()));
    return snap.exists() ? hydrate(snap.id, snap.data()) : null;
  } catch {
    return null;
  }
}

export async function saveNotice(notice: Notice): Promise<Notice> {
  const id = notice.id.trim() || `n-${Date.now().toString(36)}`;
  const row: Notice = { ...notice, id, title: notice.title.trim(), updatedAt: new Date().toISOString() };
  await setDoc(
    doc(requireDb(), NOTICES, id),
    Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)),
  );
  return row;
}

export async function deleteNotice(id: string): Promise<void> {
  await deleteDoc(doc(requireDb(), NOTICES, id));
}
