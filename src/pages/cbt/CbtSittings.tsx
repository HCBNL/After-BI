/**
 * CBT sittings for a term.
 *
 * The office opens them here; a teacher sees the ones for classes and
 * subjects they take, to print the score sheet and mark theory. One screen for
 * both, because it is one list — what differs is the button at the top.
 *
 * A sitting can only be opened from an APPROVED question set. That is checked
 * again on the server side of the write (`openSitting` reads the set fresh),
 * so the list below offering only approved sets is a convenience, not the gate.
 */

import { useT } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, MonitorCheck, Plus } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Modal, SegmentedControl, Select, Switch, useToast } from '@/components/ui';
import { ClassPicker, type ClassFilter } from '@/components/ClassPicker';
import { Loading } from '@/components/brand/Loader';
import { TermPicker } from '@/components/TermPicker';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import { listCurrentSittings, listQuestionSets, listSittings, openSitting } from '@/lib/db';
import { PHASE_LABEL, PHASE_TONE, sittingPhase, toLocalInput } from '@/lib/cbt';
import { sittingWindow } from '@/lib/cbtPdf';
import { classLabel } from '@/lib/classLabel';
import type { ExamSitting, QuestionSet } from '@/types';

export default function CbtSittings() {
  const t = useT();
  const { user } = useAuth();
  const { currentTerm, terms, classes, classById } = useSchool();
  const isOffice = user?.role === 'admin' || user?.role === 'superadmin';

  const [termId, setTermId] = useState(currentTerm?.id ?? terms.at(-1)?.id ?? '');
  const [view, setView] = useState<'current' | 'class'>('current');
  const [filter, setFilter] = useState<ClassFilter>({});
  const [opening, setOpening] = useState(false);
  const classId = filter.classId ?? '';

  /*
   * NEVER THE WHOLE TERM.
   *
   * Each sitting carries its frozen paper, and a large school can run
   * thousands in a term. So the office sees what is open or coming up (small
   * at any size — a sitting drops out when it closes), or one class's term;
   * a teacher sees their own classes, one small query each.
   */
  const mine = useMemo(
    () => (isOffice ? [] : (user?.teachingClassIds ?? []).filter((id) => classById(id))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isOffice, user?.teachingClassIds?.join(','), classes],
  );
  const subjects = useMemo(() => new Set(user?.subjectIds ?? []), [user?.subjectIds]);

  const scope = isOffice ? (view === 'current' ? 'current' : `class:${classId}`) : `mine:${mine.join(',')}`;
  const { data, loading, reload } = useAsync(
    async (): Promise<ExamSitting[]> => {
      if (!termId) return [];
      if (isOffice) {
        if (view === 'current') return listCurrentSittings();
        return classId ? listSittings({ termId, classId }) : [];
      }
      const rows = (await Promise.all(mine.map((id) => listSittings({ termId, classId: id })))).flat();
      return rows.filter((s) => subjects.has(s.subjectId)).sort((a, b) => b.opensAt.localeCompare(a.opensAt));
    },
    [termId, scope],
    { key: `${termId}|${scope}`, label: t('The CBT sittings') },
  );
  const sittings = data ?? [];
  const showTerm = isOffice ? view === 'class' : true;

  return (
    <>
      <PageHeader
        title={t('CBT exams')}
        description={
          isOffice
            ? 'Open a sitting from an approved question set, print the PIN slips, and collect the score sheet afterwards.'
            : 'Sittings for your classes. Mark the theory answers and print the score sheet in broadsheet order.'
        }
        actions={
          isOffice ? (
            <Button icon={<Plus size={16} />} onClick={() => setOpening(true)} disabled={!termId}>
              {t('Open a sitting')}
            </Button>
          ) : undefined
        }
      />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end">
        {isOffice && (
          <SegmentedControl
            value={view}
            onChange={setView}
            options={[
              { value: 'current', label: t('Open and upcoming') },
              { value: 'class', label: t('By class') },
            ]}
          />
        )}
        {showTerm && (
          <div className="w-full max-w-md">
            <TermPicker terms={terms} value={termId} onChange={setTermId} label={null} />
          </div>
        )}
        {isOffice && view === 'class' && (
          <ClassPicker classes={classes} value={filter} onChange={setFilter} label={null} className="w-full max-w-xs" />
        )}
      </div>

      {isOffice && view === 'class' && !classId ? (
        <Card>
          <EmptyState icon={<MonitorCheck size={22} />} title={t('Choose a class')} description={t('Every CBT sitting that class has had this term.')} />
        </Card>
      ) : loading && !data ? (
        <Loading label={t('Fetching sittings')} />
      ) : sittings.length === 0 ? (
        <Card>
          <EmptyState
            icon={<MonitorCheck size={22} />}
            title={isOffice && view === 'current' ? 'Nothing open or coming up' : 'No CBT sittings here this term'}
            description={
              isOffice
                ? 'Open one from an approved question set. Every pupil in the class gets a PIN to sign in with. Past sittings are under By class.'
                : 'When the office opens a CBT sitting for a class and subject you take, it appears here.'
            }
          />
        </Card>
      ) : (
        <ul className="space-y-2">
          {sittings.map((s) => (
            <SittingRow key={s.id} sitting={s} className={classLabel(classById(s.classId)) || s.className} />
          ))}
        </ul>
      )}

      {isOffice && opening && user && (
        <OpenSitting
          termId={termId}
          onClose={() => setOpening(false)}
          onOpened={() => {
            setOpening(false);
            reload();
          }}
        />
      )}
    </>
  );
}

