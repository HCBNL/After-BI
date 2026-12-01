/**
 * What is waiting for this person, on every screen rather than only on home.
 *
 * WHY THIS EXISTS
 *
 * The app already worked out what somebody has to do — the "To do" card on the
 * home screen has listed it for a while. The trouble is where that lives: a
 * teacher who signs in, goes straight to their lesson notes and works for
 * twenty minutes never sees it, and the one thing that has to happen before the
 * first lesson is the register. The work was computed and then left on a screen
 * nobody was looking at.
 *
 * So this lifts the same question into the shell, where the bell and the
 * navigation can both read it from any screen in the app.
 *
 * IT COSTS NOTHING EXTRA TO READ, AND THAT IS THE DESIGN
 *
 * The obvious way to build this is a second set of queries, and on a school of
 * five thousand pupils that would double the reads on every sign-in for a
 * number that is already on the screen next door. Instead every loader below
 * uses the SAME cache key the home screen passes (`qk.todo`, `qk.homeSummary`,
 * `qk.familySummary`), and `useAsync` seeds itself from that shared cache on
 * its first render. So:
 *
 *   • home loaded first  — the bell reads the cache and asks Firestore nothing;
 *   • the bell loaded first — home reads the cache and asks nothing;
 *   • neither  — one read, shared, exactly as before this existed.
 *
 * The deps are the person, their role and the term, none of which change as
 * they move around the app, so the shell fetches once per visit and not once
 * per screen. `npm run check:attention-reads` is the guard on that claim.
 *
 * WHAT IT DOES NOT DO
 *
 * No pop-up, no banner, no sound, and nothing that moves the page. A dot and a
 * count, which is the rule the owner's enquiries already follow — see the note
 * at the top of `lib/pending.ts`. Anything louder than that is read once and
 * dismissed for ever afterwards.
 *
 * It also does not keep a read/unread state of its own. An item is here
 * because the work is outstanding and it goes when the work is done; there is
 * nothing to mark as seen, and a "dismiss" would only let somebody hide a
 * register they still have to take.
 */

import { useMemo } from 'react';
import {
  BookOpenCheck,
  CalendarCheck,
  FileBarChart,
  FileQuestion,
  NotebookPen,
  Send,
  type LucideIcon,
} from 'lucide-react';
import { useAsync } from './useAsync';
import { useAuth } from '@/context/AuthContext';
import { useOptionalSchool } from '@/context/SchoolContext';
import { qk } from '@/lib/queryCache';
import { childrenOf } from '@/lib/roles';
import { classLabel } from '@/lib/classLabel';
import { isWeekend, todayISO } from '@/lib/format';
import { useT } from '@/lib/i18n';
import {
  getFamilySummary,
  getHomeSummary,
  getTodoCounts,
  registersOutstanding,
  teacherClasses,
  termPosition,
} from '@/lib/db';
import { PORTAL_ROOT } from '@/lib/tiles';

export interface AttentionItem {
  /** Stable across refreshes, so React keeps the row rather than remounting it. */
  id: string;
  /**
   * The action this belongs to, from `lib/tiles.ts`.
   *
   * It is what puts the dot on the right button: the rail, the bottom bar, the
   * menu sheet and the home tiles all read `usePending(action.id)` already and
   * have done since the owner's enquiries. Nothing in those components needs
   * to know what is being counted, which is why they need no change at all.
   */
  actionId: string;
  /** One line, translated: what is waiting. */
  title: string;
  /** One line, translated: which classes, how many, who from. */
  detail?: string;
  to: string;
  /** How many. Drives the dot's number and the bell's total. */
  count: number;
  icon: LucideIcon;
  /**
   * `now` is work with a deadline today — the register, and only the register.
   * Everything else is `waiting`: real, but it does not matter whether it is
   * done at nine or at four. The bell sorts on this, because a list that puts
   * "3 drafts to send" above "the register is not marked" is a list that has
   * misunderstood a school day.
   */
  tone: 'now' | 'waiting';
}

