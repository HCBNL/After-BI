/**
 * When a report card is actually out.
 *
 * WHY THIS IS ITS OWN FILE
 *
 * Because everything needs it and nothing should pay for it. `isLive` is
 * three lines of date arithmetic, and the screens that ask the question
 * include the family's own results page, which goes out of its way to load
 * `lib/db` dynamically so that Firestore is not in the first bundle a parent
 * downloads on a phone. Putting these helpers in `db.ts` would have dragged
 * the whole SDK back into that chunk to answer a question about a timestamp.
 *
 * So they live here, importing nothing but a type, and `db.ts` re-exports
 * them for the call sites that are already holding it.
 *
 * THE RULE THEY ENCODE
 *
 * Publishing a class does not put it in front of parents straight away. It
 * marks each card `pending` with a `releaseAt` an hour out, and during that
 * hour the office can pull the whole thing back as though it never happened.
 * At `releaseAt` the card is readable — not because anything runs then, but
 * because every reader, including `firestore.rules`, compares that timestamp
 * with the clock. The deadline enforces itself.
 *
 * `firestore.rules` makes the same test against the SERVER's clock, which is
 * what actually protects the hold: this file decides what a screen draws, the
 * rule decides what the database hands over. If you change one, change both.
 */

import type { TermResult } from '@/types';

/** Enough of a result to answer the question. */
type Releasable = Pick<TermResult, 'status' | 'releaseAt'>;

/** How long a published class is held back by default. */
export const HOLD_MINUTES = 60;

/** What the office may choose between when it presses Publish. */
export const HOLD_CHOICES = [
  { minutes: 60, label: 'Hold for 1 hour', hint: 'An hour to notice a mistake and pull it back.' },
  { minutes: 30, label: 'Hold for 30 minutes', hint: 'Shorter, when the sheet has already been checked.' },
  { minutes: 0, label: 'Send it out now', hint: 'No hold. Families can open it immediately.' },
] as const;

/**
 * Can a family see this card?
 *
 * The one place that decides. Half a dozen screens used to ask
 * `status === 'published'` for themselves, and the moment a card could be
 * published-but-held that spelling became wrong in every one of them — a held
 * card would have shown as out on one screen and hidden on the next.
 */
export function isLive(result: Releasable | null | undefined, now: Date = new Date()): boolean {
  if (!result) return false;
  if (result.status === 'published') return true;
  if (result.status !== 'pending') return false;
  /* A hold with no end was never a hold. */
  if (!result.releaseAt) return true;
  return new Date(result.releaseAt).getTime() <= now.getTime();
}

/** Published, but still inside its hold: nobody outside the office can reach it. */
export function isHeld(result: Releasable | null | undefined, now: Date = new Date()): boolean {
  return result?.status === 'pending' && !isLive(result, now);
}

/** Milliseconds until it goes out; 0 once it has. */
export function holdRemaining(result: Releasable | null | undefined, now: Date = new Date()): number {
  if (!isHeld(result, now) || !result?.releaseAt) return 0;
  return Math.max(0, new Date(result.releaseAt).getTime() - now.getTime());
}

/**
 * "58 minutes", "4 minutes", "under a minute".
 *
 * Minutes, never seconds counting down. A clock ticking off the seconds until
 * a child's report card goes to their parents reads as a countdown to a
 * launch, and the office does not need that: they need to know roughly how
 * long they have to change their mind.
 */
export function holdLabel(ms: number): string {
  if (ms <= 0) return 'now';
  const minutes = Math.ceil(ms / 60_000);
  if (minutes <= 1) return 'under a minute';
  if (minutes < 60) return `${minutes} minutes`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!rest) return hours === 1 ? '1 hour' : `${hours} hours`;
  return `${hours}h ${rest}m`;
}