function SittingRow({ sitting, className }: { sitting: ExamSitting; className: string }) {
  const t = useT();
  const phase = sittingPhase(sitting);
  return (
    <li>
      <Link to={sitting.id} className="block">
        <Card className="p-0 transition-colors hover:bg-[var(--surface-sunken)]">
          <div className="flex items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="truncate text-[15px] font-bold text-primary">
                  {sitting.subjectName} · {className}
                </span>
                <Badge tone={PHASE_TONE[phase]} dot={phase === 'live'}>
                  {PHASE_LABEL[phase]}
                </Badge>
              </span>
              <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                {sittingWindow(sitting)} · {sitting.durationMinutes} {t('min ·')} {sitting.objectiveCount} {t('objective')}
                {sitting.theoryCount ? ` + ${sitting.theoryCount} theory` : ''}
                {sitting.topic ? ` · ${sitting.topic}` : ''}
              </span>
              {sitting.summary && (
                <span className="mt-0.5 block text-[12.5px] text-muted">
                  {sitting.summary.sat} {t('of')} {sitting.summary.roll} {t('sat · average')} {sitting.summary.average ?? '—'} / {sitting.summary.outOf}
                </span>
              )}
            </div>
            <ChevronRight size={18} className="shrink-0 text-muted" />
          </div>
        </Card>
      </Link>
    </li>
  );
}

/* ------------------------------------------------------------ opening one */

function nextHour(): Date {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  return d;
}

