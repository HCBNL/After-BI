/**
 * A finished term is a receipt, not a query.
 *
 * THE PROBLEM
 *
 * A parent opening the portal was costing a document read per child per term,
 * every visit, for ever. A school in its third year runs nine terms; a family
 * with two children therefore paid eighteen reads to draw a list of report
 * cards that had not changed since the day they were published — plus sixty-odd
 * register documents to recount an attendance figure that was already printed
 * on the card. The home screen did the same fan-out again for a number on a
 * tile. None of it could ever return a different answer, and all of it happened
 * on a Nigerian mobile connection before anything appeared on screen.
 *
 * That is the "it is always loading" report, and it is not a slow database. It
 * is an app asking settled questions over and over.
 *
 * THE RULE
 *
 * A term that has ended is SEALED. Nothing inside it can change: the marks are
 * in, the registers are closed, the card is published. So it is fetched at most
 * once per device and kept — and after that the parent's copy is answered out
 * of the device with no network at all, exactly like a receipt in a drawer.
 *
 * The current term is the opposite and stays completely live. A mark entered
 * this morning has to show this morning, and none of what follows applies to
 * it.
 *
 * WHAT A SEALED TERM STILL OFFERS A FAMILY
 *
 * The report card, and nothing else. That is not a reduction in what they are
 * told — the card already carries the attendance summary, the position, the
 * class average and both remarks — it is a refusal to recompute all of it from
 * source every time somebody looks. Anyone who needs the underlying registers
 * for a past term asks the office, which can export the whole school from
 * Settings. That is a rare request answered by one person once, instead of a
 * cost every parent pays on every visit.
 *
 * WHY `localStorage` AND NOT FIRESTORE'S OWN CACHE
 *
 * Firestore's persistence would also answer most of these from disk, but it
 * revalidates: the SDK still opens the request, still waits on the network
 * before it resolves a server read, and that wait is the thing being removed.
 * This layer answers synchronously, in the same tick, before any promise
 * exists. It is also the only version that survives the SDK deciding it is
 * offline.
 */

import { isLive } from '@/lib/release';
import type { SchoolSettings, Term, TermResult } from '@/types';
/*
 * `db.ts` IS FETCHED WHERE IT IS USED, WHICH IS ONE LINE OF THIS FILE.
 *
 * `clearArchive` below is a localStorage call and nothing more, and it is what
 * `AuthContext` imports — which put this module, and therefore `db.ts`, and
 * therefore the whole Firebase client, into the first bundle every visitor
 * downloads. `loadCards` is the only function here that reads a result, it is
 * already async, and it only ever runs for a signed-in family, so the import
 * belongs inside it.
 */

/* ------------------------------------------------------------- sealed-ness */

/** Today in Lagos, `YYYY-MM-DD`. The school day is what an end date means. */
function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
}

/**
 * Has the office declared this term finished?
 *
 * ONE FIELD, SET BY A PERSON — NOT A DATE COMPARISON
 *
 * This used to be "the end date has passed", which is a guess dressed up as a
 * fact. A Nigerian school year does not stop on the day the calendar says: a
 * term two weeks past its end date may still be having a mark corrected, a
 * register amended, or results compiled for the very first time. Freezing on
 * the date meant a parent could be handed a permanent copy of a report card
 * the office was still editing, with nothing on either side to reveal it.
 *
 * So the school says when. `closeTerm()` in `db.ts` writes the flag, the
 * Academic calendar screen is where somebody presses it, and nothing is
 * archived until they do. The cost is one tap per term, three times a year.
 * The benefit is that everything below can be trusted absolutely.
 *
 * The current term is never sealed whatever the flag says — belt and braces
 * against a school that closed a term and then moved back into it.
 */
export function isSealed(term: Term, currentTermId: string): boolean {
  if (!term.id || term.id === currentTermId) return false;
  return term.closed === true;
}

