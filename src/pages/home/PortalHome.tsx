/**
 * Home, for everybody.
 *
 * One component rather than four, because the shape of the home screen does not
 * change with the role. Only the numbers do.
 *
 * THE GREETING IS NOT HERE
 *
 * On a phone it is in the red panel (`HomeHero`), next to the photograph; on a
 * laptop it is in the header. See `AppShell.tsx`.
 *
 * WHAT IS ON A PHONE, IN ORDER
 *
 * The person picks one of two layouts, from the button beside their photograph
 * (see `useHomeLayout` and `HomeChooser`):
 *
 *   Tiles  the panel with every shortcut, the "To do" card, and the three
 *          numbers as banners sitting on the bottom bar.
 *   Cards  the panel with the three numbers as cards, six shortcuts as a
 *          list, the "To do" card, and tips sitting on the bottom bar.
 *
 * The "To do" card fills the space that used to be empty under the panel: it
 * is the work waiting for this person, read from the school's records.
 *
 * A laptop gets the same screen with more room (`HomeDesk.tsx`): the panel
 * across the top with the cubes and the curve, the numbers or the shortcuts
 * under it, then the "To do" card beside the term and the tips.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  CalendarCheck,
  CalendarPlus,
  ClipboardCheck,
  FileBarChart,
  FileCheck2,
  FileQuestion,
  FileSpreadsheet,
  GraduationCap,
  HeartPulse,
  Megaphone,
  NotebookPen,
  Send,
  Smartphone,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { SetupChecklist } from '@/components/home/SetupChecklist';
import { DeskHero, DeskShortcuts, TermCard } from '@/components/home/HomeDesk';
import { HomeHero } from '@/components/home/HomeHero';
import { TeacherToday } from '@/components/home/TeacherToday';
import type { Kpi } from '@/components/home/HomeKpis';
import { KpiBannerGrid, KpiBanners, TipSlides, type Tip } from '@/components/home/HomeSlides';
import { QuickList } from '@/components/home/QuickList';
import { TodoCard, type TodoItem } from '@/components/home/TodoCard';
import { NoticePop, unreadNotices } from '@/components/home/NoticePop';
import { useShell } from '@/components/layout/ShellContext';
import { useAsync } from '@/hooks/useAsync';
import { useAnnouncements } from '@/hooks/useAnnouncements';
import { useHomeLayout } from '@/hooks/useHomeLayout';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import {
  getFamilySummary,
  getHomeSummary,
  getTodoCounts,
  lessonNoteQueue,
  listStudentsPage,
  registersOutstanding,
  resultsForStudent,
  termPosition,
  termWeeks,
  teacherClasses,
  teacherSubjects,
  weekOfTerm,
  type TodoCounts,
  getSchoolTenant,
} from '@/lib/db';
import { childrenOf } from '@/lib/roles';
import { classLabel } from '@/lib/classLabel';
import { isWeekend, todayISO } from '@/lib/format';
import { installState, promptInstall } from '@/lib/pwa';
import { prefetchQuery, qk } from '@/lib/queryCache';
import { RegisterNag } from '@/components/home/RegisterNag';
import { BrandLoader } from '@/components/brand/Loader';
import { useBootDone } from '@/lib/boot';
import { PORTAL_ROOT } from '@/lib/tiles';
import { useT } from '@/lib/i18n';
import type { Role } from '@/types';
import { schoolTier } from '@/lib/plans';

/**
 * Cap how long a home read may hang.
 *
 * On a bad Nigerian mobile connection a Firestore query does not fail quickly —
 * it hangs, and the home screen sat on its loading skeleton for minutes before
 * anything appeared, which reads as a broken app. This turns "hang forever"
 * into "fail in twenty-five seconds" so the card flips to its own Try again
 * instead. The read that timed out is left to finish or fail on its own;
 * `useAsync` ignores a result that lands after a newer request, so nothing
 * stale can slip through. It never cancels a good read — only bounds a stuck
 * one.
 */
function withTimeout<T>(work: Promise<T>, ms = 25_000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('This is taking too long. Check your connection and try again.')),
      ms,
    );
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** A count that could not be read is unknown, not zero. See `TodoCard.tsx`. */
const NO_COUNTS: TodoCounts = {
  registersToday: null,
  published: null,
  returned: null,
  drafts: null,
  testsReturned: null,
};

/** "JSS 1A", "JSS 1A and JSS 1B", "JSS 1A, JSS 1B and JSS 2A". */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * The tips row at the foot of the Cards screen.
 *
 * Three per role, each a pointer to a screen that person has and may not have
 * found, then the install prompt where the browser offers one.
 * Written as what the thing does, not as a sales line.
 */
