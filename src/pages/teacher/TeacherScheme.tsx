/**
 * The scheme of work — what you plan to teach, in two-week blocks.
 *
 * WHY A TEACHER WOULD ACTUALLY FILL THIS IN
 *
 * Not because the app asks. Because they already write it: it is a printed
 * sheet in every Nigerian staffroom, it goes to the head teacher in week one,
 * and it is the first document an inspector asks for. Typing it here instead
 * of on paper costs the same few minutes and then it does three jobs — the
 * head teacher can read it, the lesson-note wizard knows what week it is, and
 * the question bank can set a paper across the whole term without the teacher
 * naming a single topic.
 *
 * That last one is the point. Filling this is how a teacher stops typing a
 * topic into a wizard forty times a term.
 *
 * WHY SEVEN ROWS AND NOT THIRTEEN
 *
 * A term is thirteen weeks. Thirteen boxes per subject, times three subjects,
 * is thirty-nine text fields at the start of term — a form that gets abandoned
 * two-thirds through, leaving the features that read it half-fed and
 * untrustworthy. Two-week blocks is seven rows and fills in a few minutes, and
 * "weeks 5–6" is precise enough for everything downstream.
 *
 * ONE SCHEME PER SUBJECT PER YEAR GROUP
 *
 * Not per class. JSS 1A and JSS 1B are taught the same syllabus, and asking
 * for it twice would be asking a teacher to type the same seven rows again for
 * a difference that does not exist.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState, type FormEvent } from 'react';
import { BookMarked, CalendarRange, Check, Save, Sparkles } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Select,
  Textarea,
  useToast,
  HintFooter,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import {
  fitBlocks,
  termWeeks,
  getScheme,
  saveScheme,
  schemeId,
  teachableClasses,
  teachableSubjects,
  termPosition,
} from '@/lib/db';
import { cn } from '@/lib/cn';
import type { SchemeBlock, SchoolSection } from '@/types';

export default function TeacherScheme() {
  const t = useT();
  const { user } = useAuth();
  const { classes, subjects: allSubjects, currentTerm } = useSchool();
  const toast = useToast();

  /*
   * AN ADMINISTRATOR SEES THE WHOLE SCHOOL; A TEACHER SEES THEIR OWN CLASSES.
   *
   * Both portals route to this page, and the tile in the office's menu is
   * called "Schemes of work — what each teacher plans to cover this term". But
   * the two lists below were built from `teacherClasses` and `teacherSubjects`,
   * which read `teachingClassIds` and `subjectIds` off the signed-in profile.
   * An administrator has neither — they do not teach — so both came back
   * empty, every dropdown had nothing in it, and the page rendered as though
   * the school had no subjects. It looked like the feature was missing rather
   * than mis-scoped.
   *
   * The office gets everything. It is their school.
   */
  const mySubjects = useMemo(
    () => teachableSubjects(user, allSubjects),
    [user, allSubjects],
  );

  /** The year groups in scope — this teacher's, or all of them for the office. */
  const myLevels = useMemo(() => {
    const seen = new Map<string, SchoolSection>();
    const scope = teachableClasses(user, classes);
    for (const cls of scope) {
      if (!seen.has(cls.level)) seen.set(cls.level, cls.section);
    }
    return [...seen].map(([level, section]) => ({ level, section }));
  }, [user, classes]);

  const [subjectId, setSubjectId] = useState('');
  const [level, setLevel] = useState('');

  const subject = mySubjects.find((s) => s.id === subjectId) ?? mySubjects[0] ?? null;
  const group = myLevels.find((l) => l.level === level) ?? myLevels[0] ?? null;

  const [blocks, setBlocks] = useState<SchemeBlock[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /*
   * The scheme, TAGGED WITH WHOSE IT IS.
   *
   * `useAsync` deliberately does not blank on a refetch — it keeps the last
   * result so screens do not flash empty — which means that for the whole
   * round trip after switching subject, `data` still holds the PREVIOUS
   * subject's scheme while the heading already says the new one. Without the
   * tag below, this screen showed Biology's topics under Chemistry's heading
   * and, if the teacher pressed Save in that window, wrote them to Chemistry's
   * document. Typing one character was worse: `edit()` seeds local state from
   * whatever is on screen, so the stale rows became the real ones and the
   * arriving scheme was discarded.
   *
   * So the result carries its own identity and everything below refuses to
   * believe it until it matches what is selected.
   */
  const { data, loading, reload } = useAsync(
    async () => {
      if (!subject || !group) return null;
      const scheme = await getScheme((currentTerm?.id ?? ''), subject.id, group.level);
      return { subjectId: subject.id, level: group.level, scheme };
    },
    [subject?.id, group?.level, currentTerm?.id],
    { handleError: true },
  );

  const fresh =
    data && data.subjectId === subject?.id && data.level === group?.level ? data.scheme : undefined;
  /* `undefined` means "not known yet", which is different from "none saved". */
  const settling = data !== null && fresh === undefined;

  /*
   * The rows on screen: whatever is stored, or seven empty ones.
   *
   * `blocks` (local) wins once the teacher has typed, so a re-render from the
   * async hook cannot wipe half-finished work. It is reset to null whenever
   * the subject or year group changes, which is what makes switching between
   * them show the right scheme rather than the last one's text.
   */
  /* As many blocks as this term has weeks for; see `fitBlocks`. */
  const weeks = termWeeks(currentTerm);
  const rows = blocks ?? fitBlocks(fresh?.blocks, weeks);
  /* No term, no position in it. The guard below stops this being drawn. */
  const { week: thisWeek, onBreak } = currentTerm ? termPosition(currentTerm) : { week: 0, onBreak: false };
  const filled = rows.reduce((sum, b) => sum + b.topics.filter((t) => t.trim()).length, 0);

  const switchTo = (nextSubject: string, nextLevel: string) => {
    setSubjectId(nextSubject);
    setLevel(nextLevel);
    setBlocks(null);
    setError(null);
  };

  const edit = (block: number, text: string) => {
    /* Nothing is editable until we know which scheme is on screen — otherwise
     * the first keystroke promotes the previous subject's rows to local state
     * and they can never be replaced. */
    if (settling) return;
    setBlocks(
      rows.map((b) =>
        b.block === block ? { ...b, topics: text.split('\n') } : b,
      ),
    );
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!subject || !group || !user) return;
    setBusy(true);
    setError(null);
    try {
      await saveScheme(
        {
          id: schemeId((currentTerm?.id ?? ''), subject.id, group.level),
          termId: (currentTerm?.id ?? ''),
          termName: currentTerm?.name ?? '',
          subjectId: subject.id,
          subjectName: subject.name,
          level: group.level,
          section: group.section,
          blocks: rows,
          teacherId: user.id,
          teacherName: `${user.title ?? ''} ${user.firstName} ${user.lastName}`.trim(),
          createdAt: fresh?.createdAt ?? new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        user,
      );
      setBlocks(null);
      reload();
      toast.success(
        t('Scheme saved'),
        t('Lesson notes can now pick the topic straight from the week.'),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save it.');
    } finally {
      setBusy(false);
    }
  };

  /*
   * No term, no scheme of work.
   *
   * This screen used to draw itself regardless: with no calendar set up it
   * printed "First Term,  · week 1 of 13" — a term name the app invented, an
   * empty session and a week count out of a term that did not exist — and
   * saving filed the scheme under the document id `_<subject>_<level>`, an
   * orphan belonging to no term at all. A scheme of work is thirteen weeks of
   * a particular term; without one there is nothing to plan against.
   */
  if (!currentTerm) {
    return (
      <>
        <PageHeader title={t('Scheme of work')} />
        <EmptyState
          icon={<BookMarked size={22} />}
          title={t('The school has no current term')}
          description={t('A scheme of work belongs to a term. Once the office has set this session\'s terms and marked one as current, yours appears here.')}
        />
      </>
    );
  }

  if (!mySubjects.length || !myLevels.length) {
    return (
      <>
        <PageHeader title={t('Scheme of work')} />
        <EmptyState
          icon={<BookMarked size={22} />}
          title={t('Your subjects have not been set yet')}
          description={t('The office says which subjects and year groups you take. Once they have, your scheme of work appears here.')}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title={t('Scheme of work')} />

      {/* ------------------------------------------------- subject and group */}
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <Field label={t('Subject')}>
          <Select
            value={subject?.id ?? ''}
            onChange={(e) => switchTo(e.target.value, group?.level ?? '')}
          >
            {mySubjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </Select>
        </Field>
        <Field label={t('Year group')}>
          <Select
            value={group?.level ?? ''}
            onChange={(e) => switchTo(subject?.id ?? '', e.target.value)}
          >
            {myLevels.map((l) => (
              <option key={l.level} value={l.level}>{l.level}</option>
            ))}
          </Select>
        </Field>
      </div>

      {(loading && !data) || settling ? (
        <Loading label={t('Opening the scheme')} variant="table" />
      ) : (
        <form onSubmit={save} className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-bold text-primary">
                  {subject?.name} · {group?.level}
                </h2>
                <p className="mt-0.5 text-[13px] text-secondary">
                  {currentTerm.name}, {currentTerm.sessionName} · {onBreak ? 'mid-term break' : `week ${thisWeek} of ${weeks}`}
                </p>
              </div>
              <Badge tone={filled ? 'good' : 'neutral'}>
                {filled} {t('topic')}{filled === 1 ? '' : 's'}
              </Badge>
            </div>

            <HintFooter>
              {t('One topic per line. Two weeks usually covers more than one. Leave a block empty if nothing is taught in it — a mid-term break, or exams.')}
            </HintFooter>
          </Card>

          {/* --------------------------------------------------- the blocks */}
          <div className="grid gap-3 lg:grid-cols-2">
            {rows.map((block) => {
              const { fromWeek, toWeek } = block;
              const after = fromWeek > weeks;
              const current = !onBreak && thisWeek >= fromWeek && thisWeek <= toWeek;

              return (
                <Card
                  key={block.block}
                  className={cn(
                    'p-4',
                    current && 'border-brand-700/40 dark:border-brand-500/35',
                  )}
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-[13.5px] font-bold text-primary">
                      <CalendarRange size={15} className="text-muted" aria-hidden />
                      {(fromWeek === toWeek ? `Week ${fromWeek}` : `Weeks ${fromWeek}–${toWeek}`) + (after ? ', after this term' : '')}
                    </h3>
                    {/*
                      Where the term actually is. A teacher opening this in week
                      nine wants to know which row they are on without counting
                      down from the top.
                    */}
                    {current && <Badge tone="good">{t('This week')}</Badge>}
                  </div>

                  <Textarea
                    value={block.topics.join('\n')}
                    onChange={(e) => edit(block.block, e.target.value)}
                    rows={3}
                    maxLength={400}
                    placeholder={
                      block.block === 1
                        ? 'Photosynthesis\nParts of a leaf'
                        : 'One topic per line'
                    }
                  />
                </Card>
              );
            })}
          </div>

          {error && <Alert tone="critical" title={t('Not saved')}>{error}</Alert>}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={busy} icon={<Save size={16} />} size="lg">
              {t('Save the scheme')}
            </Button>
            {fresh && (
              <span className="flex items-center gap-1.5 text-[13px] text-muted">
                <Check size={14} aria-hidden /> {t('Saved before')}
              </span>
            )}
          </div>

          {filled >= 4 && (
            <p className="inline-flex items-center gap-1.5 text-[13px] text-muted">
              <Sparkles size={14} aria-hidden />
              {t('Lesson notes can now pick a topic from this by week.')}
            </p>
          )}
        </form>
      )}
    </>
  );
}
