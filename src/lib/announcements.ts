/**
 * A school's own notices — the school talking to its own people.
 *
 * WHAT THIS IS, AND WHAT IT IS NOT
 *
 * `src/lib/notices.ts` is the platform speaking: GetSchool to every school at
 * once, written by the platform owner, which a school can neither write nor
 * silence. This is the other direction and the far more common one: the head
 * teacher's office to its own parents and its own staff. "PTA meeting on
 * Saturday the 14th, 10am, in the hall." "School closes at noon on Friday."
 * "Second term fees are now due."
 *
 * The two live in different places for a reason that is not tidiness: a
 * platform notice is at the root, where every school reads the same document,
 * and this is at `schools/{id}/announcements`, inside the tenant subtree, so
 * one school's notices are unreachable from another by path rather than by a
 * filter somebody has to remember. See `src/lib/tenant.ts`.
 *
 * IT DOES NOT REPLACE THE OFFLINE ANNOUNCEMENT
 *
 * A Nigerian school will still read the notice at assembly and still send it
 * to the class WhatsApp group, and it should. What this adds is the thing
 * neither of those has: a record. Who wrote it, when it went out, who it went
 * to, and who has opened it — which is the difference between "we told the
 * parents" and being able to show that you did.
 *
 * NO DRAFTS, ON PURPOSE
 *
 * Posting is sending. A draft state would mean a document that some members of
 * the school may read and others may not, which in Firestore means the
 * security rule has to filter on a field, which in turn means every listing
 * query has to carry that filter or be refused outright — and a school's
 * notice board is not worth that machinery. Somebody who wants to think about
 * the wording writes it in Notes and pastes it in. What exists here has been
 * sent.
 */

import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit as fbLimit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { requireDb } from './firebase';
import { requireSchool, TENANTS } from './tenant';
import { deadline } from './deadline';
import type { Role, UserProfile } from '@/types';

const ANNOUNCEMENTS = 'announcements';
const READS = 'reads';

/**
 * How many are kept on screen.
 *
 * A notice board is not an archive. Fifty is about two terms of an active
 * school, everything older is history nobody scrolls to, and capping the query
 * is what stops a school in its fourth year paying to read four years of
 * notices every time somebody opens the bell.
 */
const MAX = 50;

/**
 * Who a notice is for.
 *
 * Three audiences, because those are the three the office actually
 * distinguishes: everybody, the families, or the staffroom. A finer grain than
 * this — per person, per subject — is a messaging product, and the moment the
 * office has to pick recipients one by one it stops using the feature and goes
 * back to WhatsApp.
 */
export type Audience = 'all' | 'parents' | 'teachers';

export const AUDIENCE_LABEL: Record<Audience, string> = {
  all: 'Everyone in the school',
  parents: 'Parents and guardians',
  teachers: 'Teachers and staff',
};

export type AnnouncementTone = 'notice' | 'urgent' | 'event';

export const TONE_LABEL: Record<AnnouncementTone, string> = {
  notice: 'Notice',
  urgent: 'Urgent',
  event: 'Event',
};

export interface Announcement {
  id: string;
  title: string;
  /** The whole thing, in markdown. Rendered by `Prose`. */
  body: string;
  audience: Audience;
  /**
   * Narrow it to particular classes. Empty or absent means the whole school.
   *
   * This is what makes "JSS 2 parents only, about the excursion" possible
   * without a per-person recipient list. Matched against the classes a person
   * is attached to: a teacher's `teachingClassIds`, a family's `classIds`.
   */
  classIds?: string[];
  tone: AnnouncementTone;
  /**
   * One picture, and only one — the flyer.
   *
   * A school's notice is very often a designed image already: the inter-house
   * sports poster, the fee circular somebody typed in Word and exported, the
   * excursion flyer. Before this there was nowhere to put it, so it went to
   * the class WhatsApp group and the notice here said "see the flyer on
   * WhatsApp", which is the one outcome this whole feature exists to avoid.
   *
   * One, not many, on purpose. A gallery turns a notice into an album: it
   * needs a carousel, it needs lazy loading, it needs a lightbox, and every
   * one of those is weight on a parent's phone on a metered connection. A
   * notice has at most one flyer. A school with six photographs of the
   * sports day is describing an event, and the website gallery is where that
   * belongs.
   *
   * A Cloudinary delivery URL, sized at the point of display by `imageUrl()`.
   */
  imageURL?: string;
  /** Held at the top of the board regardless of age. */
  pinned?: boolean;
  /**
   * The day it stops being shown, inclusive. Optional.
   *
   * Borrowed from platform notices for the same reason given there: a banner
   * that has to be taken down by hand is still up in March saying something
   * about December, and every notice after it is read as furniture. A PTA
   * meeting notice should expire the day after the PTA meeting.
   */
  endsAt?: string;
  createdAt: string;
  updatedAt?: string;
  authorId: string;
  authorName: string;
  authorRole: Role;
}

