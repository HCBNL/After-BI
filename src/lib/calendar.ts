/**
 * The school year as a line, not a list.
 *
 * A school runs ONE session at a time. The office creates it, types its three
 * terms' dates, and starts it. The school then moves forward through it, one
 * term at a time, and when the last term is done the office closes the session.
 * Only then can the next one be created. Nothing is ever pre-made "for next
 * year": a session exists because somebody made it.
 *
 *   create ──► start ──► First ──► Second ──► Third ──► close ──► create …
 *              (not yet started: dates can still move)
 *
 * These are the rules, as pure functions, so the database code that enforces
 * them and the screen that draws them cannot disagree.
 *
 * WHAT "CLOSED" MEANS FOR A SESSION
 *
 * Either the office closed it (`closed: true` on the session), or it is an
 * older session whose every term was closed one by one before sessions could
 * be closed at all. Both are finished; neither blocks the next session.
 */

import type { AcademicSession, Term } from '@/types';

export interface SessionView {
  id: string;
  name: string;
  /** Oldest first. */
  terms: Term[];
  /** Missing only for an old term whose session document was never written. */
  session?: AcademicSession;
  closed: boolean;
  /** Has the school ever been in one of its terms? */
  started: boolean;
  /** The term the school is in now, if it is in this session. */
  current?: Term;
  start: string;
}

export type TermStatus = 'current' | 'closed' | 'upcoming' | 'not-started';

export function sessionViews(sessions: AcademicSession[], terms: Term[]): SessionView[] {
  const map = new Map<string, SessionView>();
  for (const session of sessions) {
    map.set(session.id, { id: session.id, name: session.name, terms: [], session, closed: false, started: false, start: session.startDate ?? '' });
  }
  for (const term of terms) {
    const view = map.get(term.sessionId) ?? {
      id: term.sessionId,
      name: term.sessionName,
      terms: [],
      closed: false,
      started: false,
      start: term.startDate,
    };
    view.terms.push(term);
    map.set(term.sessionId, view);
  }
  const views = [...map.values()];
  for (const view of views) {
    view.terms.sort((a, b) => a.startDate.localeCompare(b.startDate));
    view.current = view.terms.find((t) => t.isCurrent);
    view.started = Boolean(view.current) || view.terms.some((t) => t.closed) || Boolean(view.session?.startedAt);
    view.closed =
      view.session?.closed === true || (view.terms.length > 0 && view.terms.every((t) => t.closed && !t.isCurrent));
    if (!view.start) view.start = view.terms[0]?.startDate ?? '';
  }
  /* Newest first. */
  return views.sort((a, b) => b.start.localeCompare(a.start));
}

/**
 * The session the school is running (or has created and not started yet).
 *
 * Normally there is exactly one or none. A school that used the older screen
 * may have two left open; the one holding the current term wins, then the
 * newest. The others show as "still open" so the office can close them.
 */
export function openSession(views: SessionView[]): SessionView | undefined {
  const open = views.filter((v) => !v.closed);
  return open.find((v) => v.current) ?? open[0];
}

export function termStatus(term: Term, view: SessionView): TermStatus {
  if (term.isCurrent) return 'current';
  if (term.closed) return 'closed';
  return view.started ? 'upcoming' : 'not-started';
}

/** The term after `term` in its own session, if there is one. */
export function nextTerm(view: SessionView, term: Term): Term | undefined {
  const at = view.terms.findIndex((t) => t.id === term.id);
  return at === -1 ? undefined : view.terms[at + 1];
}

/** "2025/2026" → "2026/2027". Only ever a suggestion inside the create form. */
export function suggestSessionName(latest: string | undefined, today = new Date()): string {
  const years = latest?.match(/(\d{4})\D+(\d{4})/);
  if (years) return `${Number(years[1]) + 1}/${Number(years[2]) + 1}`;
  /* A Nigerian session starts in September: before then, it is last year's. */
  const year = today.getMonth() >= 7 ? today.getFullYear() : today.getFullYear() - 1;
  return `${year}/${year + 1}`;
}
