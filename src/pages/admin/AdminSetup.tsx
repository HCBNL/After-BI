/**
 * Setting a school up, in the order the data actually depends on.
 *
 * WHY THIS SCREEN EXISTS
 *
 * A new school is a set of empty collections and a person who has never seen
 * this app before. Nothing is broken and nothing is there — which is the
 * hardest state for software to be in, because no error is shown. Every screen
 * simply says "no students yet", and the order to fill them in is obvious only
 * to whoever wrote them.
 *
 * The home screen already carries a five-step card. This is the long version
 * it links to: every step, why it comes where it does, what happens if you do
 * it out of order, and what the school looks like once it is done.
 *
 * THE ORDER IS NOT A PREFERENCE
 *
 * Each step needs the one before it to exist:
 *
 *   term      Everything else is filed under a term. Marks, notes, registers,
 *             report cards — all of them carry a termId. Nothing can be
 *             entered before there is a term to enter it into.
 *   classes   A child is admitted into a class. A teacher is allocated to year
 *             groups. Neither can happen against a list that is empty.
 *   subjects  A teacher takes subjects; a score sheet is per subject. Doing
 *             this after allocating staff means going back and re-saving every
 *             teacher.
 *   teachers  Needs classes and subjects to point at. This is the step that is
 *             most often done too early, and the symptom is a staff room full
 *             of teachers who can open nothing.
 *   students  Needs classes. Admitting a child also creates their family's
 *             sign-in from the guardian details on the form, so this is where
 *             parents get their way in — no separate step.
 *   scheme    The teachers' own work, but it is worth asking for it in week
 *             one: it feeds the question bank and the lesson-note wizard.
 *
 * EVERY TICK IS READ, NEVER STORED
 *
 * A step is done when the thing it asks for actually exists in the database,
 * counted on this screen. There is no "onboarding complete" flag, because a
 * flag eventually disagrees with reality — a school that deletes its classes
 * would still be told it had finished.
 */

import { useT } from '@/lib/i18n';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookMarked,
  CalendarCheck,
  Check,
  GraduationCap,
  LayoutGrid,
  Library,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Badge, Card, ProgressBar,
  HintFooter,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import { listSchemes, listStudentsPage, listUsers } from '@/lib/db';
import { cn } from '@/lib/cn';

interface Step {
  n: number;
  title: string;
  /** One sentence on what you are doing. */
  what: string;
  /** Why it is here and not later. The part people skip and regret. */
  why: string;
  icon: typeof Users;
  to: string;
  cta: string;
  done: boolean;
  /** Shown instead of the CTA once it is done. */
  count?: string;
}