/* ------------------------------------------------------------- hydration */

function text(data: Record<string, unknown>, key: string, fallback = ''): string {
  const value = data[key];
  return typeof value === 'string' ? value : fallback;
}

/**
 * A stored document, made safe to render.
 *
 * Every field is defended rather than trusted. These documents are written by
 * a client — an administrator's browser — and read by every parent in the
 * school, so a missing `title` or a `classIds` that somehow came back as a
 * string must degrade to something drawable, not throw inside a list that
 * fifty other notices are in.
 */
function hydrate(id: string, data: Record<string, unknown>): Announcement {
  const audience = data.audience;
  const tone = data.tone;
  return {
    id,
    title: text(data, 'title', 'Notice'),
    body: text(data, 'body'),
    audience: audience === 'parents' || audience === 'teachers' ? audience : 'all',
    classIds: Array.isArray(data.classIds) ? (data.classIds.filter((c) => typeof c === 'string') as string[]) : [],
    tone: tone === 'urgent' || tone === 'event' ? tone : 'notice',
    imageURL: text(data, 'imageURL') || undefined,
    pinned: data.pinned === true,
    endsAt: text(data, 'endsAt') || undefined,
    createdAt: text(data, 'createdAt'),
    updatedAt: text(data, 'updatedAt') || undefined,
    authorId: text(data, 'authorId'),
    authorName: text(data, 'authorName', 'The school office'),
    authorRole: (text(data, 'authorRole', 'admin') as Role) ?? 'admin',
  };
}

function col() {
  return collection(requireDb(), TENANTS, requireSchool(), ANNOUNCEMENTS);
}

/** Today in Lagos, `YYYY-MM-DD`. The school day is what an end date means. */
export function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
}

/* ----------------------------------------------------------------- reads */

/**
 * The board, newest first.
 *
 * One `orderBy` and a `limit`, which runs on the automatic single-field index
 * — no composite index to publish by hand, so this works the moment it
 * deploys. Everything else about who sees what is decided in `visibleTo`
 * below, in the browser, and it can be: every document here belongs to this
 * one school and its members may all read it. The audience field sorts the
 * board out; it is not a security boundary, and it is not pretending to be.
 */
export async function listAnnouncements(max = MAX): Promise<Announcement[]> {
  const snap = await deadline(
    getDocs(query(col(), orderBy('createdAt', 'desc'), fbLimit(max))),
    15_000,
    'School notices',
  );
  return snap.docs.map((d) => hydrate(d.id, d.data()));
}

export async function getAnnouncement(id: string): Promise<Announcement | null> {
  try {
    const snap = await deadline(getDoc(doc(col(), id.trim())), 10_000, 'That notice');
    return snap.exists() ? hydrate(snap.id, snap.data()) : null;
  } catch {
    return null;
  }
}

/**
 * Is this notice still inside its own window?
 *
 * A notice with no end date runs until it falls off the bottom of the board.
 */
export function live(notice: Announcement, on = today()): boolean {
  return !notice.endsAt || notice.endsAt >= on;
}

/**
 * Which of these notices is for this person.
 *
 * Three tests, in order of how often they matter:
 *
 *   1. The audience. Staff see staff notices, families see family notices,
 *      everybody sees everybody notices. An administrator sees all of it,
 *      because the office needs to see what the office sent.
 *   2. The classes, when the notice named any. A parent is attached to their
 *      children's classes (`classIds`, kept on the profile by the student
 *      trigger); a teacher to the ones they take.
 *   3. The end date.
 *
 * A person with no classes on their profile still sees every whole-school
 * notice. That matters more than it sounds: a family account created before
 * the trigger existed, or one whose child was admitted this morning, has an
 * empty `classIds` — and quietly hiding the fee notice from them is the kind
 * of failure nobody reports and everybody suffers.
 */