function OpenSitting({ termId, onClose, onOpened }: { termId: string; onClose: () => void; onOpened: () => void }) {
  const t = useT();
  const { user } = useAuth();
  const { classes } = useSchool();
  const toast = useToast();

  const [classId, setClassId] = useState('');
  const [setId, setSetId] = useState('');
  const cls = classes.find((c) => c.id === classId);

  /*
   * Class first, then only the approved sets for that class's section —
   * one small query, rather than every set the school wrote this term.
   */
  const { data: sets, loading } = useAsync(
    async () => (cls ? listQuestionSets({ termId, section: cls.section, status: 'approved' }) : null),
    [termId, cls?.section],
    { key: `${termId}|${cls?.section ?? ''}`, label: t('Approved question sets') },
  );
  const start = nextHour();
  const [opensAt, setOpensAt] = useState(toLocalInput(start));
  const [closesAt, setClosesAt] = useState(toLocalInput(new Date(start.getTime() + 2 * 3_600_000)));
  const [minutes, setMinutes] = useState('40');
  const [shuffle, setShuffle] = useState(true);
  const [showScore, setShowScore] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set: QuestionSet | undefined = sets?.find((s) => s.id === setId);
  const ordered = useMemo(() => [...classes].sort((a, b) => a.levelOrder - b.levelOrder), [classes]);

  useEffect(() => {
    if (setId && !sets?.some((s) => s.id === setId)) setSetId('');
  }, [sets, setId]);

  const submit = async () => {
    if (!user || !set) return;
    setError(null);
    setBusy(true);
    try {
      const sitting = await openSitting(
        {
          questionSetId: set.id,
          classId,
          termId,
          opensAt: new Date(opensAt).toISOString(),
          closesAt: new Date(closesAt).toISOString(),
          durationMinutes: Number(minutes),
          shuffle,
          showScore,
        },
        user,
      );
      toast.success(t('Sitting opened'), `${sitting.roll} PINs issued. Print the slips from the sitting.`);
      onOpened();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the sitting.');
    } finally {
      setBusy(false);
    }
  };

  const count = (s: QuestionSet, kind: 'objective' | 'theory') => s.questions.filter((q) => q.kind === kind).length;

  return (
    <Modal
      open
      onClose={onClose}
      title={t('Open a CBT sitting')}
      description={t('Pupils sign in at the exam address with their admission number and a PIN issued now.')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t('Cancel')}
          </Button>
          <Button onClick={() => void submit()} loading={busy} disabled={!set || !classId}>
            {t('Open sitting')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
          {error && <Alert tone="critical">{error}</Alert>}
          <Field label={t('Class')}>
            <Select value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">{t('Choose a class…')}</option>
              {ordered.map((c) => (
                <option key={c.id} value={c.id}>
                  {classLabel(c)}
                </option>
              ))}
            </Select>
          </Field>

          <Field label={t('Question set')} hint={cls ? `Approved ${cls.section} sets` : 'Approved only'}>
            {!cls ? (
              <Select disabled value="">
                <option value="">{t('Choose the class first')}</option>
              </Select>
            ) : loading && !sets ? (
              <Loading label={t('Fetching approved sets')} compact />
            ) : !sets?.length ? (
              <p className="rounded-xl border border-dashed border-[var(--border-strong)] px-3 py-3 text-[13px] text-muted">
                {t('No approved')} {cls.section} {t('test this term. A test has to be approved before a class can sit it on screen —')}{' '}
                <Link to="/portal/admin/approvals" className="font-semibold text-brand-700 hover:underline dark:text-brand-400">
                  go to approvals
                </Link>
                .
              </p>
            ) : (
              <Select value={setId} onChange={(e) => setSetId(e.target.value)}>
                <option value="">{t('Choose a set…')}</option>
                {sets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.subjectName} · {s.topic || 'Untitled'} ({count(s, 'objective')} {t('obj')}
                    {count(s, 'theory') ? ` + ${count(s, 'theory')} theory` : ''})
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Opens')}>
              <Input type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} />
            </Field>
            <Field label={t('Closes')}>
              <Input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
            </Field>
          </div>

          <Field label={t('Minutes each pupil gets')} hint={t('From their own sign-in, never past the close')}>
            <Input type="number" min={5} max={300} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </Field>

          <div className="space-y-3 rounded-xl border border-hairline p-3.5">
            <Switch
              checked={shuffle}
              onChange={setShuffle}
              label={t('Shuffle for each pupil')}
              description={t('Questions and options in a different order on each screen, so neighbours cannot copy.')}
            />
            <Switch
              checked={showScore}
              onChange={setShowScore}
              label={t('Show the objective score on submit')}
              description={t('The pupil sees how many objectives they got right. Theory is still marked by the teacher.')}
            />
          </div>
        </div>
    </Modal>
  );
}
