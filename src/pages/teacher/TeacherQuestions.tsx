/**
 * The question bank.
 *
 * A teacher setting a test writes twenty questions from scratch on a Sunday.
 * This writes them in twenty seconds from the section, the subject and the
 * topic, and the teacher's job becomes reading them — striking the ones that
 * are wrong for their class, fixing an option, adding one of their own.
 *
 * The output is paper. Two PDFs: the question paper, and a separate marking
 * scheme with the answers on it and a watermark so nobody hands the wrong one
 * out. The test is sat on paper, marked by hand, and the marks are typed onto
 * the broadsheet — which is how Nigerian schools already work, and the app has
 * no business inserting itself into any of it.
 *
 * Nobody sits a test on a screen here and no result is stored. That is a
 * deliberate boundary: a mark that never reaches a report card is a mark not
 * worth a database. The teacher's marked script is the record.
 *
 * Filed like a lesson note — section, subject, topic — because a test on
 * adding two-digit numbers is the same test in every primary room.
 */

import { useT } from '@/lib/i18n';
import { AiThinking } from '@/components/AiThinking';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  Download,
  FileQuestion,
  ImagePlus,
  KeyRound,
  Pencil,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Modal,
  Field,
  Input,
  Textarea,
  useToast,
  WizardSheet,
  type WizardStep,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { Spinner } from '@/components/ui';
import { deleteImage, imageUrl, uploadImage } from '@/lib/cloudinary';
import { SECTION_SHORT } from '@/components/ClassPicker';
import { useAsync } from '@/hooks/useAsync';
import { qk } from '@/lib/queryCache';
import {
  decideQuestionSet,
  deleteQuestionSet,
  listQuestionSets,
  questionSetStatus,
  saveQuestionSet,
  submitQuestionSet,
  teachableSubjects,
  OFFICE_LIST_LIMIT,
  KEEP_QUESTION_SETS,
} from '@/lib/db';
import { generateQuestions, LETTERS } from '@/lib/questions';
import { useSchool } from '@/context/SchoolContext';
import { useAuth } from '@/context/AuthContext';
import { useSchoolBrand } from '@/context/BrandContext';
import { cn } from '@/lib/cn';
import type { LessonStatus, Question, QuestionSet, SchoolSection } from '@/types';

/*
 * The same four states a lesson note moves through, named the same way, because
 * a teacher should not have to learn two vocabularies for one idea.
 */
const STATUS_LABEL: Record<LessonStatus, string> = {
  draft: 'draft',
  'awaiting-approval': 'with the head',
  approved: 'approved',
  rejected: 'sent back',
};

const STATUS_TONE: Record<LessonStatus, 'neutral' | 'info' | 'good' | 'warning'> = {
  draft: 'neutral',
  'awaiting-approval': 'info',
  approved: 'good',
  rejected: 'warning',
};