export default function AdminSetup() {
  const t = useT();
  const { user } = useAuth();
  const { classes, subjects, currentTerm, settings } = useSchool();

  /*
   * Three cheap aggregations and one small list. `countDocs` is a server-side
   * count — it does not read the documents — so this screen costs about as
   * much as opening the home page, however big the school is.
   */
  const { data, loading } = useAsync(
    async () => {
      const [teachers, students, schemes] = await Promise.all([
        listUsers('teacher').catch(() => []),
        /* One page of one, purely to learn whether the roll is empty — the
           number itself is not shown, only "on the roll" or not. */
        listStudentsPage({ limit: 1 })
          .then((page) => page.items.length)
          .catch(() => 0),
        listSchemes({ termId: (currentTerm?.id ?? '') }).catch(() => []),
      ]);
      return { teachers, students, schemes };
    },
    [currentTerm?.id],
    { key: currentTerm?.id, handleError: true },
  );

  const steps = useMemo<Step[]>(() => {
    const teachers = data?.teachers ?? [];
    const allocated = teachers.filter(
      (t: (typeof teachers)[number]) => (t.subjectIds ?? []).length && (t.levels ?? []).length,
    ).length;
    const students = data?.students ?? 0;
    const schemes = data?.schemes ?? [];

    return [
      {
        n: 1,
        title: t('Name the school and set the term'),
        what: t('Your school’s name, crest, colours and the grading scale, and which term you are in.'),
        why: t('Everything else is filed under a term — every mark, every register, every report card carries it. Nothing can be entered before there is a term to enter it into.'),
        icon: CalendarCheck,
        to: '/portal/admin/settings',
        cta: t('Open settings'),
        done: Boolean(currentTerm?.id) && settings.name !== 'Your School',
        count: currentTerm?.id ? `${currentTerm.name}, ${currentTerm.sessionName}` : undefined,
      },
      {
        n: 2,
        title: t('Add your classes'),
        what: t('The year groups this school actually runs — Nursery 1, Grade 3, JSS 2, whatever you have.'),
        why: t('A child is admitted into a class and a teacher is allocated to year groups. Neither can be done against an empty list.'),
        icon: LayoutGrid,
        to: '/portal/admin/classes',
        cta: t('Add classes'),
        done: classes.length > 0,
        count: t(classes.length === 1 ? '{n} class' : '{n} classes', { n: classes.length }),
      },
      {
        n: 3,
        title: t('Add your subjects'),
        what: t('What is taught, and to which groups. Igbo, French, Further Mathematics, anything your workshop runs.'),
        why: t('A teacher takes subjects and a score sheet is per subject. Doing this after allocating staff means going back and re-saving every teacher.'),
        icon: Library,
        to: '/portal/admin/subjects',
        cta: t('Add subjects'),
        done: subjects.length > 0,
        count: t(subjects.length === 1 ? '{n} subject' : '{n} subjects', { n: subjects.length }),
      },
      {
        n: 4,
        title: t('Add your teachers, and say what they teach'),
        what: t('A staff record each, then the subjects and year groups they take.'),
        why: t('This is the step most often done too early. A teacher saved before the classes and subjects exist has nothing to point at, and signs in to an app that will not let them open anything.'),
        icon: GraduationCap,
        to: '/portal/admin/staff',
        cta: t('Add teachers'),
        done: allocated > 0,
        count: teachers.length
          ? t('{done} of {total} allocated', { done: allocated, total: teachers.length })
          : undefined,
      },
      {
        n: 5,
        title: t('Give the teachers a way in'),
        what: t('A sign-in for each of them. The password shows once — write it down and hand it over.'),
        why: t('A staff record is the school’s note about a person. A sign-in is how that person opens the app. They are two different things, and a school that does only the first has a directory rather than a staffroom.'),
        icon: UserPlus,
        to: '/portal/admin/accounts',
        cta: t('Create sign-ins'),
        done: teachers.length > 0,
        count: teachers.length
          ? t(teachers.length === 1 ? '{n} teacher account' : '{n} teacher accounts', { n: teachers.length })
          : undefined,
      },
      {
        n: 6,
        title: t('Admit your students'),
        what: t('One form per child. The guardian’s details are on it.'),
        why: t('This is also where families get their way in: admitting a child creates the parent’s account from the email on the form, and a second child under the same email joins the same account. There is no separate parent step.'),
        icon: Users,
        to: '/portal/admin/students',
        cta: t('Admit students'),
        done: students > 0,
        count: students ? t('Children on the roll') : undefined,
      },
      {
        n: 7,
        title: t('Ask for the schemes of work'),
        what: t('Each teacher fills theirs in — seven two-week blocks per subject.'),
        why: t('It is the teachers’ own work, but it is worth asking for in week one. Once it is in, a lesson note can take its topic straight from the week.'),
        icon: BookMarked,
        to: '/portal/admin/scheme',
        cta: t('See the schemes'),
        done: schemes.length > 0,
        count: schemes.length ? t('{n} filed', { n: schemes.length }) : undefined,
      },
    ];
    /* `t` here too: the steps are rebuilt when the language changes. */
  }, [data, classes, subjects, currentTerm, settings, t]);

  const done = steps.filter((s) => s.done).length;
  const finished = done === steps.length;

  if (loading && !data) {
    return (
      <>
        <PageHeader title={t('Set up your school')} />
        <Loading label={t('Checking what is done')} rows={3} />
      </>
    );
  }

  return (
    <>
      <PageHeader title={t('Set up your school')} />

      {/* ---------------------------------------------------- where you are */}
      <Card className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold text-primary">
              {finished
                ? t('Your school is set up')
                : t('Step {n} of {total}', { n: Math.min(done + 1, steps.length), total: steps.length })}
            </h2>
            <p className="mt-1 text-[13.5px] leading-relaxed text-secondary">
              {finished
                ? t('Everything the app needs is in place. What follows is the term itself: the register each morning, marks as they come, report cards at the end.')
                : t('Each step needs the one before it. Doing them in order is the difference between an afternoon and a fortnight.')}
            </p>
          </div>
          <Badge tone={finished ? 'good' : 'neutral'}>
            {done} {t('of')} {steps.length}
          </Badge>
        </div>
        <div className="mt-4">
          <ProgressBar value={(done / steps.length) * 100} tone={finished ? 'good' : 'brand'} />
        </div>
      </Card>

      {finished && (
        <Alert tone="good" className="mb-5" title={t('Nothing left on this list')}>
          {t('Keep it bookmarked — if a class is ever emptied or a term rolls over, the step that needs doing turns itself back on. Nothing here is a stored flag; every tick is counted from what is actually in the school.')}
        </Alert>
      )}

      {/* --------------------------------------------------------- the steps */}
      <ol className="space-y-3">
        {steps.map((step) => {
          const Icon = step.icon;
          /* The one to do next — the first that is not done. */
          const isNext = !step.done && steps.findIndex((s) => !s.done) === steps.indexOf(step);

          return (
            <li key={step.n}>
              <Card
                className={cn(
                  'p-5',
                  isNext && 'border-brand-700/40 dark:border-brand-500/35',
                  step.done && 'opacity-[0.72]',
                )}
              >
                <div className="flex items-start gap-4">
                  <span
                    className={cn(
                      'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full text-[14px] font-bold',
                      step.done
                        ? 'bg-brand-700 text-white dark:bg-brand-500 dark:text-[#0b1f17]'
                        : 'bg-[var(--surface-sunken)] text-secondary',
                    )}
                    aria-hidden
                  >
                    {step.done ? <Check size={17} /> : step.n}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15.5px] font-bold text-primary">{step.title}</h3>
                      {isNext && <Badge tone="good">{t('Do this next')}</Badge>}
                    </div>

                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-secondary">{step.what}</p>

                    {/*
                      The reason, kept on screen rather than behind a tooltip.
                      Every one of these is a mistake somebody has actually
                      made, and reading it is cheaper than making it.
                    */}
                    <p className="mt-2 border-l-2 border-hairline pl-3 text-[12.5px] leading-relaxed text-muted">
                      {step.why}
                    </p>

                    <div className="mt-3.5 flex flex-wrap items-center gap-3">
                      <Link
                        to={step.to}
                        className={cn(
                          'tap inline-flex items-center gap-1.5 rounded-xl px-4 text-[13.5px] font-bold transition-colors',
                          step.done
                            ? 'border border-hairline text-secondary hover:text-primary'
                            : 'bg-brand-700 text-white hover:bg-brand-800',
                        )}
                      >
                        <Icon size={15} aria-hidden />
                        {step.done ? t('Open it') : step.cta}
                        <ArrowRight size={14} aria-hidden />
                      </Link>

                      {step.count && (
                        <span className="text-[12.5px] font-semibold text-muted">{step.count}</span>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
      </ol>

      {/* ------------------------------------------------------ after setup */}
      <Card className="mt-6">
        <h2 className="flex items-center gap-2 text-[16px] font-bold text-primary">
          <Sparkles size={16} className="text-brand-700 dark:text-brand-400" aria-hidden />
          {t('Then the term itself')}
        </h2>
        <HintFooter>
          {t('Setup is the part with an order. What follows is a rhythm, and it is short:')}
        </HintFooter>
        <ul className="mt-3 space-y-2.5">
          {[
            ['Every morning', 'Teachers mark the register. Everyone starts present; they tap only who is away. They are reminded if they have not.'],
            ['As marks come in', 'Teachers key them into the score sheet, one subject at a time. Nothing is frozen — a mark can be fixed in week nine.'],
            ['Whenever they teach', 'Lesson notes, drafted by GetSchool AI from the topic, sent up for the head teacher to approve.'],
            ['End of term', 'Compile the results, check the broadsheet, publish. Families read the report card the moment you do.'],
          ].map(([when, what]) => (
            <li key={when} className="flex gap-3">
              <span className="mt-[3px] w-[7.5rem] shrink-0 text-[12px] font-bold uppercase tracking-[0.06em] text-muted">
                {when}
              </span>
              <span className="text-[13.5px] leading-relaxed text-secondary">{what}</span>
            </li>
          ))}
        </ul>
      </Card>

      {user?.role === 'superadmin' && (
        <HintFooter label={t('What can only I do?')}>
          {t('You are a super administrator, so two things on this list are yours alone: locking a record so nobody can change it, and amending a register after a teacher has sent it. Both are written to the activity log against your name.')}
        </HintFooter>
      )}
    </>
  );
}