/**
 * Terms that have ended but nobody has closed yet.
 *
 * Used by the Academic calendar to say so out loud. A school that never closes
 * a term gets none of the benefit of this file and would have no way of
 * knowing that is why the parents' portal feels heavier every year.
 */
export function needsClosing(terms: Term[], currentTermId: string): Term[] {
  const on = today();
  return terms.filter(
    (t) => t.id !== currentTermId && !t.closed && Boolean(t.endDate) && t.endDate < on,
  );
}

/* ------------------------------------------------------------- the archive */

/**
 * Scoped to the signed-in person, and cleared when they sign out.
 *
 * A school office runs on one shared laptop, so an archive keyed only by the
 * child would leave one family's report cards readable to whoever signs in
 * next. The uid in the key makes that impossible to read by accident, and
 * `clearArchive()` on sign-out makes it impossible to read on purpose. The
 * cost is that a parent who signs out re-fetches once, which is the right way
 * round.
 */
const PREFIX = 'gs.card.';

const cardKey = (uid: string, studentId: string, termId: string) =>
  `${PREFIX}${uid}.${studentId}.${termId}`;

/**
 * What is kept for one child, for one sealed term.
 *
 * `school` is stored beside the result on purpose. The card is a receipt, and
 * a receipt does not change its letterhead a year later because the school
 * moved office — so the crest, name and address as they were when the card was
 * archived travel with it. If it is missing (an entry written before this
 * field existed) the screen falls back to the live school, which is what it
 * always used.
 */
interface Archived {
  result: TermResult;
  school?: Partial<SchoolSettings>;
  at: string;
}

/**
 * A sealed term that has no published card for this child.
 *
 * Kept, because otherwise it is the one case that re-asks for ever: a child
 * who joined mid-year has no card for the terms before they arrived, and
 * without a negative entry every visit would fetch a `null` again.
 *
 * Given a week's life, unlike a real card which is kept indefinitely. A school
 * compiling and publishing a past term late is unusual but it happens — a
 * bursar chasing fees, a term reopened to fix a mark — and a permanent "no"
 * would hide that result from the family permanently. Seven days bounds how
 * long they wait without bringing the fan-out back.
 */
interface Missing {
  none: true;
  at: string;
}

const MISSING_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Roughly how many cards to keep before the oldest are dropped. */
const MAX_ENTRIES = 60;

function read(key: string): Archived | Missing | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Archived | Missing) : null;
  } catch {
    /* Private mode, a full disk, or a half-written entry. Treat as a miss:
       the only cost is a fetch, which is what used to happen every time. */
    return null;
  }
}

function write(key: string, value: Archived | Missing): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Out of quota. Drop the oldest half and try once more — a device that
       cannot store the archive still has to be able to read a report card. */
    prune();
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* Still no. The app works exactly as it did before this file existed. */
    }
  }
}

function entries(): { key: string; at: string }[] {
  const found: { key: string; at: string }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      const value = read(key);
      found.push({ key, at: value?.at ?? '' });
    }
  } catch {
    /* Nothing readable. */
  }
  return found;
}

