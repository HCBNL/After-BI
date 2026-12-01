import { useMemo, useState } from 'react';
import { useT } from '@/lib/i18n';
import { BookOpenCheck, Check, Clock, Pencil, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { imageUrl } from '@/lib/cloudinary';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  SegmentedControl,
  Textarea,
  useToast,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { LessonNoteView } from '@/components/LessonNoteView';
import { SECTION_SHORT } from '@/components/ClassPicker';
import { useAsync } from '@/hooks/useAsync';
import { qk } from '@/lib/queryCache';
import {
  clearApprovedNotes,
  decideLessonNote,
  decideQuestionSet,
  lessonNoteQueue,
  questionSetQueue,
} from '@/lib/db';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import { useSchoolBrand } from '@/context/BrandContext';
import { relativeTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { LessonNote, Question, QuestionSet } from '@/types';

/**
 * What is waiting for the office to read.
 *
 * The field report describes the failure this screen exists to prevent:
 *
 *   > If the admin forgets to approve a note in time, let there be a reminder …
 *   > This will take away the need for the teachers to go back and forth with
 *   > the admin about approving the lesson.
 *
 * So the queue is a place, not a notification — a notification is something you
 * dismiss, and a teacher whose note is stuck has no way to see that it is. Here
 * the count is visible, the oldest wait is stated in hours, and the whole list
 * is in the order it arrived.
 *
 * Sending something back **requires a reason**, enforced in `decideLessonNote`
 * rather than only in this form. A rejection with no explanation is a document
 * the teacher resubmits unchanged.
 */
export default function AdminApprovals() {
  const t = useT();
  const { user } = useAuth();
  const { currentTerm } = useSchool();
  const school = useSchoolBrand();
  const toast = useToast();

  const [kind, setKind] = useState<'all' | 'note' | 'test'>('all');
  const [readingTest, setReadingTest] = useState<QuestionSet | null>(null);
  const [reading, setReading] = useState<LessonNote | null>(null);
  /*
   * Which of the two the reader is looking at. Reset every time a different
   * note is opened, because landing on the plan tab of note four because you
   * left note three there is disorienting and looks like a bug.
   */
  const [showing, setShowing] = useState<'note' | 'plan'>('note');
  const [rejecting, setRejecting] = useState<LessonNote | null>(null);
  const [rejectingTest, setRejectingTest] = useState<QuestionSet | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  /*
   * Clearing out the term's approved notes.
   *
   * An approved note has done its job — the head confirmed it is of standard,
   * the teacher printed it and taught from it. Keeping every one for ever turns
   * a drafting tool into an archive nobody asked for.
   *
   * A button rather than a scheduled job, because Firebase's free plan has no
   * scheduler and this product exists for schools on the free plan. Making it a
   * deliberate act has its own merit: notes do not vanish on a timer nobody
   * knew about.
   */
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const clearApproved = async () => {
    if (!user || !currentTerm?.id) return;
    setClearing(true);
    try {
      const removed = await clearApprovedNotes(currentTerm?.id, user);
      toast.success(
        removed ? `${removed} approved note${removed === 1 ? '' : 's'} cleared` : 'Nothing to clear',
        removed ? 'Drafts and anything still waiting were left alone.' : undefined,
      );
      reload();
    } catch (error) {
      toast.error(t('Could not clear them'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setClearing(false);
      setClearOpen(false);
    }
  };

  /*
   * Notes AND tests, in one fetch and one queue.
   *
   * A head who has to check two screens checks one of them, and the other
   * fills up. Question sets arrive here for a stronger reason than lesson
   * notes do: a note that slipped through unread wastes a period, while a
   * test that did is sat, marked, recorded, and becomes a position on a
   * report card.
   */
  const { data, loading, reload } = useAsync(
    async () => {
      if (!currentTerm?.id) return null;
      const [notes, tests] = await Promise.all([
        lessonNoteQueue(currentTerm?.id),
        questionSetQueue(currentTerm?.id),
      ]);
      return { ...notes, tests };
    },
    [currentTerm?.id],
    { cache: currentTerm?.id ? qk.approvals(currentTerm?.id) : undefined },
  );

  const tests = useMemo(
    () =>
      [...(data?.tests ?? [])].sort((a, b) =>
        (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''),
      ),
    [data],
  );

  const decideTest = async (row: QuestionSet, decision: 'approved' | 'rejected', why?: string) => {
    if (!user) return;
    setBusy(row.id);
    try {
      await decideQuestionSet(row, decision, user, why);
      toast.success(
        decision === 'approved' ? 'Approved' : 'Sent back',
        decision === 'approved'
          ? `${row.teacherName} can print it now, or you can open it as a CBT sitting.`
          : `${row.teacherName} will see your reason.`,
      );
      setReason('');
      reload();
    } catch (error) {
      toast.error(t('That did not go through'), error instanceof Error ? error.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  const waiting = useMemo(() => {
    // Oldest first: the queue is a queue, and the thing that has waited longest
    // is the thing a teacher is most likely chasing.
    //
    // No Note/Plan filter any more — a lesson note document now carries both,
    // and the head approves the pair together.
    return [...(data?.waiting ?? [])].sort((a, b) =>
      (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''),
    );
  }, [data]);

  const decide = async (row: LessonNote, decision: 'approved' | 'rejected', why?: string) => {
    if (!user) return;
    setBusy(row.id);
    try {
      await decideLessonNote(row, decision, user, why);
      toast.success(
        decision === 'approved' ? 'Approved' : 'Sent back',
        decision === 'approved'
          ? `${row.teacherName} can use it now.`
          : `${row.teacherName} will see your reason.`,
      );
      setRejecting(null);
      setReading(null);
      setRejectingTest(null);
      setReason('');
      reload();
    } catch (error) {
      toast.error(t('That did not go through'), error instanceof Error ? error.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  const oldest = data?.oldestHours ?? 0;

  return (
    <>
      <PageHeader
        title={t('Approvals')}
        actions={
          <Button
            variant="outline"
            icon={<Trash2 size={15} />}
            loading={clearing}
            onClick={() => setClearOpen(true)}
          >
            {t('Clear approved')}
          </Button>
        }
      />

      {/*
        The wait, stated plainly.
        A count alone does not create urgency; "the oldest has been waiting two
        days" does, and it is the number the teacher is feeling.
      */}
      {!loading && waiting.length > 0 && oldest >= 24 && (
        <p className="mb-4 flex items-start gap-2 rounded-xl bg-gold-100 px-3.5 py-3 text-[13px] leading-relaxed text-gold-900 dark:bg-gold-900/30 dark:text-gold-200">
          <Clock size={15} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            {t('The oldest of these has been waiting')} {Math.floor(oldest / 24)}{' '}
            {Math.floor(oldest / 24) === 1 ? 'day' : 'days'}{t('. A teacher cannot use a note until it is approved.')}
          </span>
        </p>
      )}

      <div className="mb-4">
        <SegmentedControl
          value={kind}
          onChange={(v) => setKind(v as 'all' | 'note' | 'test')}
          options={[
            { value: 'all', label: `All (${waiting.length + tests.length})` },
            { value: 'note', label: `Lesson notes (${waiting.length})` },
            { value: 'test', label: `Tests (${tests.length})` },
          ]}
        />
      </div>

      {loading ? (
        <Loading label={t('Fetching what is waiting')} rows={2} />
      ) : waiting.length === 0 && tests.length === 0 ? (
        <EmptyState
          icon={<BookOpenCheck size={22} />}
          title={t('Nothing is waiting')}
          description={t('When a teacher sends a lesson note or a test up for approval it appears here, oldest first.')}
        />
      ) : (
        <ul className="space-y-2">
          {(kind === 'test' ? [] : waiting).map((row) => (
            <li key={row.id}>
              <Card className="p-0">
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setShowing('note');
                      setReading(row);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[15px] font-bold text-primary">{row.topic}</span>
                      {row.source !== 'written' && (
                        <Badge tone="neutral">
                          {row.source === 'uploaded' ? 'Uploaded' : 'GetSchool AI drafted'}
                        </Badge>
                      )}
                    </span>
                    <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                      {SECTION_SHORT[row.section] ?? row.section} · {row.subjectName} · {row.teacherName}
                      {row.submittedAt && ` · sent ${relativeTime(row.submittedAt)}`}
                    </span>
                  </button>

                  <div className="flex shrink-0 gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<X size={14} />}
                      onClick={() => {
                        setRejecting(row);
                        setReason('');
                      }}
                      disabled={busy === row.id}
                    >
                      {t('Send back')}
                    </Button>
                    <Button
                      size="sm"
                      icon={<Check size={14} />}
                      loading={busy === row.id}
                      onClick={() => void decide(row, 'approved')}
                    >
                      {t('Approve')}
                    </Button>
                  </div>
                </div>
              </Card>
            </li>
          ))}

          {/*
            Tests, below the notes and clearly labelled as tests.
            
            One list rather than a second tab, because a head clearing the queue
            wants to clear the queue — but badged, because approving a paper the
            children will sit is a different act from approving a note, and the
            person doing it should know which one they are holding.
          */}
          {(kind === 'note' ? [] : tests).map((row) => (
            <li key={row.id}>
              <Card className="p-0">
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => setReadingTest(row)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[15px] font-bold text-primary">
                        {row.topic || 'Untitled test'}
                      </span>
                      <Badge tone="gold">{t('Test')}</Badge>
                      <Badge tone="neutral">
                        {row.questions.filter((q) => q.kind === 'objective').length} +{' '}
                        {row.questions.filter((q) => q.kind !== 'objective').length}
                      </Badge>
                    </span>
                    <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                      {SECTION_SHORT[row.section] ?? row.section} · {row.subjectName} · {row.teacherName}
                      {row.submittedAt && ` · sent ${relativeTime(row.submittedAt)}`}
                    </span>
                  </button>

                  <div className="flex shrink-0 gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<X size={14} />}
                      onClick={() => {
                        setRejectingTest(row);
                        setReason('');
                      }}
                      disabled={busy === row.id}
                    >
                      {t('Send back')}
                    </Button>
                    <Button
                      size="sm"
                      icon={<Check size={14} />}
                      loading={busy === row.id}
                      onClick={() => void decideTest(row, 'approved')}
                    >
                      {t('Approve')}
                    </Button>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {/* ------------------------------------------------- reading a test */}
      {readingTest && (
        <Modal
          open
          onClose={() => setReadingTest(null)}
          title={readingTest.topic || 'Untitled test'}
          size="lg"
          footer={
            <div className="flex w-full flex-wrap justify-end gap-2">
              <Link
                to={`/portal/admin/questions?test=${encodeURIComponent(readingTest.id)}`}
                className="tap mr-auto inline-flex items-center gap-1.5 rounded-xl px-3 text-[13.5px] font-semibold text-secondary transition-colors hover:bg-[var(--surface-sunken)] hover:text-primary"
              >
                <Pencil size={14} />
                {t('Edit it yourself')}
              </Link>
              <Button
                variant="outline"
                icon={<X size={15} />}
                onClick={() => {
                  const row = readingTest;
                  setReadingTest(null);
                  setRejectingTest(row);
                  setReason('');
                }}
              >
                {t('Send back')}
              </Button>
              <Button
                icon={<Check size={15} />}
                loading={busy === readingTest.id}
                onClick={async () => {
                  const row = readingTest;
                  await decideTest(row, 'approved');
                  setReadingTest(null);
                }}
              >
                {t('Approve')}
              </Button>
            </div>
          }
        >
          <TestPaper set={readingTest} />
        </Modal>
      )}

      {/* --------------------------------------------- sending a test back */}
      {rejectingTest && (
        <Modal
          open
          onClose={() => setRejectingTest(null)}
          title={t('Send this test back')}
          description={rejectingTest.topic}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setRejectingTest(null)}>
                {t('Cancel')}
              </Button>
              <Button
                loading={busy === rejectingTest.id}
                disabled={!reason.trim()}
                onClick={() => void decideTest(rejectingTest, 'rejected', reason)}
              >
                {t('Send back')}
              </Button>
            </div>
          }
        >
          <Field label={t('What needs changing?')} required>
            <Textarea
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('Question 4 has two correct options. The theory section needs one more question.')}
              autoFocus
            />
          </Field>
        </Modal>
      )}

      {/* ------------------------------------------------------- reading it */}
      {reading && (
        <Modal
          open
          onClose={() => setReading(null)}
          title={reading.topic}
          size="lg"
          footer={
            <div className="flex w-full flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                icon={<X size={15} />}
                onClick={() => {
                  setRejecting(reading);
                  setReason('');
                }}
              >
                {t('Send back')}
              </Button>
              <Button
                icon={<Check size={15} />}
                loading={busy === reading.id}
                onClick={() => void decide(reading, 'approved')}
              >
                {t('Approve')}
              </Button>
            </div>
          }
        >
          <p className="mb-3 text-[12.5px] text-muted">
            {SECTION_SHORT[reading.section] ?? reading.section} · {reading.subjectName} ·{' '}
            {reading.teacherName}
          </p>

          {/*
            THE TWO DOCUMENTS, FOR THE PERSON DOING THE APPROVING.

            The first thing a head teacher checks is that the note delivers the
            objectives the teacher set, and until now this dialog showed only
            the note: the plan existed on the teacher's screen and nowhere the
            office could reach it. One tap between them, in the same modal,
            without losing the Approve button.

            The pair only appears when there is a plan to show. A note filed
            before this existed has none, and an empty second tab is a control
            that punishes curiosity.
          */}
          {reading.plan?.trim() && (
            <div className="mb-4 inline-flex rounded-xl border border-hairline bg-[var(--surface-sunken)] p-1">
              {([
                ['note', 'Lesson note'],
                ['plan', 'Lesson plan'],
              ] as ['note' | 'plan', string][]).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setShowing(value)}
                  aria-pressed={showing === value}
                  className={
                    showing === value
                      ? 'tap rounded-lg bg-[var(--surface-card)] px-3.5 text-[13px] font-bold text-primary shadow-card'
                      : 'tap rounded-lg px-3.5 text-[13px] font-semibold text-secondary'
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <LessonNoteView
            header={{
              schoolName: school.name,
              section: SECTION_SHORT[reading.section] ?? reading.section,
              subjectName: reading.subjectName,
              termName: reading.termName,
              topic: reading.topic,
              subTopic: reading.subTopic,
              duration: reading.duration,
              periods: reading.periods,
              teacherName: reading.teacherName,
            }}
            kind={showing === 'plan' && reading.plan?.trim() ? 'plan' : 'note'}
            body={showing === 'plan' && reading.plan?.trim() ? reading.plan : reading.body}
          />
        </Modal>
      )}

      {/* ------------------------------------------------ sending it back */}
      {rejecting && (
        <Modal
          open
          onClose={() => setRejecting(null)}
          title={t('Send it back')}
          footer={
            <div className="flex w-full justify-end gap-2">
              <Button variant="ghost" onClick={() => setRejecting(null)}>
                {t('Cancel')}
              </Button>
              <Button
                variant="danger"
                loading={busy === rejecting.id}
                disabled={!reason.trim()}
                onClick={() => void decide(rejecting, 'rejected', reason)}
              >
                {t('Send back')}
              </Button>
            </div>
          }
        >
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            autoFocus
            placeholder={t('What needs changing?')}
            aria-label={t('Why you are sending it back')}
          />
          <p className={cn('mt-2 text-[12px]', reason.trim() ? 'text-muted' : 'text-status-critical')}>
            {reason.trim() ? `${reason.trim().length} characters` : 'A reason is required.'}
          </p>
        </Modal>
      )}
      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={clearApproved}
        loading={clearing}
        title={t('Clear this term\'s approved notes?')}
        message="Approved notes are removed for good. Drafts, and anything still waiting for you, are left exactly as they are. Teachers who still need a copy should print it first."
        confirmLabel={t('Clear them')}
        tone="danger"
      />
    </>
  );
}

/* ------------------------------------------------------------ the paper */

/**
 * A test as the approver needs to read it: every question, the options with
 * the correct one marked, the theory marking guide, and any diagram.
 */
function TestPaper({ set }: { set: QuestionSet }) {
  const t = useT();
  const objectives = set.questions.filter(
    (q): q is Extract<Question, { kind: 'objective' }> => q.kind === 'objective',
  );
  const theory = set.questions.filter((q): q is Extract<Question, { kind: 'theory' }> => q.kind === 'theory');
  const letters = ['A', 'B', 'C', 'D'];

  const diagram = (url?: string | null) =>
    url ? (
      <img
        src={imageUrl(url, { width: 420 })}
        alt=""
        className="mt-2 max-h-56 rounded-lg border border-hairline bg-white object-contain"
        loading="lazy"
      />
    ) : null;

  return (
    <div className="space-y-5">
      <p className="text-[12.5px] text-muted">
        {SECTION_SHORT[set.section] ?? set.section} · {set.subjectName} · {set.teacherName}
        <br />
        {(set.examTitle?.trim() || `${set.termName} Test`)}
        {set.duration ? ` · ${set.duration}` : ''}
      </p>

      {objectives.length > 0 && (
        <section>
          <h3 className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
            {t('Section A: objectives (')}{objectives.length})
          </h3>
          <ol className="space-y-3">
            {objectives.map((q, i) => (
              <li key={i} className="rounded-xl border border-hairline p-3">
                <p className="text-[14px] text-primary">
                  <span className="mr-1.5 font-bold text-muted">{i + 1}.</span>
                  {q.text || <em className="text-muted">{t('No question typed')}</em>}
                </p>
                {diagram(q.imageUrl)}
                <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                  {q.options.map((option, letter) => (
                    <li
                      key={letter}
                      className={cn(
                        'rounded-lg px-2.5 py-1.5 text-[13px]',
                        letter === q.answer
                          ? 'bg-[#1f7a3d]/10 font-bold text-[#1f7a3d] dark:text-[#6fcf8f]'
                          : 'text-secondary',
                      )}
                    >
                      {letters[letter]}. {option || '—'}
                      {letter === q.answer && <Check size={13} className="ml-1 inline" aria-label={t('correct')} />}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>
      )}

      {theory.length > 0 && (
        <section>
          <h3 className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
            {t('Section B: theory (')}{theory.reduce((sum, q) => sum + q.marks, 0)} marks)
          </h3>
          <ol className="space-y-3">
            {theory.map((q, i) => (
              <li key={i} className="rounded-xl border border-hairline p-3">
                <p className="text-[14px] text-primary">
                  <span className="mr-1.5 font-bold text-muted">{i + 1}.</span>
                  {q.text || <em className="text-muted">{t('No question typed')}</em>}
                  <span className="ml-1.5 text-[12px] text-muted">({q.marks} marks)</span>
                </p>
                {diagram(q.imageUrl)}
                {q.answer?.trim() && (
                  <p className="mt-2 rounded-lg bg-[var(--surface-sunken)] px-2.5 py-2 text-[12.5px] text-secondary">
                    <strong className="text-primary">{t('Marking guide:')}</strong> {q.answer}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {set.questions.length === 0 && <p className="text-[13px] text-muted">{t('This test has no questions.')}</p>}
    </div>
  );
}