function tipsFor(role: Role | undefined, root: string): Tip[] {
  const tips: Tip[] = [];

  if (role === 'teacher') {
    tips.push(
      {
        id: 'register',
        tone: 'forest',
        motif: 'contour',
        icon: CalendarCheck,
        title: 'Everyone starts present',
        cta: { label: 'Take the register', to: `${root}/register` },
      },
      {
        id: 'ai-note',
        tone: 'ink',
        motif: 'rings',
        icon: Sparkles,
        title: 'GetSchool AI drafts the lesson note',
        cta: { label: 'Write a note', to: `${root}/lesson-notes` },
      },
      {
        id: 'scheme',
        tone: 'slate',
        motif: 'arcs',
        icon: BookMarked,
        title: 'Fill your scheme of work once',
        cta: { label: 'Open my scheme', to: `${root}/scheme` },
      },
    );
  } else if (role === 'superadmin' || role === 'admin') {
    tips.push(
      {
        id: 'publish',
        tone: 'forest',
        motif: 'rings',
        icon: BadgeCheck,
        title: 'Publish, and parents read it at once',
        cta: { label: 'Publish results', to: `${root}/results?step=publish` },
      },
      {
        id: 'onboarding',
        tone: 'ink',
        motif: 'grid',
        icon: UserPlus,
        title: 'Give every family a sign-in',
        cta: { label: 'Open onboarding', to: `${root}/accounts` },
      },
      {
        id: 'approvals',
        tone: 'slate',
        motif: 'contour',
        icon: BookOpenCheck,
        title: 'Approve lesson notes from your phone',
        cta: { label: 'Open approvals', to: `${root}/approvals` },
      },
    );
  } else if (role === 'pg') {
    tips.push(
      {
        id: 'results',
        tone: 'forest',
        motif: 'arcs',
        icon: FileBarChart,
        title: 'Report cards arrive here first',
        cta: { label: 'See results', to: `${root}/results` },
      },
      {
        id: 'attendance',
        tone: 'ink',
        motif: 'grid',
        icon: CalendarCheck,
        title: 'Every day, not just a percentage',
        cta: { label: 'Open attendance', to: `${root}/attendance` },
      },
      {
        id: 'health',
        tone: 'slate',
        motif: 'contour',
        icon: HeartPulse,
        title: 'Keep health details up to date',
        cta: { label: 'Open my children', to: `${root}/children` },
      },
    );
  }

  const install = installState();
  if (install === 'ready') {
    tips.push({
      id: 'install',
      tone: 'ink',
      motif: 'rings',
      icon: Smartphone,
      title: 'Put GetSchool on your home screen',
      cta: { label: 'Install', onClick: () => void promptInstall() },
    });
  } else if (install === 'ios') {
    tips.push({
      id: 'install',
      tone: 'ink',
      motif: 'rings',
      icon: Smartphone,
      /*
       * The whole instruction, as the title.
       *
       * This card has no button — iOS gives no way to ask — so what used to be
       * its body text was the only thing on it that said what to do. With the
       * paragraphs gone, the title has to carry it, and it is short enough to.
       */
      title: 'Add to Home Screen from Safari\u2019s Share menu',
    });
  }

  return tips;
}