/**
 * The dot wiring is NOT in here, and that was a bug before it was a decision.
 *
 * This hook is read by every bell, and on the home screen two of them are
 * mounted at once: the one in the coloured panel, and the one in the white
 * header, which is hidden with a CSS class rather than unmounted. When the
 * `setPending` effect lived in this hook, both wrote the same counts —
 * harmless — and then navigating off home unmounted the panel's bell, whose
 * cleanup set every count back to zero while the header's bell, still mounted,
 * had no reason to re-run and put them back. The dots went dark and stayed
 * dark until something else changed.
 *
 * So the side effect belongs to exactly one owner. `AttentionWatch` is that
 * owner, mounted once by the shell, in the same way `EnquiryWatch` already
 * owns the owner's enquiry count. This hook is now pure: it answers a
 * question and changes nothing.
 */
export interface Attention {
  items: AttentionItem[];
  /** Everything outstanding, added up — the number on the bell. */
  total: number;
  loading: boolean;
}

const EMPTY: AttentionItem[] = [];

export function useAttention(): Attention {
  const t = useT();
  const { user } = useAuth();
  /*
   * Optional, because this hook runs inside the home panel and the home panel
   * is shared with the platform owner's console — which has no `SchoolProvider`
   * above it, because the owner belongs to no school. Demanding one threw on
   * the owner's home screen and took the whole page down with it.
   *
   * Outside a school there is no term, no class list and therefore nothing
   * waiting: every branch below is already guarded by the person's role, and
   * the owner has none of those roles, so the hook answers "nothing" and reads
   * nothing at all.
   */
  const school = useOptionalSchool();
  const currentTerm = school?.currentTerm ?? null;
  const classes = useMemo(() => school?.classes ?? [], [school]);
  const startedTerms = useMemo(() => school?.startedTerms ?? [], [school]);

  const role = user?.role;
  const isOffice = role === 'superadmin' || role === 'admin';
  const isTeacher = role === 'teacher';
  const isFamily = role === 'pg';
  const root = role ? PORTAL_ROOT[role] : '';

  const today = todayISO();
  /* A Saturday is not a day somebody forgot to take the register, and neither
     is the middle of the holidays. Same test the home screen uses. */
  const schoolDay = !isWeekend(today) && !(currentTerm?.startDate && termPosition(currentTerm).onBreak);

  const mine = useMemo(() => (isTeacher && user ? teacherClasses(user, classes) : []), [isTeacher, user, classes]);
  const mineKey = mine.map((c) => c.id).join('|');
  const childKey = childrenOf(user).join('|');

  /* ------------------------------------------------- the office and teachers */
  const { data: summary, loading: summaryLoading } = useAsync(
    async () => {
      if (!user || (!isOffice && !isTeacher) || !currentTerm) return null;
      return getHomeSummary({
        role: user.role,
        termId: currentTerm.id,
        teacherId: isTeacher ? user.id : undefined,
      });
    },
    [user?.id, role, currentTerm?.id],
    {
      /* Handled, never thrown: this hook runs in the shell, on every screen.
         A summary that could not be fetched must not be able to take down the
         screen somebody is working on. */
      handleError: true,
      label: 'What is waiting',
      cache:
        user && (isOffice || isTeacher) ? qk.homeSummary(role ?? '', currentTerm?.id ?? '', user.id) : undefined,
    },
  );

  const { data: extra, loading: extraLoading } = useAsync(
    async () => {
      if (!user || (!isOffice && !isTeacher) || !currentTerm?.id) return null;
      const [counts, owing] = await Promise.all([
        getTodoCounts({
          role: user.role,
          termId: currentTerm.id,
          teacherId: isTeacher ? user.id : undefined,
          today,
        }),
        isTeacher && schoolDay && mine.length
          ? registersOutstanding(
              mine.map((c) => c.id),
              today,
            )
          : Promise.resolve(null),
      ]);
      return { counts, owing };
    },
    [user?.id, role, currentTerm?.id, mineKey, today],
    {
      handleError: true,
      label: 'What is waiting',
      cache: user && (isOffice || isTeacher) ? qk.todo(role ?? '', currentTerm?.id ?? '', user.id, today) : undefined,
    },
  );

  /* ---------------------------------------------------------- the family */
  const { data: family, loading: familyLoading } = useAsync(
    async () => {
      if (!user || !isFamily || !currentTerm) return null;
      return getFamilySummary(childrenOf(user), startedTerms, currentTerm);
    },
    [user?.id, role, currentTerm?.id, childKey, startedTerms.length],
    {
      handleError: true,
      label: 'What is waiting',
      cache: user && isFamily ? qk.familySummary(user.id, currentTerm?.id ?? '', childKey) : undefined,
    },
  );

  const items = useMemo<AttentionItem[]>(() => {
    if (!user || !role) return EMPTY;
    const list: AttentionItem[] = [];

    /* ------------------------------------------------------------ teacher */
    if (isTeacher) {
      const owing = extra?.owing ?? null;
      if (owing?.length) {
        const names = owing.map((id) => classLabel(classes.find((c) => c.id === id))).filter(Boolean);
        list.push({
          id: 'register',
          actionId: 'register',
          title: t('Take the register'),
          /* Named while there are few enough to read at a glance, counted
             after that — a bell is not the place for a list of nine classes. */
          detail:
            names.length && names.length <= 3
              ? names.join(', ')
              : t('{n} of your classes are not marked yet.', { n: owing.length }),
          to: `${root}/register`,
          count: owing.length,
          icon: CalendarCheck,
          tone: 'now',
        });
      }

      const returned = extra?.counts.returned ?? 0;
      if (returned) {
        list.push({
          id: 'notes-returned',
          actionId: 'lesson-notes-teacher',
          title: t(returned === 1 ? 'A lesson note was sent back' : 'Lesson notes sent back'),
          detail: t('Make the changes the head asked for, then send again.'),
          to: `${root}/lesson-notes`,
          count: returned,
          icon: NotebookPen,
          tone: 'waiting',
        });
      }

      const drafts = extra?.counts.drafts ?? 0;
      if (drafts) {
        list.push({
          id: 'notes-drafts',
          actionId: 'lesson-notes-teacher',
          title: t(drafts === 1 ? 'A draft to send' : 'Drafts to send'),
          detail: t('Written, but not yet sent to the head for approval.'),
          to: `${root}/lesson-notes`,
          count: drafts,
          icon: Send,
          tone: 'waiting',
        });
      }

      const testsReturned = extra?.counts.testsReturned ?? 0;
      if (testsReturned) {
        list.push({
          id: 'tests-returned',
          actionId: 'questions',
          title: t(testsReturned === 1 ? 'A test was sent back' : 'Tests sent back'),
          detail: t('The head left a note on a paper you set.'),
          to: `${root}/questions`,
          count: testsReturned,
          icon: FileQuestion,
          tone: 'waiting',
        });
      }
    }

    /* ------------------------------------------------------------- office */
    if (isOffice) {
      const waiting = summary?.waiting ?? 0;
      if (waiting) {
        list.push({
          id: 'approvals',
          actionId: 'approvals',
          title: t('Waiting for your approval'),
          detail: t(
            waiting === 1
              ? '{n} lesson note or test sent up by teachers.'
              : '{n} lesson notes or tests sent up by teachers.',
            { n: waiting },
          ),
          to: `${root}/approvals`,
          count: waiting,
          icon: BookOpenCheck,
          tone: 'waiting',
        });
      }

      const marked = extra?.counts.registersToday;
      if (schoolDay && classes.length && marked !== null && marked !== undefined) {
        const missing = classes.length - Math.min(marked, classes.length);
        if (missing > 0) {
          list.push({
            id: 'registers',
            actionId: 'office-take-register',
            title: t('Registers still to come'),
            detail: t('{done} of {total} classes marked today.', { done: marked, total: classes.length }),
            to: `${root}/register`,
            count: missing,
            icon: CalendarCheck,
            tone: 'now',
          });
        }
      }
    }

    /* ------------------------------------------------------------ family */
    if (isFamily) {
      const published = family?.published ?? 0;
      if (published) {
        list.push({
          id: 'results',
          actionId: 'family-results',
          title: t(published === 1 ? 'A report card to read' : 'Report cards to read'),
          detail: t('{n} published and ready to open.', { n: published }),
          to: `${root}/results`,
          count: published,
          icon: FileBarChart,
          tone: 'waiting',
        });
      }
    }

    /*
     * The register first, then everything else, each run newest-feeling first.
     * `sort` is stable in every engine this runs on, so items of the same tone
     * keep the order they were pushed in above — which is the order a person
     * would deal with them.
     */
    return list.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === 'now' ? -1 : 1));
  }, [user, role, isTeacher, isOffice, isFamily, extra, summary, family, classes, schoolDay, root, t]);


  const total = items.reduce((sum, item) => sum + item.count, 0);

  return {
    items,
    total,
    loading: summaryLoading || extraLoading || familyLoading,
  };
}