function prune(): void {
  const all = entries().sort((a, b) => a.at.localeCompare(b.at));
  const drop = all.slice(0, Math.max(1, all.length - Math.floor(MAX_ENTRIES / 2)));
  for (const { key } of drop) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

/**
 * Forget every archived card on this device.
 *
 * Called on sign-out, beside `clearQueryCache()`, and for the same reason: the
 * shared office laptop. See the note on `PREFIX`.
 */
export function clearArchive(): void {
  for (const { key } of entries()) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

/* ---------------------------------------------------------------- loading */

export interface CardEntry {
  term: Term;
  result: TermResult;
  /** True when this came off the device and cost nothing. */
  sealed: boolean;
}

/**
 * Every report card this family may read for one child — asking the network
 * only about what could possibly have changed.
 *
 * The whole point is in the split below. Sealed terms are answered from the
 * device and drop out of the request entirely; only the current term, and
 * sealed terms never seen on this device before, are fetched. On a returning
 * parent's second visit that is one read, for the term in progress — down from
 * one per term, every time, for ever.
 *
 * `publishedOnly` is not an option here. A family may only read a published
 * card, and a screen that could ask for a draft is a screen one bug away from
 * showing a parent a mark nobody has approved.
 */
export async function loadCards(options: {
  studentId: string;
  terms: Term[];
  currentTermId: string;
  uid: string;
  /** Filed with each newly archived card, so the receipt keeps its letterhead. */
  school?: SchoolSettings;
}): Promise<CardEntry[]> {
  const { studentId, terms, currentTermId, uid, school } = options;
  if (!studentId || !uid) return [];

  const now = Date.now();
  const found: CardEntry[] = [];
  const toFetch: Term[] = [];

  for (const term of terms) {
    if (!isSealed(term, currentTermId)) {
      toFetch.push(term);
      continue;
    }

    const stored = read(cardKey(uid, studentId, term.id));

    if (stored && 'none' in stored) {
      /* A known gap. Re-ask only once the negative entry has aged out. */
      if (now - new Date(stored.at).getTime() < MISSING_TTL_MS) continue;
      toFetch.push(term);
      continue;
    }

    if (stored?.result) {
      found.push({ term, result: stored.result, sealed: true });
      continue;
    }

    toFetch.push(term);
  }

  /*
   * A ceiling on the cold case — and why it is twelve rather than six.
   *
   * Now that sealing is something the office does rather than something a date
   * does, a school that has not closed its old terms yet has every one of them
   * in `toFetch` on every visit. A tight cap would quietly hide the oldest
   * report cards from a parent who could previously open them, which is a
   * worse bug than the slowness it was guarding against.
   *
   * Twelve covers four full years, which is longer than any school will go
   * before the nudge on the Academic calendar gets pressed. After that the
   * arithmetic inverts: closed terms are answered from the device, `toFetch`
   * holds the current term alone, and this cap never binds again.
   *
   * Newest first, because that is the order a parent reads them in.
   */
  const ordered = [...toFetch].sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
  const asking = ordered.slice(0, 12);

  const { getResult } = await import('@/lib/db');
  const settled = await Promise.allSettled(asking.map((term) => getResult(studentId, term.id)));

  asking.forEach((term, index) => {
    const outcome = settled[index];
    if (outcome.status !== 'fulfilled') return;

    const result = outcome.value;
    const sealed = isSealed(term, currentTermId);
    /* Out, which includes a held card whose hour has passed. See `isLive`. */
    const published = isLive(result);

    if (published && result) {
      found.push({ term, result, sealed });
      /* Filed only when the term can never change again. A card from the
         term in progress is re-read next visit, which is correct. */
      if (sealed) {
        write(cardKey(uid, studentId, term.id), {
          result,
          school: school ? letterhead(school) : undefined,
          at: new Date().toISOString(),
        });
      }
      return;
    }

    if (sealed) {
      write(cardKey(uid, studentId, term.id), { none: true, at: new Date().toISOString() });
    }
  });

  /* Oldest first, which is the order the term switcher draws them in. */
  return found.sort((a, b) => (a.term.startDate || '').localeCompare(b.term.startDate || ''));
}

/**
 * The handful of school fields a report card actually prints.
 *
 * Stored rather than the whole settings document, which carries the grading
 * policy, the comment bank and the school's bank details — none of which
 * belongs in a parent's browser storage, and which together are far larger
 * than the card.
 */
function letterhead(school: SchoolSettings): Partial<SchoolSettings> {
  return {
    name: school.name,
    shortName: school.shortName,
    motto: school.motto,
    logoURL: school.logoURL,
    address: school.address,
    city: school.city,
    state: school.state,
    phone: school.phone,
    email: school.email,
    principalName: school.principalName,
    principalSignatureURL: school.principalSignatureURL,
    brandPrimary: school.brandPrimary,
    brandAccent: school.brandAccent,
  };
}