export default function PortalHome() {
  const t = useT();
  const { user } = useAuth();
  const { currentTerm, classes, subjects, notices, settings, siteMedia, startedTerms, terms, classById } = useSchool();
  const [layout] = useHomeLayout(user?.id);
  const { openMenu } = useShell();

  const role = user?.role;
  const isOffice = role === 'superadmin' || role === 'admin';
  const isTeacher = role === 'teacher';
  const isFamily = role === 'pg';

  /* Stable across renders so it can be a dependency without re-firing. */
  const childKey = childrenOf(user).join('|');

  /*
   * One request, three aggregations, and only for the two roles that have
   * anything to summarise. A parent's home screen queries nothing at all.
   *
   * `handleError` because a failed summary must not take the home screen down
   * with it. The shortcuts underneath are the reason anybody opened this page
   * and they need no data at all; losing them because a counting query timed
   * out on a bad connection would be the worst trade in the app. The card says
   * so itself and offers to try again.
   */
  /*
   * Which plan this school is on, for the seal beside its name.
   *
   * One document, cached for the session: the plan changes when the platform
   * owner moves a school between tiers, which is a handful of times a year,
   * and the home screen is not where that needs to be noticed within seconds.
   * `handleError` because a seal is decoration next to a register — a failed
   * read must cost the badge and nothing else.
   */
  const { data: tenant } = useAsync(getSchoolTenant, [], { handleError: true, cache: 'tenant|' });
  const tier = tenant?.planId ? schoolTier(tenant) : undefined;

  const { data, loading: summaryLoading, error, reload } = useAsync(
    async () => {
      /*
       * No term, no summary.
       *
       * This used to run with `termId: ''`, which Firestore answers with an
       * empty result set — indistinguishable from a real term in which nobody
       * has done anything. A school with no calendar was shown a tidy row of
       * zeros for pupils, marks and compiled cards. The sibling loader below
       * (`getTodoCounts`) already refused in this case; this one did not.
       */
      if (!user || (!isOffice && !isTeacher) || !currentTerm) return null;
      return withTimeout(
        getHomeSummary({
          role: user.role,
          termId: currentTerm.id,
          teacherId: isTeacher ? user.id : undefined,
        }),
      );
    },
    [user?.id, role, currentTerm?.id],
    {
      handleError: true,
      cache:
        user && (isOffice || isTeacher) ? qk.homeSummary(role ?? '', (currentTerm?.id ?? ''), user.id) : undefined,
    },
  );

  /*
   * A family's own three numbers.
   *
   * Separate from `getHomeSummary` rather than a branch inside it, because it
   * answers a different question from different collections: that one counts
   * the school, this one counts one household's children. Sharing a function
   * would mean a parent's home screen carrying the office's aggregation code
   * and both being harder to read.
   */
  const { data: family, loading: familyLoading, error: familyError, reload: reloadFamily } = useAsync(
    async () => {
      if (!user || !isFamily || !currentTerm) return null;
      return withTimeout(getFamilySummary(childrenOf(user), startedTerms, currentTerm));
    },
    [user?.id, role, currentTerm?.id, childKey, startedTerms.length],
    {
      handleError: true,
      cache: user && isFamily ? qk.familySummary(user.id, (currentTerm?.id ?? ''), childKey) : undefined,
    },
  );

  /*
   * WHAT THE "TO DO" CARD NEEDS BEYOND THE SUMMARY.
   *
   * At most three counting queries for the office or a teacher — each a
   * `count()` aggregation, billed as one read however many rows it counts —
   * plus, for a teacher on a school day, one document read per class they
   * teach to see whose register is still open. That is the same by-id read the
   * register reminder already makes, and it is answerable from the offline
   * cache. A parent's card is built from the family summary and costs nothing.
   */
  const today = todayISO();
  // No register is due at a weekend or during the mid-term break.
  const schoolDay = !isWeekend(today) && !(currentTerm?.startDate && termPosition(currentTerm).onBreak);
  const mine = useMemo(() => (isTeacher && user ? teacherClasses(user, classes) : []), [isTeacher, user, classes]);
  const mineKey = mine.map((c) => c.id).join('|');

  const {
    data: extra,
    loading: extraLoading,
    error: extraError,
    reload: reloadExtra,
  } = useAsync(
    async () => {
      if (!user || (!isOffice && !isTeacher) || !currentTerm?.id) return null;
      const [counts, owing] = await Promise.all([
        withTimeout(
          getTodoCounts({
            role: user.role,
            termId: currentTerm?.id,
            teacherId: isTeacher ? user.id : undefined,
            today,
          }),
        ),
        isTeacher && schoolDay && mine.length
          ? withTimeout(
              registersOutstanding(
                mine.map((c) => c.id),
                today,
              ),
            )
          : Promise.resolve(null),
      ]);
      return { counts, owing };
    },
    [user?.id, role, currentTerm?.id, mineKey, today],
    {
      handleError: true,
      cache: user && (isOffice || isTeacher) ? qk.todo(role ?? '', (currentTerm?.id ?? ''), user.id, today) : undefined,
    },
  );

  /*
   * ONE LOADER, NOT A SCREENFUL OF SKELETONS.
   *
   * Until this person's numbers have arrived, the home screen is the brand
   * loader and nothing else — the same one the school gate shows, so the two
   * hand over without a flicker — and then the whole screen appears at once.
   * A screen that has been seen this visit comes back from the cache at once
   * and never shows the loader at all.
   *
   * Patience is capped at five seconds. On a connection bad enough to take
   * longer, the shortcuts are what somebody needs, and they need no data; the
   * cards whose numbers are still on their way simply appear when they land.
   */
  const [patience, setPatience] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setPatience(true), 5000);
    return () => window.clearTimeout(timer);
  }, []);
  const summarySettled = Boolean(error) || (!summaryLoading && data !== undefined);
  const extraSettled = Boolean(extraError) || (!extraLoading && extra !== undefined);
  const familySettled = Boolean(familyError) || (!familyLoading && family !== undefined);
  const ready =
    patience || (isFamily ? familySettled : isOffice || isTeacher ? summarySettled && extraSettled : true);
  // Lift the start-up splash only once this screen can draw for real.
  useBootDone(Boolean(user) && ready);

  /*
   * REFRESH WHEN THE APP IS REOPENED.
   *
   * An installed PWA is not reloaded the way a browser tab is — a teacher taps
   * the icon and the same process wakes with whatever it last had on screen,
   * which after a spell of no signal is the "could not reach the school
   * records" card. So when the app comes back to the foreground, a read that
   * had failed is tried again on its own, and the card recovers without anybody
   * pressing Try again. Only a failed read is retried: a screen that is showing
   * its numbers is left alone, so this costs nothing on a normal reopen.
   */
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (error) reload();
      if (familyError) reloadFamily();
      if (extraError) reloadExtra();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [error, familyError, extraError, reload, reloadFamily, reloadExtra]);

  /*
   * WARM THE NEXT SCREEN WHILE NOBODY IS WAITING.
   *
   * The cache above makes returning to a screen instant; this makes the FIRST
   * visit of the session fast too, by loading the one or two screens a person
   * almost always opens from home before their finger gets there. Each call is
   * de-duplicated and swallows its own failure, so at worst a warm is wasted
   * and the screen loads the ordinary way. The loaders and cache keys mirror
   * the destination screens exactly — through the same `qk` builders — so a
   * warm cannot land under a key the screen will not read.
   */
  useEffect(() => {
    if (!user || !currentTerm?.id) return;

    if (isOffice) {
      void prefetchQuery(qk.students('', 'active', '', 0), () =>
        listStudentsPage({ status: 'active' }),
      );
      void prefetchQuery(qk.approvals(currentTerm?.id), () => lessonNoteQueue(currentTerm?.id));
    }

    if (isFamily) {
      /* The report card is the one thing a parent opens. Warm the first
         child's, which is the one the results screen shows first. */
      const firstChild = childrenOf(user)[0];
      if (firstChild && terms.length) {
        /* `terms`, not `startedTerms` — this is exactly what FamilyResults keys
           and loads on, and a warm under any other key is a warm nobody reads. */
        const termKey = terms.map((t) => t.id).join('|');
        void prefetchQuery(qk.familyResults(firstChild, termKey), async () => ({
          entries: await resultsForStudent(firstChild, terms),
        }));
      }
    }
    // Runs when the person or the term changes; prefetchQuery dedups the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, role, currentTerm?.id, childKey, startedTerms.length, terms.length]);

  const root = role ? PORTAL_ROOT[role] : '/';


  /**
   * Three, never four.
   *
   * Each one answers a question somebody actually asks at 7am, and each is
   * something they can act on from the card. A number nobody can do anything
   * about is a number that belongs on a report, not a home screen.
   */
  const kpis = useMemo<Kpi[]>(() => {
    /*
     * `role` only, not `!data || !role`. A family never has `data` — the office
     * summary is not read for them — so the old guard returned nothing for
     * every parent, and the one card the family branch below promises to draw
     * straight away never drew: a grey placeholder sat there for good. The
     * office and teacher branches check for `data` themselves.
     */
    if (!role) return [];

    /*
     * There are no backgrounds to choose any more.
     *
     * These three cards used to sit on photographs uploaded once for the whole
     * platform. They are drawn rather than dressed now — see `BannerCard` in
     * `components/home/HomeSlides.tsx` for why.
     */

    if (isOffice) {
      if (!data) return [];
      const roll = data.students;
      return [
        {
          key: 'roll',
          label: t('On the roll'),
          value: String(roll),
          /*
            Two counts in one sentence, and French does not agree with English
            on where either goes. Built from a whole sentence with named slots
            rather than by gluing fragments together, so the translation is
            free to put the classes before the teachers if that is how the
            sentence runs.
          */
          caption: t(
            data.teachers === 1
              ? '{teachers} teacher across {classes} classes.'
              : '{teachers} teachers across {classes} classes.',
            { teachers: data.teachers, classes: classes.length },
          ),
          icon: <Users size={18} />,
          action: { label: t('+ Admit a student'), to: `${root}/students` },
          secondary: { label: t('View students'), to: `${root}/students` },
        },
        {
          key: 'results',
          label: t('Report cards'),
          value: String(data.compiled),
          caption: roll
            ? t('Built this term. {percent}% of the roll.', {
                percent: Math.min(100, Math.round((data.compiled / roll) * 100)),
              })
            : t('Built this term.'),
          icon: <FileCheck2 size={18} />,
          progress: roll ? (data.compiled / roll) * 100 : 0,
          tone: 'good',
          action: { label: t('+ Compile results'), to: `${root}/results` },
          secondary: { label: t('View results'), to: `${root}/results` },
        },
        {
          key: 'approvals',
          label: t('Waiting for you'),
          value: String(data.waiting),
          caption: data.waiting
            ? t(
                data.waiting === 1
                  ? 'A lesson note a teacher has sent up for approval.'
                  : 'Lesson notes a teacher has sent up for approval.',
              )
            : t('Nothing is waiting to be approved.'),
          icon: <ClipboardCheck size={18} />,
          tone: 'warning',
          action: data.waiting ? { label: t('Read and approve'), to: `${root}/approvals` } : undefined,
        },
      ];
    }

    /*
     * THE FAMILY'S THREE.
     *
     * Same three pictures as the office and the teacher see, because the
     * backdrop is the platform's and only the figures belong to the account —
     * which is the whole point of the banners living in `site/home` rather
     * than on a school. A parent opening the app gets the same shaped screen
     * their child's teacher does.
     *
     * The attendance card is named for the child so nobody has to guess whose
     * figure it is. See `getFamilySummary` for why it is one child and not an
     * average of the household.
     */
    if (isFamily) {
      /*
       * NEVER RETURN NOTHING FOR A PARENT.
       *
       * This returned `[]` while the summary was in flight, and `[]` with
       * `placeholders` set to three is a shimmering skeleton — for up to the
       * 25-second timeout, and indefinitely if the read simply never settles.
       * A parent signing in to read one report card sat looking at three grey
       * rectangles.
       *
       * The fix is not a shorter timeout. It is that we already KNOW the thing
       * a parent most wants confirmed — how many children they have with this
       * school — from their own profile, with no read at all. So draw that
       * card immediately and let attendance and report cards fill in behind
       * it. The screen is useful in the first frame and gets better, rather
       * than being useless until everything arrives.
       */
      const known = childrenOf(user).length;

      if (!family) {
        return [
          {
            key: 'children',
            label: t(known === 1 ? 'Your child' : 'Your children'),
            value: String(known),
            caption: t('Their classes, health details and how the school reaches you.'),
            icon: <Users size={18} />,
            secondary: { label: t('Open'), to: `${root}/children` },
          },
        ];
      }
      /*
       * `daysOpen === 0` is the test, not `rate === null`.
       *
       * A term with no register taken yet is a real, non-null summary whose
       * rate is 0 — it is the absence of data, not a bad attendance record,
       * and showing either "0%" or a cheerful "100%" would be a lie about a
       * child. Both were shipped at different points; this is the honest one.
       */
      const marked = family.attendance?.daysOpen ?? 0;
      const rate = marked > 0 ? (family.attendance?.rate ?? null) : null;
      const first = family.focus?.firstName ?? 'your child';

      return [
        {
          key: 'attendance',
          label: t('Attendance'),
          value: rate === null ? '—' : `${rate}%`,
          caption:
            rate === null
              ? t('No register has been taken this term yet.')
              : t('{name} this term. {present} of {open} days.', {
                  name: first,
                  present: family.attendance?.present ?? 0,
                  open: family.attendance?.daysOpen ?? 0,
                }),
          icon: <CalendarCheck size={18} />,
          progress: rate ?? undefined,
          tone: rate !== null && rate < 85 ? 'warning' : 'good',
          action: { label: t('See the days'), to: `${root}/attendance` },
        },
        {
          key: 'results',
          label: t('Report cards'),
          value: String(family.published),
          caption: family.published
            ? t('Published and ready to read.')
            : t('Nothing published yet. It appears here the moment the school releases it.'),
          icon: <FileCheck2 size={18} />,
          action: family.published ? { label: t('Read them'), to: `${root}/results` } : undefined,
        },
        {
          key: 'children',
          label: t(family.children === 1 ? 'Your child' : 'Your children'),
          value: String(family.children),
          caption:
            family.children === 1
              ? t('{name}\u2019s class, health details and how the school reaches you.', { name: first })
              : t('Their classes, health details and how the school reaches you.'),
          icon: <Users size={18} />,
          secondary: { label: t('Open'), to: `${root}/children` },
        },
      ];
    }

    if (isTeacher) {
      if (!data) return [];
      /*
       * THE SAME RULE THE SCREENS USE, AND THAT IS THE FIX.
       *
       * This card read `classes.filter(c => user.levels.includes(c.level))`,
       * which is a second, private answer to a question the app already
       * answers in one place. `teacherClasses` filters on `teachingClassIds`,
       * and that is what My classes, the register and the score sheet all
       * open, and what the security rules check a write against.
       *
       * The two disagree in both directions. An account saved with class ids
       * but no year groups — `createAccount` drops `levels` when the array is
       * empty — has `teachingClassIds` and no `levels`, so the teacher could
       * take a register this morning and still be told they had 0 classes,
       * which is the fault that was reported. A class created after the
       * teacher was last saved skews it the other way.
       *
       * A summary card whose number contradicts the screen it links to is
       * worse than no card, so there is now one source of truth for both.
       *
       * NOTE FOR THE OFFICE, which no code can fix from here: because
       * `teachingClassIds` is a snapshot taken when a teacher is saved, adding
       * a new class does not add it to anybody. The teachers who take that
       * year group have to be saved again. See `saveTeaching` in db.ts.
       */
      const mine = teacherClasses(user, classes);
      const mySubjects = teacherSubjects(user, subjects);

      return [
        {
          key: 'classes',
          label: t('Your classes'),
          value: String(mine.length),
          caption: mine.length
            ? t(
                mySubjects.length === 1
                  ? '{count} subject on your profile.'
                  : '{count} subjects on your profile.',
                { count: mySubjects.length },
              )
            : t('The office has not put you on a class yet.'),
          icon: <GraduationCap size={18} />,
          secondary: { label: t('Open my classes'), to: `${root}/classes` },
        },
        {
          key: 'notes',
          label: t('Lesson notes'),
          value: String(data.notes),
          caption: t('Written this term.'),
          icon: <BookOpen size={18} />,
          action: { label: t('+ New lesson note'), to: `${root}/lesson-notes` },
        },
        {
          key: 'marks',
          label: t('Marks'),
          /*
           * Counted against the school's subject list, not against the raw ids
           * on the profile. A subject that has been deleted is still an id on
           * every teacher who took it, and counting those told a teacher they
           * could enter marks for a subject that no longer exists.
           */
          value: String(mySubjects.length),
          caption: t('Subjects you can enter marks for this term.'),
          icon: <ClipboardCheck size={18} />,
          action: { label: t('+ Enter marks'), to: `${root}/scores` },
        },
      ];
    }

    return [];
    /* `t` in the list on purpose: switching language has to rebuild these
       labels, and without it the cards keep the wording of the language the
       screen was first painted in. */
  }, [data, family, role, isOffice, isTeacher, isFamily, classes, subjects, user, root, siteMedia, t]);

  /**
   * The rows of the "To do" card.
   *
   * See `TodoCard.tsx` for the three kinds of row, and for why a number that
   * could not be read is left out rather than shown as zero.
   */
  /*
   * An unopened notice sits at the top of the to-do list until it is read.
   * The card asks once; this is what remembers, and it is why nobody needs a
   * bell to find out whether there is anything waiting.
   */
  /* The school's board, shared with the bell and the Menu dot under one key. */
  const board = useAnnouncements(role === 'owner');

  const noticeTodo = useMemo<TodoItem[]>(
    () =>
      unreadNotices(notices, user?.id ?? '').map((notice) => ({
        id: `notice-${notice.id}`,
        title: notice.title,
        detail: t('A notice from GetSchool'),
        to: `${root}/notices`,
        icon: Megaphone,
        state: 'todo' as const,
      })),
    [notices, user?.id, root, t],
  );

  /*
   * And the school's own board, which was reaching nobody on this screen.
   *
   * Two notice systems run side by side: the platform's, handled above, and
   * the school's own, which is what an administrator posts from Notices. The
   * second had exactly one indicator — the bell in the app header — and that
   * header is hidden on this screen, so a notice posted by the office was
   * invisible to everybody standing on the page they open first.
   *
   * It goes in the to-do list for the same reason the platform's does: an
   * unopened notice IS something waiting for this person, and the list is
   * already the place this screen answers that question. Reading one on the
   * Notices screen marks it, and the row disappears by itself.
   */
  const boardTodo = useMemo<TodoItem[]>(
    () =>
      board.unread.map((notice) => ({
        id: `board-${notice.id}`,
        title: notice.title,
        detail: t('A notice from the school'),
        to: `${root}/notices`,
        icon: Megaphone,
        state: 'todo' as const,
      })),
    [board.unread, root, t],
  );

  const todo = useMemo<{ items: TodoItem[]; loading: boolean; failed: boolean }>(() => {
    const items: TodoItem[] = [];
    if (!user || !role) return { items, loading: false, failed: false };

    /* ------------------------------------------------------------ family */
    if (isFamily) {
      if (!family) return { items, loading: !familyError, failed: Boolean(familyError) };
      const first = family.focus?.firstName ?? 'your child';

      if (family.published) {
        items.push({
          id: 'results',
          state: 'info',
          icon: FileBarChart,
          to: `${root}/results`,
          title: t(family.published === 1 ? 'A report card to read' : 'Report cards to read'),
          detail: t('{n} published and ready to open.', { n: family.published }),
        });
      }

      const marked = family.attendance?.daysOpen ?? 0;
      if (family.attendance && marked > 0) {
        items.push({
          id: 'attendance',
          state: 'info',
          icon: CalendarCheck,
          to: `${root}/attendance`,
          title: t('Attendance this term: {rate}%', { rate: family.attendance.rate }),
          detail: t('{name} was in school {present} of {open} days.', {
            name: first,
            present: family.attendance.present,
            open: marked,
          }),
        });
      }

      if (family.focus) {
        const missing = !family.focus.bloodGroup || !family.focus.genotype;
        items.push(
          missing
            ? {
                id: 'health',
                state: 'todo',
                icon: HeartPulse,
                to: `${root}/children`,
                title: t('Add {name}\u2019s health details', { name: first }),
                detail: t('Blood group and genotype help the school act fast in an emergency.'),
              }
            : {
                id: 'health',
                state: 'done',
                icon: HeartPulse,
                to: `${root}/children`,
                title: t('Health details on file'),
                detail: t('{name}\u2019s blood group and genotype are recorded.', { name: first }),
              },
        );
      }
      return { items, loading: false, failed: false };
    }

    if (!isOffice && !isTeacher) return { items, loading: false, failed: false };

    /* Hold the card's shape until both reads have settled, one way or the other. */
    const summaryReady = Boolean(error) || (!summaryLoading && data !== undefined);
    const extraReady = Boolean(extraError) || (!extraLoading && extra !== undefined);
    if (!summaryReady || !extraReady) return { items, loading: true, failed: false };

    const counts: TodoCounts = extra?.counts ?? NO_COUNTS;

    /* ----------------------------------------------------------- teacher */
    if (isTeacher) {
      const owing = extra?.owing ?? null;
      if (owing) {
        if (owing.length) {
          const names = owing.map((id) => classLabel(classById(id))).filter(Boolean);
          items.push({
            id: 'register',
            state: 'todo',
            icon: CalendarCheck,
            to: `${root}/register`,
            count: owing.length,
            title: t('Take today\u2019s register'),
            detail:
              names.length === owing.length && owing.length <= 3
                ? t(owing.length === 1 ? '{classes} is not marked yet.' : '{classes} are not marked yet.', {
                    classes: joinNames(names),
                  })
                : t('{n} of your classes are not marked yet.', { n: owing.length }),
          });
        } else {
          items.push({
            id: 'register',
            state: 'done',
            icon: CalendarCheck,
            to: `${root}/register`,
            title: t('Registers taken'),
            detail:
              mine.length === 1
                ? t('Your class is marked for today.')
                : t('All {n} of your classes are marked for today.', { n: mine.length }),
          });
        }
      }

      if (counts.returned) {
        items.push({
          id: 'returned',
          state: 'todo',
          icon: NotebookPen,
          to: `${root}/lesson-notes`,
          count: counts.returned,
          title: t(counts.returned === 1 ? 'A lesson note was sent back' : 'Lesson notes sent back'),
          detail: t('Make the changes the head asked for, then send again.'),
        });
      }
      if (counts.drafts) {
        items.push({
          id: 'drafts',
          state: 'todo',
          icon: Send,
          to: `${root}/lesson-notes`,
          count: counts.drafts,
          title: t(counts.drafts === 1 ? 'A draft to send' : 'Drafts to send'),
          detail: t('Written, but not yet sent to the head for approval.'),
        });
      }
      if (counts.testsReturned) {
        items.push({
          id: 'tests',
          state: 'todo',
          icon: FileQuestion,
          to: `${root}/questions`,
          count: counts.testsReturned,
          title: t(counts.testsReturned === 1 ? 'A test was sent back' : 'Tests sent back'),
          detail: t('The head left a note on a paper you set.'),
        });
      }
      if (counts.returned === 0 && counts.drafts === 0) {
        items.push({
          id: 'notes',
          state: 'done',
          icon: NotebookPen,
          to: `${root}/lesson-notes`,
          title: t('Lesson notes up to date'),
          detail: data?.notes
            ? t('{n} written this term. None waiting on you.', { n: data.notes })
            : t('None waiting on you.'),
        });
      }
    }

    /* ------------------------------------------------------------ office */
    if (isOffice) {
      if (data) {
        items.push(
          data.waiting
            ? {
                id: 'approvals',
                state: 'todo',
                icon: BookOpenCheck,
                to: `${root}/approvals`,
                count: data.waiting,
                title: t('Waiting for your approval'),
                detail: t(
                  data.waiting === 1
                    ? '{n} lesson note or test sent up by teachers.'
                    : '{n} lesson notes or tests sent up by teachers.',
                  { n: data.waiting },
                ),
              }
            : {
                id: 'approvals',
                state: 'done',
                icon: BookOpenCheck,
                to: `${root}/approvals`,
                title: t('Approvals clear'),
                detail: t('Nothing is waiting for you to read.'),
              },
        );
      }

      /* The term is over and the school is still in it: point at the calendar. */
      if (currentTerm?.endDate && today > currentTerm.endDate) {
        items.push({
          id: 'term-ended',
          state: 'todo',
          icon: CalendarPlus,
          to: `${root}/settings?tab=term`,
          title: t('This term has ended'),
          detail: t('Move the school to the next term, or start the next session.'),
        });
      }

      if (schoolDay && classes.length && counts.registersToday !== null) {
        const marked = Math.min(counts.registersToday, classes.length);
        items.push(
          marked < classes.length
            ? {
                id: 'registers',
                state: 'todo',
                icon: CalendarCheck,
                to: `${root}/register`,
                count: classes.length - marked,
                title: t('Registers still to come'),
                detail: t('{done} of {total} classes marked today.', { done: marked, total: classes.length }),
              }
            : {
                id: 'registers',
                state: 'done',
                icon: CalendarCheck,
                to: `${root}/register`,
                title: t('Every register is in'),
                detail: t('All {n} classes marked today.', { n: classes.length }),
              },
        );
      }

      /*
       * Report cards only become a job late in term. Asking for them in week
       * two would be a row that nags for eleven weeks, so the row appears once
       * the first card is built or the last three weeks begin.
       */
      const week = currentTerm?.startDate ? weekOfTerm(currentTerm) : 0;
      if (data && data.students && (data.compiled > 0 || week >= termWeeks(currentTerm) - 3)) {
        items.push(
          data.compiled < data.students
            ? {
                id: 'compile',
                state: 'todo',
                icon: FileSpreadsheet,
                to: `${root}/results`,
                title: t('Build report cards'),
                detail: t('{done} of {total} built this term.', { done: data.compiled, total: data.students }),
              }
            : {
                id: 'compile',
                state: 'done',
                icon: FileSpreadsheet,
                to: `${root}/results`,
                title: t('Report cards built'),
                detail: t('All {n} built this term.', { n: data.students }),
              },
        );
      }

      if (data && data.compiled && counts.published !== null) {
        const unreleased = Math.max(0, data.compiled - counts.published);
        items.push(
          unreleased
            ? {
                id: 'publish',
                state: 'todo',
                icon: BadgeCheck,
                to: `${root}/results?step=publish`,
                count: unreleased,
                title: t('Release report cards'),
                detail: t('{n} built but not yet sent to parents.', { n: unreleased }),
              }
            : {
                id: 'publish',
                state: 'done',
                icon: BadgeCheck,
                to: `${root}/results?step=publish`,
                title: t('Report cards released'),
                detail: t('{n} published to parents.', { n: counts.published }),
              },
        );
      }
    }

    return { items, loading: false, failed: Boolean(error || extraError) };
  }, [
    user,
    role,
    isFamily,
    isOffice,
    isTeacher,
    family,
    familyError,
    data,
    summaryLoading,
    error,
    extra,
    extraLoading,
    extraError,
    root,
    mine,
    classById,
    classes.length,
    currentTerm,
    schoolDay,
    today,
    /* The to-do rows are sentences, so they rebuild when the language does. */
    t,
  ]);

  const tips = useMemo(() => tipsFor(role, root), [role, root]);

  if (!user) return null;

  /* Until the screen is ready: the brand loader, and nothing else. See `ready` above. */
  if (!ready) return <BrandLoader />;

  const placeholders = isOffice || isTeacher ? 3 : isFamily ? 1 : 0;
  const kpisFailed = Boolean(isFamily ? familyError : error);
  const retryKpis = isFamily ? reloadFamily : reload;
  const cards = layout === 'cards';

  return (
    /*
     * One set of pieces, laid out twice.
     *
     * On a phone it is a column at least as tall as the screen above the
     * bottom bar, so the row at the end (`mt-auto`) sits on the bar even when
     * there is little above it — see `.min-h-home`. From 1024px the same
     * pieces drop into a twelve-column grid: the panel across the top, the
     * numbers or the shortcuts under the curve, then the "To do" card on the
     * left with the term and the tips beside it. A piece only one of the two
     * uses says so with `lg:hidden` or `hidden lg:…`.
     */
    <div className="min-h-home flex flex-col gap-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
      {/* The phone's panel. */}
      <HomeHero
        user={user}
        layout={layout}
        kpis={kpis}
        kpiPlaceholders={placeholders}
        kpiFailed={kpisFailed}
        onKpiRetry={retryKpis}
        tier={tier}
      />

      {/* The laptop's panel: the same curve and cubes, with more room. */}
      <DeskHero
        className="hidden lg:col-span-12 lg:-mb-6 lg:block"
        user={user}
        layout={layout}
        kpis={kpis}
        kpiPlaceholders={placeholders}
        kpiFailed={kpisFailed}
        onKpiRetry={retryKpis}
        tier={tier}
      />

      {/*
        The pop, for whichever notice is waiting.

        It used to carry only GetSchool's own notices, so a notice the
        school posted — the one its parents and teachers actually need —
        announced itself with a dot on a bell and nothing else. The bell is
        easy to miss and was being missed. The school's board goes in here
        too now, and takes priority when both have something.
      */}
      <NoticePop
        notices={notices}
        board={board.unread}
        school={settings}
        onSchoolRead={board.markRead}
        to={`${root}/notices`}
        uid={user?.id ?? ''}
      />

      {/* Draws nothing unless a teacher owes a register today. */}
      <RegisterNag />

      {/*
        Laptop, under the curve. Tiles has the shortcuts on the panel, so the
        three numbers come here as banners; Cards has the numbers on the
        panel, so the shortcuts come here.
      */}
      <div className="hidden lg:col-span-12 lg:block">
        {cards ? (
          <DeskShortcuts role={user.role} />
        ) : (
          <KpiBannerGrid items={kpis} placeholders={placeholders} failed={kpisFailed} onRetry={retryKpis} />
        )}
      </div>

      {/* Phone, Cards: the numbers are on the panel, so the shortcuts come down here. */}
      {cards && <QuickList role={user.role} onMore={() => openMenu()} className="lg:hidden" />}

      {/*
        The work, and beside it on a laptop where the term stands: the two
        cards stretched to one height, so the row reads as one piece.
      */}
      <TodoCard
        className="lg:col-span-8 lg:self-stretch"
        items={[...noticeTodo, ...boardTodo, ...todo.items]}
        loading={todo.loading}
        failed={todo.failed}
        onRetry={() => {
          if (error) reload();
          if (extraError) reloadExtra();
          if (familyError) reloadFamily();
        }}
      />
      <div className="hidden lg:col-span-4 lg:flex lg:self-stretch">
        <TermCard />
      </div>

      {/* Only draws when the office has not set this teacher's subjects yet. */}
      {isTeacher && (
        <div className="empty:hidden lg:col-span-12">
          <TeacherToday />
        </div>
      )}

      {isOffice && data && (
        <div className="empty:hidden lg:col-span-12">
          <SetupChecklist
            state={{
              classes: classes.length,
              subjects: subjects.length,
              teachers: data.teachers,
              students: data.students,
              currentTerm: currentTerm?.id ? currentTerm : null,
            }}
          />
        </div>
      )}

      {/* Laptop: the tips, under the work, three to a view. */}
      <div className="hidden lg:col-span-12 lg:block">
        <TipSlides tips={tips} bleed={false} slideClassName="lg:basis-[calc((100%_-_1.5rem)/3)]" />
      </div>

      {/* Phone: the row that sits on the bottom bar. */}
      {cards ? (
        <TipSlides tips={tips} className="mt-auto lg:hidden" />
      ) : (
        <KpiBanners
          className="mt-auto lg:hidden"
          items={kpis}
          placeholders={placeholders}
          failed={kpisFailed}
          onRetry={retryKpis}
        />
      )}
    </div>
  );
}