export function visibleTo(notices: Announcement[], user: UserProfile | null): Announcement[] {
  if (!user) return [];
  const on = today();
  const isOffice = user.role === 'admin' || user.role === 'superadmin';
  const mine = new Set([...(user.teachingClassIds ?? []), ...(user.classIds ?? [])]);

  return notices.filter((notice) => {
    if (!live(notice, on)) return false;
    if (isOffice) return true;

    if (notice.audience === 'parents' && user.role !== 'pg') return false;
    if (notice.audience === 'teachers' && user.role !== 'teacher') return false;

    const targeted = notice.classIds ?? [];
    if (targeted.length && !targeted.some((id) => mine.has(id))) return false;

    return true;
  });
}

/** Pinned first, then newest. What the board is actually ordered by. */
export function boardOrder(notices: Announcement[]): Announcement[] {
  return [...notices].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

/* ---------------------------------------------------------------- writes */

export interface DraftAnnouncement {
  id?: string;
  title: string;
  body: string;
  audience: Audience;
  classIds?: string[];
  tone: AnnouncementTone;
  imageURL?: string;
  pinned?: boolean;
  endsAt?: string;
}

/**
 * Post a notice, or change one already posted.
 *
 * The author and the time are stamped here rather than taken from the form,
 * because they are the whole evidentiary value of the thing: a notice a school
 * can edit the authorship of is a notice that proves nothing. An edit keeps
 * the original `createdAt` — the board's ordering and the parent's "when was I
 * told" both depend on the date it went out, not the date a typo was fixed —
 * and stamps `updatedAt` beside it so a correction is visible as a correction.
 */
export async function saveAnnouncement(
  draft: DraftAnnouncement,
  author: UserProfile,
): Promise<Announcement> {
  const now = new Date().toISOString();
  const id = draft.id?.trim() || `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const existing = draft.id ? await getAnnouncement(id) : null;

  const row: Announcement = {
    id,
    title: draft.title.trim(),
    body: draft.body.trim(),
    audience: draft.audience,
    classIds: draft.classIds?.length ? draft.classIds : [],
    tone: draft.tone,
    imageURL: draft.imageURL?.trim() || undefined,
    pinned: Boolean(draft.pinned),
    endsAt: draft.endsAt?.trim() || undefined,
    createdAt: existing?.createdAt || now,
    updatedAt: existing ? now : undefined,
    authorId: existing?.authorId || author.id,
    authorName: existing?.authorName || `${author.firstName} ${author.lastName}`.trim(),
    authorRole: existing?.authorRole || author.role,
  };

  await deadline(
    setDoc(
      doc(col(), id),
      // Firestore refuses `undefined` on any field, and `endsAt` is legitimately
      // absent most of the time.
      Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)),
    ),
    15_000,
    'Posting the notice',
  );

  return row;
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await deadline(deleteDoc(doc(col(), id)), 15_000, 'Removing the notice');
}

/* ----------------------------------------------------------- read receipts */

/**
 * Mark a notice as opened by this person.
 *
 * One document per person per notice, at `announcements/{id}/reads/{uid}`,
 * which is what gives the office "seen by 34 of 120" without an aggregation
 * over anything. The uid is the document id, so pressing back and opening it
 * again overwrites the same row rather than counting somebody twice.
 *
 * Deliberately never awaited by the screen and deliberately silent on failure.
 * A receipt is bookkeeping: a parent reading a notice about a PTA meeting must
 * not be shown an error, or worse be made to wait, because a write that
 * nothing on their screen depends on did not go through.
 */
export function markRead(id: string, user: UserProfile): void {
  void setDoc(
    doc(col(), id, READS, user.id),
    {
      name: `${user.firstName} ${user.lastName}`.trim(),
      role: user.role,
      at: new Date().toISOString(),
    },
    { merge: true },
  ).catch(() => {});
}

/**
 * How many people have opened it.
 *
 * `getCountFromServer` is an aggregation — one read billed, however many
 * receipts it counted — so the office can see this per notice without it
 * costing a document per reader. Answers `null` rather than throwing, because
 * a number beside a notice is never worth taking the board down for.
 */
export async function countReads(id: string): Promise<number | null> {
  try {
    const snap = await deadline(
      getCountFromServer(collection(col(), id, READS)),
      8_000,
      'The read count',
    );
    return snap.data().count;
  } catch {
    return null;
  }
}