function newId(): string {
  return `qs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const DURATIONS = [
  '30 minutes',
  '45 minutes',
  '1 hour',
  '1 hour 30 minutes',
  '2 hours',
  '2 hours 30 minutes',
  '3 hours',
];

/** A blank question for a teacher typing their own. */
function blankQuestion(kind: 'objective' | 'theory'): Question {
  return kind === 'objective'
    ? { kind: 'objective', text: '', options: ['', '', '', ''], answer: 0 }
    : { kind: 'theory', text: '', answer: '', marks: 5 };
}

/**
 * The first thing wrong with a paper, in plain words, or null.
 *
 * A question typed by hand can be half-finished in ways a generated one never
 * is — an empty option, no stem — and a paper with a blank option C prints
 * perfectly and confuses a whole class.
 */
function paperProblem(questions: Question[]): string | null {
  if (!questions.length) return 'There are no questions yet.';
  let obj = 0;
  let th = 0;
  for (const q of questions) {
    if (q.kind === 'objective') {
      obj += 1;
      if (!q.text.trim()) return `Objective ${obj} has no question.`;
      if (q.options.some((o) => !o.trim())) return `Objective ${obj} has an empty option. Fill in A to D.`;
    } else {
      th += 1;
      if (!q.text.trim()) return `Theory question ${th} has no question.`;
    }
  }
  return null;
}

export default function TeacherQuestions() {
  const t = useT();

  const { currentTerm, classes, subjects } = useSchool();
  const { user } = useAuth();
  /*
   * The open test is in the address, for the same reason as a lesson note: the
   * shell already draws a Back arrow in the header, and a second one on the
   * page was two arrows doing different things. See TeacherLessonNotes.tsx.
   */
  const [params, setParams] = useSearchParams();
  const openId = params.get('test');
  const [draft, setDraft] = useState<QuestionSet | null>(null);
  const [asking, setAsking] = useState(false);

  const sections = useMemo(() => {
    const running = new Set(classes.map((c) => c.section));
    if (user?.role !== 'teacher') return [...running];
    const levels = new Set(user.levels ?? []);
    const mine = classes.filter((c) => levels.has(c.level)).map((c) => c.section);
    return mine.length ? [...new Set(mine)] : [...running];
  }, [classes, user]);

  const mySubjects = useMemo(
    () => teachableSubjects(user, subjects),
    [user, subjects],
  );

  const { data, loading, reload } = useAsync(async () => {
    if (!user || !currentTerm?.id) return null;
    return listQuestionSets({
      termId: currentTerm?.id,
      ...(user.role === 'teacher' ? { teacherId: user.id } : { limit: OFFICE_LIST_LIMIT }),
    });
  },
  [user?.id, user?.role, currentTerm?.id],
  {
    cache: user
      ? qk.questionSets((currentTerm?.id ?? ''), user.role === 'teacher' ? user.id : 'all')
      : undefined,
  });

  /**
   * A few short questions, then the editor.
   *
   * No scheme of work here. The teacher names the topic, then either lets
   * GetSchool AI draft the questions and corrects them, or types their own.
   * Either way every question stays editable, and any can take a diagram.
   */
  const steps: WizardStep[] = useMemo(
    () => [
      {
        id: 'way',
        question: 'How do you want to set the questions?',
        options: [
          { value: 'ai', label: t('GetSchool AI drafts them'), hint: t('You read them, fix anything, add your own.') },
          { value: 'manual', label: t('I will type them myself'), hint: t('Each question and its options.') },
        ],
        layout: 'list',
      },
      {
        id: 'section',
        question: 'Which section?',
        help: 'One test covers every class in the section.',
        options: sections.map((sec) => ({ value: sec, label: SECTION_SHORT[sec] ?? sec })),
      },
      {
        id: 'subjectId',
        question: 'Which subject?',
        options: (answers) =>
          mySubjects
            .filter((sub) => sub.sections.includes(answers.section as SchoolSection))
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((sub) => ({ value: sub.id, label: sub.name, hint: sub.code })),
        layout: 'list',
      },
      {
        id: 'topic',
        question: 'What is the test on?',
        help: 'The topic, as it should appear on the paper.',
        kind: 'text',
        placeholder: t('Photosynthesis'),
        maxLength: 140,
      },
      {
        id: 'examTitle',
        question: 'What is the paper called?',
        help: 'Printed at the top. Leave it empty for the term name and "Test".',
        kind: 'text',
        optional: true,
        placeholder: t('First Term Examination'),
        maxLength: 80,
      },
      {
        id: 'duration',
        question: 'How long is the paper?',
        help: 'Printed as the time allowed.',
        options: DURATIONS.map((d) => ({ value: d, label: d })),
      },
      {
        id: 'objectives',
        question: 'How many objective questions?',
        help: 'Multiple choice, A to D. One mark each.',
        options: ['5', '10', '15', '20', '30', '40'].map((n) => ({ value: n, label: n })),
        when: (answers) => answers.way !== 'manual',
      },
      {
        id: 'theory',
        question: 'How many theory questions?',
        help: 'Written answers, with a marking scheme for you.',
        options: ['0', '2', '3', '5'].map((n) => ({ value: n, label: n === '0' ? 'None' : n })),
        when: (answers) => answers.way !== 'manual',
      },
    ],
    [sections, mySubjects],
  );

  const start = (answers: Record<string, string>) => {
    if (!user) return;
    setAsking(false);
    const started: QuestionSet = {
      id: newId(),
      termId: currentTerm?.id ?? '',
      termName: currentTerm?.name ?? '',
      section: answers.section as SchoolSection,
      subjectId: answers.subjectId,
      subjectName: mySubjects.find((sub) => sub.id === answers.subjectId)?.name ?? '',
      topic: (answers.topic ?? '').trim(),
      ...(answers.examTitle?.trim() ? { examTitle: answers.examTitle.trim() } : {}),
      ...(answers.duration ? { duration: answers.duration } : {}),
      // Typed by hand: one blank objective to start. AI: empty, and the
      // editor drafts them the moment it opens.
      questions: answers.way === 'manual' ? [blankQuestion('objective')] : [],
      teacherId: user.id,
      teacherName: `${user.title ?? ''} ${user.firstName} ${user.lastName}`.trim(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      wanted: {
        objectives: Number(answers.objectives ?? 10),
        theory: Number(answers.theory ?? 3),
        auto: answers.way !== 'manual',
      },
    } as QuestionSet & { wanted: { objectives: number; theory: number; auto: boolean } };

    setDraft(started);
    setParams({ test: started.id });
  };

  if (!user) return null;

  /* Saved sets come from the list; a brand new one is still only in `draft`. */
  const open = openId ? (draft?.id === openId ? draft : (data?.find((set) => set.id === openId) ?? null)) : null;

  if (openId && !open && !loading) return <Navigate to="." replace />;

  if (open) {
    return (
      <SetEditor
        key={open.id}
        set={open}
        steps={steps}
        subjects={mySubjects}
        onClose={() => {
          setDraft(null);
          setParams({});
          reload();
        }}
      />
    );
  }

  return (
    <>
      <PageHeader
        title={t('Question bank')}
        description={`Each teacher keeps their newest ${KEEP_QUESTION_SETS} tests; older ones are removed automatically (never one waiting for approval). A CBT sitting keeps its own copy, so removing a test never affects an exam. The office list shows the newest ${OFFICE_LIST_LIMIT} this term.`}
        actions={
          <Button icon={<Plus size={16} />} onClick={() => setAsking(true)}>
            {t('New test')}
          </Button>
        }
      />

      {loading ? (
        <Loading label={t('Finding your tests')} rows={3} />
      ) : !data?.length ? (
        <Card>
          <EmptyState
            icon={<FileQuestion size={22} />}
            title={t('No tests set this term')}
            description={t('Press New test to set one.')}
          />
        </Card>
      ) : (
        <div className="space-y-2.5">
          {data.map((set) => {
            const objectives = set.questions.filter((q) => q.kind === 'objective').length;
            const theory = set.questions.length - objectives;
            return (
              <button
                key={set.id}
                type="button"
                onClick={() => setParams({ test: set.id })}
                className="surface-card flex w-full min-w-0 items-start gap-3 rounded-2xl border border-hairline p-4 text-left shadow-card transition-colors hover:bg-[var(--surface-sunken)]"
              >
                <span className="mt-0.5 shrink-0 text-muted">
                  <FileQuestion size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-bold text-primary">
                    {set.topic || 'Untitled'}
                  </span>
                  {set.examTitle && (
                    <span className="block truncate text-[12px] font-semibold text-secondary">{set.examTitle}</span>
                  )}
                  <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                    {SECTION_SHORT[set.section] ?? set.section} · {set.subjectName}
                    {user.role !== 'teacher' ? ` · ${set.teacherName}` : ''}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone="neutral">
                    {objectives} + {theory}
                  </Badge>
                  {/*
                    The status, where the eye already is. A teacher scanning
                    their list needs to know which tests are still sitting with
                    the head before they plan the week.
                  */}
                  <Badge tone={STATUS_TONE[questionSetStatus(set)]} dot>
                    {t(STATUS_LABEL[questionSetStatus(set)])}
                  </Badge>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <WizardSheet
        title={t('New test')}
        open={asking}
        steps={steps}
        onClose={() => setAsking(false)}
        onDone={start}
        doneLabel="Write the questions"
      />
    </>
  );
}

/* ========================================================== the editor ==== */

function SetEditor({
  set,
  steps,
  subjects,
  onClose,
}: {
  set: QuestionSet & { wanted?: { objectives: number; theory: number; scheme?: string[]; auto?: boolean } };
  steps: WizardStep[];
  subjects: { id: string; name: string }[];
  onClose: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const { user } = useAuth();
  const school = useSchoolBrand();

  /** The office: the people who would otherwise be approving their own work. */
  const isOfficeUser = user?.role === 'admin' || user?.role === 'superadmin';

  /*
   * The answers live here so Change edits this test rather than starting a new
   * one — correcting a mistyped topic must not throw away twenty questions the
   * teacher has already gone through.
   */
  const [facts, setFacts] = useState({
    section: set.section,
    subjectId: set.subjectId,
    subjectName: set.subjectName,
    topic: set.topic,
    examTitle: set.examTitle ?? '',
    duration: set.duration ?? '',
    objectives: set.wanted?.objectives ?? 10,
    theory: set.wanted?.theory ?? 3,
  });

  /*
   * The scheme this paper spans, if it is a scheme-wide one.
   *
   * STATE, not a read of the prop. It was `set.wanted?.scheme ?? []`, which
   * had two faults: a saved paper reopened from Firestore had no `wanted` at
   * all (so a scheme paper silently became a single-topic one), and pressing
   * Change to switch back to "One topic" left this non-empty — so the header
   * said Photosynthesis while the generator was still being handed the whole
   * term and ignoring the topic entirely.
   *
   * `set.scheme` is the persisted field; `set.wanted?.scheme` is the wizard's
   * in-memory hand-off for a draft that has never been saved.
   */
  const [scheme, setScheme] = useState<string[]>(set.scheme ?? set.wanted?.scheme ?? []);

  const [questions, setQuestions] = useState<Question[]>(set.questions);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingPdf, setSavingPdf] = useState<'paper' | 'scheme' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const abort = useRef<AbortController | null>(null);

  /* ------------------------------------------------------------- approval */

  const [submitting, setSubmitting] = useState(false);
  const [deciding, setDeciding] = useState<'approved' | 'rejected' | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const status = questionSetStatus(set);

  /*
   * EVERYBODY MAY PRINT, AT ANY POINT.
   *
   * This read `role !== 'teacher' || status === 'approved'`, and it was the
   * wrong trade for the schools this is built for. A school of six hundred
   * children has one head teacher, and a rule that puts them between every
   * teacher and every class test does not produce oversight — it produces a
   * teacher who sets the test on the board instead, or photographs the screen
   * page by page, and an approvals queue nobody can keep up with.
   *
   * Approval still exists and still means something: the office sees what was
   * submitted, when, and by whom, and an approved paper is marked as such.
   * What it no longer does is stop a teacher teaching. That is the difference
   * between a record and a gate, and only one of them is worth having here.
   */

  /*
   * Save first, then submit.
   *
   * A teacher who edits a question and presses "Send for approval" expects the
   * head to receive what is on their screen. Submitting the stored version
   * instead would send up the copy from before their last edit, and nobody
   * would notice until the paper was printed.
   */
  async function submitForApproval() {
    const problem = paperProblem(questions);
    if (problem) return setError(problem);
    setSubmitting(true);
    try {
      const saved = await saveQuestionSet(build(), user);
      await submitQuestionSet(saved, user);
      toast.success(
        isOfficeUser ? 'Approved' : 'Sent for approval',
        isOfficeUser
          ? 'The paper and the marking scheme can be printed now.'
          : 'The head will see it in Approvals.',
      );
      onClose();
    } catch (error) {
      toast.error(
        t('Could not send it'),
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function decide(decision: 'approved' | 'rejected', why?: string) {
    setDeciding(decision);
    try {
      if (!user) return;
      await decideQuestionSet(set, decision, user, why);
      setRejectOpen(false);
      setRejectReason('');
      toast.success(
        decision === 'approved' ? 'Approved' : 'Sent back',
        decision === 'approved'
          ? 'The teacher can print it now.'
          : 'The teacher sees your reason.',
      );
      onClose();
    } catch (error) {
      toast.error(
        t('Could not save that'),
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setDeciding(null);
    }
  }

  const objectives = questions.filter((q) => q.kind === 'objective');
  const theory = questions.filter((q) => q.kind === 'theory');

  const build = (): QuestionSet => ({
    id: set.id,
    termId: set.termId,
    termName: set.termName,
    section: facts.section,
    subjectId: facts.subjectId,
    subjectName: facts.subjectName,
    topic: facts.topic.trim(),
    ...(scheme.length ? { scheme } : {}),
    ...(facts.examTitle.trim() ? { examTitle: facts.examTitle.trim() } : {}),
    ...(facts.duration ? { duration: facts.duration } : {}),
    questions,
    teacherId: set.teacherId,
    teacherName: set.teacherName,
    createdAt: set.createdAt,
    updatedAt: new Date().toISOString(),
  });

  const generate = async () => {
    setError(null);
    setBusy(true);
    abort.current = new AbortController();
    try {
      const fresh = await generateQuestions(
        {
          section: facts.section,
          subjectName: facts.subjectName,
          topic: facts.topic.trim(),
          objectives: facts.objectives,
          theory: facts.theory,
          ...(scheme.length ? { scheme } : {}),
        },
        { signal: abort.current.signal },
      );
      // Added, not replaced. A teacher who generated ten and wants ten more
      // should not lose the first ten to a second press.
      setQuestions((current) => [...current, ...fresh]);
      toast.success(
        `${fresh.length} questions ready`,
        scheme.length
          ? `Spread across ${scheme.length} topics. Read them through and strike anything wrong.`
          : 'Read them through and strike anything wrong.',
      );
    } catch (caught) {
      if ((caught as Error).name === 'AbortError') return;
      setError(caught instanceof Error ? caught.message : 'Could not write the questions.');
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };

  /*
   * A teacher who chose "GetSchool AI drafts them" arrives to questions being
   * written, not to an empty page and another button. Once only.
   */
  const autoRan = useRef(false);
  useEffect(() => {
    if (autoRan.current || !set.wanted?.auto || set.questions.length) return;
    autoRan.current = true;
    void generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    const problem = paperProblem(questions);
    if (problem) return setError(problem);
    setError(null);
    setSaving(true);
    try {
      await saveQuestionSet(build(), user);
      toast.success(t('Saved'));
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save it.');
    } finally {
      setSaving(false);
    }
  };

  const savePdf = async (scheme: boolean) => {
    const problem = paperProblem(questions);
    if (problem) return setError(problem);
    setSavingPdf(scheme ? 'scheme' : 'paper');
    try {
      const { saveQuestionPdf } = await import('@/lib/questionsPdf');
      const outcome = await saveQuestionPdf({ set: build(), school, scheme });
      if (outcome.status === 'saved') toast.success(scheme ? 'Marking scheme saved' : 'Question paper saved');
      else if (outcome.status === 'declined') toast.info(t('Save cancelled'));
      else toast.warning(t('Saved to your browser instead'), outcome.reason);
    } catch (caught) {
      toast.error(t('Could not build the PDF'), caught instanceof Error ? caught.message : 'Please try again.');
    } finally {
      setSavingPdf(null);
    }
  };

  const remove = async () => {
    try {
      await deleteQuestionSet(set, user);
      toast.success(t('Deleted'));
      onClose();
    } catch (caught) {
      toast.error(t('Could not delete it'), caught instanceof Error ? caught.message : 'Please try again.');
    }
  };

  const update = (index: number, next: Question) =>
    setQuestions((current) => current.map((q, i) => (i === index ? next : q)));

  const strike = (index: number) => setQuestions((current) => current.filter((_, i) => i !== index));

  /*
   * Typed by hand. An objective goes after the last objective and a theory
   * question at the end, so the two sections stay together on screen.
   */
  const addQuestion = (kind: 'objective' | 'theory') =>
    setQuestions((current) => {
      const blank = blankQuestion(kind);
      if (kind === 'theory') return [...current, blank];
      const lastObjective = current.map((q) => q.kind).lastIndexOf('objective');
      const at = lastObjective + 1;
      return [...current.slice(0, at), blank, ...current.slice(at)];
    });

  return (
    <>
      {/* No Back button: the shell's header arrow closes it. */}
      {/* The header card — what this test is, and one button to change it. */}
      <Card className="mb-4">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[10.5px] font-bold uppercase tracking-[0.13em] text-brand-700 dark:text-brand-400">
              {facts.subjectName} · {SECTION_SHORT[facts.section] ?? facts.section} · {set.termName}
            </p>
            <h1 className="mt-1 break-words text-[19px] font-bold leading-snug text-primary">
              {facts.topic}
            </h1>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {facts.examTitle.trim() || `${set.termName} Test`}
              {facts.duration ? ` · ${facts.duration}` : ' · no time set'}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            icon={<Pencil size={14} />}
            onClick={() => setChanging(true)}
          >
            {t('Change')}
          </Button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-hairline pt-3">
          <Button
            icon={<Sparkles size={16} />}
            loading={busy}
            disabled={!facts.topic.trim() || !facts.subjectName}
            onClick={() => void generate()}
          >
            {questions.length ? 'Write more with AI' : 'Write them with AI'}
          </Button>
          <Button variant="outline" icon={<Plus size={16} />} onClick={() => addQuestion('objective')}>
            {t('Add objective')}
          </Button>
          <Button variant="outline" icon={<Plus size={16} />} onClick={() => addQuestion('theory')}>
            {t('Add theory')}
          </Button>
          {busy && (
            <Button variant="ghost" icon={<X size={16} />} onClick={() => abort.current?.abort()}>
              {t('Stop')}
            </Button>
          )}
        </div>
      </Card>

      {busy && (
        <AiThinking
          className="mb-4"
          label={t('GetSchool AI is writing your questions')}
          hint={`${facts.objectives} objectives and ${facts.theory} theory questions take about twenty seconds.`}
        />
      )}

      {error && (
        <Alert tone="critical" className="mb-4">
          {error}
        </Alert>
      )}

      {/* ------------------------------------------------------ the questions */}

      {questions.length === 0 && busy ? null : questions.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileQuestion size={22} />}
            title={t('No questions yet')}
            description={t('Write them with AI, or add your own.')}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {objectives.length > 0 && (
            <section>
              <h2 className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
                {t('Section A: objectives (')}{objectives.length})
              </h2>
              <div className="space-y-2.5">
                {questions.map((question, index) =>
                  question.kind === 'objective' ? (
                    <ObjectiveCard
                      key={index}
                      question={question}
                      number={questions.slice(0, index).filter((q) => q.kind === 'objective').length + 1}
                      onChange={(next) => update(index, next)}
                      onStrike={() => strike(index)}
                    />
                  ) : null,
                )}
              </div>
            </section>
          )}

          {theory.length > 0 && (
            <section>
              <h2 className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
                {t('Section B: theory (')}{theory.reduce((sum, q) => sum + (q.kind === 'theory' ? q.marks : 0), 0)}{' '}
                marks)
              </h2>
              <div className="space-y-2.5">
                {questions.map((question, index) =>
                  question.kind === 'theory' ? (
                    <TheoryCard
                      key={index}
                      question={question}
                      number={questions.slice(0, index).filter((q) => q.kind === 'theory').length + 1}
                      onChange={(next) => update(index, next)}
                      onStrike={() => strike(index)}
                    />
                  ) : null,
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {/* --------------------------------------------------------- the actions */}

      {/*
        A disabled button with no explanation reads as a broken button. Say
        which state the test is in and what will change it.
      */}
      {user?.role === 'teacher' && status === 'rejected' && questions.length > 0 && (
        /*
         * Only the one state worth interrupting for.
         *
         * There used to be a notice here for every unapproved test, because
         * printing was blocked and a disabled button with no explanation reads
         * as a broken button. Printing is no longer blocked, so a notice
         * saying "waiting for the head" would be telling a teacher about a
         * queue that is not holding anything of theirs up.
         *
         * A test the head has SENT BACK is different: the body is their own
         * words about this paper, which is the one sentence the teacher needs.
         */
        <Alert tone="warning" defaultOpen className="mt-5" title={t('Sent back to you')}>
          {set.rejectionReason || 'Make the changes asked for, then send it again.'}
        </Alert>
      )}

      <div className="mt-5 flex flex-wrap gap-2 pb-safe-4">
        <Button icon={<Save size={16} />} loading={saving} onClick={() => void save()}>
          {t('Save')}
        </Button>
        {/*
          NEITHER PDF WAITS FOR ANYBODY.
          
          Both of these were disabled until the head approved. The reasoning
          was that an export before approval makes approval decorative — which
          is true, and still the wrong call: the alternative a blocked teacher
          actually reaches for is not patience, it is the blackboard.
          
          The marking scheme is open for the same reason. It is the same paper
          with the answers attached, and the teacher who wrote the answers is
          the one downloading it.
        */}
        <Button
          variant="outline"
          icon={<Download size={16} />}
          loading={savingPdf === 'paper'}
          disabled={!questions.length}
          onClick={() => void savePdf(false)}
        >
          {t('Question paper PDF')}
        </Button>
        <Button
          variant="outline"
          icon={<KeyRound size={16} />}
          loading={savingPdf === 'scheme'}
          disabled={!questions.length}
          onClick={() => void savePdf(true)}
        >
          {t('Marking scheme PDF')}
        </Button>

        {/*
          Submit sits beside Save rather than replacing it, because saving and
          submitting are different decisions — a teacher part-way through a
          paper saves a dozen times and submits once.

          Hidden once the set is with the head or approved: a button that would
          be refused by the security rules is a button that should not be drawn.
        */}
        {/*
          A teacher sends it up; the office approves it where it stands.

          Both are the same call. `submitQuestionSet` approves in the same
          write when the person making it is the office (see `db.ts`), so a
          head teacher who wrote the test themselves does not have to send it
          to a queue that only they can clear — the stamp still records who
          approved it and when.
        */}
        {['draft', 'rejected'].includes(status) &&
          (user?.role === 'teacher' || isOfficeUser) && (
            <Button
              variant="outline"
              icon={isOfficeUser ? <Check size={16} /> : <Send size={16} />}
              loading={submitting}
              disabled={!questions.length}
              onClick={() => void submitForApproval()}
            >
              {isOfficeUser
                ? 'Approve this test'
                : status === 'rejected'
                  ? 'Send again'
                  : 'Send for approval'}
            </Button>
          )}

        {user && user.role !== 'teacher' && status === 'awaiting-approval' && (
          <>
            <Button
              variant="outline"
              icon={<Check size={16} />}
              loading={deciding === 'approved'}
              onClick={() => void decide('approved')}
            >
              {t('Approve')}
            </Button>
            <Button
              variant="ghost"
              icon={<Undo2 size={16} />}
              loading={deciding === 'rejected'}
              onClick={() => setRejectOpen(true)}
            >
              {t('Send back')}
            </Button>
          </>
        )}

        <Button
          variant="ghost"
          className="ml-auto text-[#b3261e]"
          icon={<Trash2 size={16} />}
          onClick={() => setDeleteOpen(true)}
        >
          {t('Delete')}
        </Button>
      </div>

      <WizardSheet
        title={t('Change this test')}
        open={changing}
        steps={steps}
        initial={{
          way: 'ai',
          objectives: String(facts.objectives),
          theory: String(facts.theory),
          section: facts.section,
          subjectId: facts.subjectId,
          topic: facts.topic,
          examTitle: facts.examTitle,
          ...(facts.duration ? { duration: facts.duration } : {}),
        }}
        onClose={() => setChanging(false)}
        onDone={(answers) => {
          setChanging(false);
          // A paper set from an old scheme-of-work flow becomes a plain one.
          setScheme([]);
          setFacts({
            section: answers.section as SchoolSection,
            subjectId: answers.subjectId,
            subjectName: subjects.find((sub) => sub.id === answers.subjectId)?.name ?? facts.subjectName,
            topic: (answers.topic ?? '').trim(),
            examTitle: (answers.examTitle ?? '').trim(),
            duration: answers.duration ?? '',
            objectives: Number(answers.objectives ?? facts.objectives),
            theory: Number(answers.theory ?? facts.theory),
          });
          toast.success(t('Updated'));
        }}
        doneLabel="Apply"
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={remove}
        title={t('Delete this test?')}
        message="The questions cannot be brought back. Any PDF you have already saved is unaffected."
        confirmLabel={t('Delete')}
        tone="danger"
      />

      {/*
        Sending a test back needs a reason, and the Send back button stays
        disabled until there is one. A teacher who gets a paper returned with no
        explanation resubmits it unchanged, and the whole point of the step is
        lost. `decideQuestionSet` enforces the same rule server-side, so this is
        the courtesy and that is the guarantee.
      */}
      <Modal
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title={t('Send this test back')}
        description={set.topic}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setRejectOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button
              loading={deciding === 'rejected'}
              disabled={!rejectReason.trim()}
              onClick={() => void decide('rejected', rejectReason)}
            >
              {t('Send back')}
            </Button>
          </div>
        }
      >
        <Field label={t('What needs changing?')} required>
          <Textarea
            rows={4}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder={t('Question 4 has two correct options. The theory section needs one more question.')}
            autoFocus
          />
        </Field>
      </Modal>
    </>
  );
}

/* ---------------------------------------------------------------- cards --- */

function ObjectiveCard({
  question,
  number,
  onChange,
  onStrike,
}: {
  question: Extract<Question, { kind: 'objective' }>;
  number: number;
  onChange: (next: Question) => void;
  onStrike: () => void;
}) {
  const t = useT();
  return (
    <Card>
      <div className="flex min-w-0 items-start gap-2">
        <span className="mt-2 shrink-0 text-[13px] font-bold text-muted">{number}.</span>
        <Textarea
          value={question.text}
          onChange={(e) => onChange({ ...question, text: e.target.value })}
          rows={2}
          className="min-w-0 flex-1"
          aria-label={`Question ${number}`}
        />
        <DiagramButton
          hasImage={Boolean(question.imageUrl)}
          onUploaded={(url) => {
            void deleteImage(question.imageUrl ?? undefined);
            onChange({ ...question, imageUrl: url });
          }}
        />
        <button
          type="button"
          onClick={onStrike}
          aria-label={t('Remove this question')}
          className="tap mt-1 shrink-0 rounded-lg p-1.5 text-muted transition-colors hover:text-[#b3261e]"
        >
          <Trash2 size={15} />
        </button>
      </div>
      {question.imageUrl && (
        <DiagramThumb
          url={question.imageUrl}
          onRemove={() => {
            void deleteImage(question.imageUrl ?? undefined);
            onChange({ ...question, imageUrl: null });
          }}
        />
      )}

      {/*
        Tap the letter to set the answer. A dropdown would hide which option is
        right until it was opened, and "which one is correct" is the single
        thing a teacher is checking on this screen.
      */}
      <div className="mt-2 space-y-1.5">
        {question.options.map((option, letter) => {
          const correct = question.answer === letter;
          return (
            <div key={letter} className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onChange({ ...question, answer: letter })}
                aria-pressed={correct}
                title={correct ? 'The correct answer' : 'Mark this as correct'}
                className={cn(
                  'tap flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-[13px] font-bold transition-colors',
                  correct
                    ? 'border-[#1f7a3d] bg-[#1f7a3d] text-white'
                    : 'border-hairline text-muted hover:bg-[var(--surface-sunken)]',
                )}
              >
                {correct ? <Check size={15} /> : LETTERS[letter]}
              </button>
              <Input
                value={option}
                onChange={(e) =>
                  onChange({
                    ...question,
                    options: question.options.map((o, i) => (i === letter ? e.target.value : o)),
                  })
                }
                className="min-w-0 flex-1"
                aria-label={`Option ${LETTERS[letter]}`}
              />
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function TheoryCard({
  question,
  number,
  onChange,
  onStrike,
}: {
  question: Extract<Question, { kind: 'theory' }>;
  number: number;
  onChange: (next: Question) => void;
  onStrike: () => void;
}) {
  const t = useT();
  return (
    <Card>
      <div className="flex min-w-0 items-start gap-2">
        <span className="mt-2 shrink-0 text-[13px] font-bold text-muted">{number}.</span>
        <Textarea
          value={question.text}
          onChange={(e) => onChange({ ...question, text: e.target.value })}
          rows={2}
          className="min-w-0 flex-1"
          aria-label={`Theory question ${number}`}
        />
        <DiagramButton
          hasImage={Boolean(question.imageUrl)}
          onUploaded={(url) => {
            void deleteImage(question.imageUrl ?? undefined);
            onChange({ ...question, imageUrl: url });
          }}
        />
        <button
          type="button"
          onClick={onStrike}
          aria-label={t('Remove this question')}
          className="tap mt-1 shrink-0 rounded-lg p-1.5 text-muted transition-colors hover:text-[#b3261e]"
        >
          <Trash2 size={15} />
        </button>
      </div>
      {question.imageUrl && (
        <DiagramThumb
          url={question.imageUrl}
          onRemove={() => {
            void deleteImage(question.imageUrl ?? undefined);
            onChange({ ...question, imageUrl: null });
          }}
        />
      )}

      <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_7rem]">
        <Field label={t('What a full-mark answer contains')}>
          <Textarea
            value={question.answer}
            onChange={(e) => onChange({ ...question, answer: e.target.value })}
            rows={3}
          />
        </Field>
        <Field label={t('Marks')}>
          <Input
            type="number"
            min={1}
            max={20}
            value={question.marks}
            onChange={(e) => onChange({ ...question, marks: Number(e.target.value) || 1 })}
          />
        </Field>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------- diagrams --- */

/**
 * A small icon beside the delete button. Tapping it picks an image; nothing
 * else takes space until a diagram is actually attached.
 */
function DiagramButton({ hasImage, onUploaded }: { hasImage: boolean; onUploaded: (url: string) => void }) {
  const t = useT();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      onUploaded(await uploadImage(file, 'question'));
    } catch (error) {
      toast.error(t('Could not add the image'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        aria-label={hasImage ? 'Replace the image' : 'Add an image'}
        title={hasImage ? 'Replace the image' : 'Add an image or diagram'}
        className="tap mt-1 shrink-0 rounded-lg p-1.5 text-muted transition-colors hover:text-primary disabled:opacity-50"
      >
        {busy ? <Spinner size={15} /> : <ImagePlus size={15} />}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
    </>
  );
}

/** The attached diagram, small, with a way to take it off. */
function DiagramThumb({ url, onRemove }: { url: string; onRemove: () => void }) {
  const t = useT();
  return (
    <div className="relative mt-2 ml-6 inline-block">
      <img
        src={imageUrl(url, { width: 200 })}
        alt={t('Diagram for this question')}
        className="max-h-28 rounded-lg border border-hairline bg-white object-contain"
        loading="lazy"
      />
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('Remove the image')}
        title={t('Remove the image')}
        className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-hairline bg-[var(--surface-card)] text-muted shadow-card hover:text-[#b3261e]"
      >
        <X size={13} />
      </button>
    </div>
  );
}
