/**
 * /exam/:schoolId — where a pupil sits a CBT paper.
 *
 * Public, and it has to be: pupils have no accounts. What makes it safe is the
 * server, not this page — see `api/exam.ts`. This page's job is to make a
 * forty-minute paper on a shared lab computer survive the things that
 * actually happen: the connection dropping, the tab being closed, the clock on
 * the computer being wrong, a child pressing Back.
 *
 *   · Answers save as the pupil goes — a second or two after each change, and
 *     immediately on moving to another question. Anything not yet confirmed by
 *     the server is also kept in this browser, and sent the moment the line
 *     comes back or the page is reopened.
 *   · The timer runs on the SERVER'S clock. Lab computers are routinely hours
 *     out; the offset is measured on every reply.
 *   · When time runs out the page submits by itself. If it cannot reach the
 *     server, what was already saved stands and the server closes the attempt
 *     at the deadline.
 *
 * One question at a time, with a numbered strip to jump about — which is how
 * WAEC and JAMB CBT centres present a paper, so it is the shape pupils will
 * meet again.
 */

import { useT } from '@/lib/i18n';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Clock, CloudOff, Cloud, LogIn, Send } from 'lucide-react';
import { Alert, Button, Card, Field, Input, Modal, Spinner, Textarea } from '@/components/ui';
import { ExamError, examApi, type ExamResult, type ExamView, type PupilQuestion } from '@/lib/examClient';
import { cn } from '@/lib/cn';
import { applyAccent, cleanChoice } from '@/lib/accent';
import { useBootDone } from '@/lib/boot';

type Answer = number | string;
type Pending = Record<string, Answer | null>;
type SaveState = 'idle' | 'saving' | 'saved' | 'offline';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const tokenKey = (school: string) => `cbt.token.${school}`;
const pendingKey = (attemptId: string) => `cbt.pending.${attemptId}`;

/* Storage can be switched off (kiosk profiles, private windows); every touch is guarded. */
const store = {
  get(area: 'session' | 'local', key: string): string | null {
    try {
      return (area === 'session' ? sessionStorage : localStorage).getItem(key);
    } catch {
      return null;
    }
  },
  set(area: 'session' | 'local', key: string, value: string | null) {
    try {
      const s = area === 'session' ? sessionStorage : localStorage;
      if (value === null) s.removeItem(key);
      else s.setItem(key, value);
    } catch {
      /* nothing to do — the server copy is the real one */
    }
  },
};

function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function isAnswered(value: Answer | undefined): boolean {
  if (value === undefined) return false;
  return typeof value === 'number' || value.trim() !== '';
}

export default function ExamPage() {
  const t = useT();
  useBootDone();
  const { schoolId = '' } = useParams();

  const [phase, setPhase] = useState<'boot' | 'signin' | 'exam' | 'done' | 'moved'>('boot');
  const [school, setSchool] = useState<{ name: string; logoURL: string } | null>(null);
  const [schoolError, setSchoolError] = useState<string | null>(null);
  const [exam, setExam] = useState<ExamView | null>(null);
  const [result, setResult] = useState<ExamResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /* --------------------------------------------------------- the school */

  useEffect(() => {
    document.title = 'Exam · GetSchool';
    let live = true;
    examApi
      .school(schoolId)
      .then((face) => {
        if (!live) return;
        setSchool({ name: face.name, logoURL: face.logoURL });
        // The exam room in the school's colour. `accent.ts` keeps it readable.
        applyAccent(cleanChoice(face.interfaceColour));
      })
      .catch((error: unknown) => {
        if (!live) return;
        // Offline at boot is not "no school"; the sign-in form still works when the line returns.
        if (error instanceof ExamError && !error.retryable) setSchoolError(error.message);
      });
    return () => {
      live = false;
      applyAccent(null);
    };
  }, [schoolId]);

  /* ------------------------------------------- pick up where we left off */

  const enter = useCallback((view: ExamView) => {
    store.set('session', tokenKey(schoolId), view.token);
    setExam(view);
    setSchool((s) => s ?? { name: view.school.name, logoURL: view.school.logoURL });
    if (view.finished) {
      setResult(view.result ?? null);
      setPhase('done');
    } else {
      setPhase('exam');
    }
  }, [schoolId]);

  useEffect(() => {
    const token = store.get('session', tokenKey(schoolId));
    if (!token) {
      setPhase('signin');
      return;
    }
    let live = true;
    const attempt = (tries: number) => {
      examApi
        .resume(token)
        .then((view) => live && enter(view))
        .catch((error: unknown) => {
          if (!live) return;
          if (error instanceof ExamError && error.retryable && tries < 5) {
            setNotice('Reconnecting to the school’s server…');
            window.setTimeout(() => attempt(tries + 1), 3000);
            return;
          }
          store.set('session', tokenKey(schoolId), null);
          if (error instanceof ExamError && error.code === 'moved') {
            setPhase('moved');
            return;
          }
          setNotice(error instanceof Error ? error.message : null);
          setPhase('signin');
        });
    };
    attempt(0);
    return () => {
      live = false;
    };
  }, [schoolId, enter]);

  const signOut = () => {
    store.set('session', tokenKey(schoolId), null);
    setExam(null);
    setResult(null);
    setNotice(null);
    setPhase('signin');
  };

  return (
    <div className="min-h-screen surface-sunken text-primary">
      <header className="border-b border-hairline surface-card">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          {school?.logoURL ? (
            <img src={school.logoURL} alt="" className="h-9 w-9 rounded-lg object-contain" />
          ) : (
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-900 text-sm font-bold text-white">
              {(school?.name ?? 'S').slice(0, 1)}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold leading-tight">{school?.name || 'School exam'}</p>
            <p className="text-[12px] text-muted">{t('Computer-based test')}</p>
          </div>
        </div>
      </header>

      {phase === 'boot' && (
        <div className="flex items-center justify-center gap-2 py-24 text-muted">
          <Spinner /> {notice ?? 'Opening the exam room…'}
        </div>
      )}

      {phase === 'signin' && (
        <SignIn schoolId={schoolId} schoolError={schoolError} notice={notice} onEnter={enter} />
      )}

      {phase === 'exam' && exam && (
        <Paper
          key={exam.attemptId}
          exam={exam}
          onFinished={(r) => {
            setResult(r);
            setPhase('done');
          }}
          onMoved={() => {
            store.set('session', tokenKey(schoolId), null);
            setPhase('moved');
          }}
          onSignedOut={(message) => {
            store.set('session', tokenKey(schoolId), null);
            setNotice(message);
            setPhase('signin');
          }}
        />
      )}

      {phase === 'done' && exam && <Finished exam={exam} result={result} onNext={signOut} />}

      {phase === 'moved' && (
        <main className="mx-auto max-w-md px-4 py-12">
          <Card>
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 shrink-0 text-status-warning" size={22} />
              <div>
                <h1 className="text-lg font-bold">{t('This exam moved to another computer')}</h1>
                <p className="mt-2 text-sm text-secondary leading-relaxed">
                  {t('Somebody signed in with this admission number and PIN somewhere else. The answers are safe — they moved with it. If that was not you, tell the invigilator now.')}
                </p>
                <Button className="mt-5" onClick={signOut}>
                  {t('Back to sign in')}
                </Button>
              </div>
            </div>
          </Card>
        </main>
      )}
    </div>
  );
}

/* ================================================================ sign in */

function SignIn({
  schoolId,
  schoolError,
  notice,
  onEnter,
}: {
  schoolId: string;
  schoolError: string | null;
  notice: string | null;
  onEnter: (view: ExamView) => void;
}) {
  const t = useT();
  const [admissionNo, setAdmissionNo] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!admissionNo.trim()) return setError('Type your admission number.');
    if (!/^\d{4}$/.test(pin)) return setError('Your PIN is the four digits on your slip.');
    setBusy(true);
    try {
      onEnter(await examApi.signin(schoolId, admissionNo, pin));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign in. Try again.');
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <Card>
        <h1 className="text-xl font-extrabold">{t('Sign in to your exam')}</h1>
        <p className="mt-1.5 text-sm text-secondary leading-relaxed">
          {t('Use the admission number and the four-digit PIN on your slip. Your time starts as soon as you sign in.')}
        </p>

        {schoolError && (
          <Alert tone="critical" className="mt-4">
            {schoolError}
          </Alert>
        )}
        {notice && !error && (
          <Alert tone="info" className="mt-4">
            {notice}
          </Alert>
        )}
        {error && (
          <Alert tone="critical" className="mt-4">
            {error}
          </Alert>
        )}

        <form onSubmit={submit} className="mt-5 space-y-4" autoComplete="off">
          <Field label={t('Admission number')}>
            <Input
              value={admissionNo}
              onChange={(e) => setAdmissionNo(e.target.value)}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              placeholder={t('e.g. GS/2024/0142')}
              autoFocus
            />
          </Field>
          <Field label="PIN">
            <Input
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              inputMode="numeric"
              type="password"
              maxLength={4}
              placeholder="••••"
              className="tracking-[0.5em] text-lg"
            />
          </Field>
          <Button type="submit" full size="lg" loading={busy} icon={<LogIn size={18} />}>
            {t('Start exam')}
          </Button>
        </form>
      </Card>
      <p className="mt-4 text-center text-[12px] text-muted">
        {t('One computer per pupil. If your PIN will not work, put your hand up — do not keep trying.')}
      </p>
    </main>
  );
}

/* ================================================================== paper */

function Paper({
  exam,
  onFinished,
  onMoved,
  onSignedOut,
}: {
  exam: ExamView;
  onFinished: (result: ExamResult | null) => void;
  onMoved: () => void;
  onSignedOut: (message: string) => void;
}) {
  const t = useT();
  const questions = useMemo(() => exam.questions ?? [], [exam.questions]);
  const token = exam.token;

  /* Server clock. Positive when this computer is behind. */
  const offset = useRef(Date.parse(exam.serverNow) - Date.now());
  const deadline = useRef(Date.parse(exam.deadline));

  /* Answers as the screen shows them: the server's, with anything unsent laid over. */
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => {
    const merged: Record<string, Answer> = { ...(exam.answers ?? {}) };
    try {
      const stashed = JSON.parse(store.get('local', pendingKey(exam.attemptId)) ?? '{}') as Pending;
      for (const [k, v] of Object.entries(stashed)) {
        if (v === null) delete merged[k];
        else merged[k] = v;
      }
    } catch {
      /* unreadable stash — the server copy stands */
    }
    return merged;
  });

  const pending = useRef<Pending>({});
  const inflight = useRef(false);
  const again = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const finishing = useRef(false);

  const [index, setIndex] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [now, setNow] = useState(() => Date.now() + offset.current);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const persistPending = useCallback(() => {
    const keys = Object.keys(pending.current);
    store.set('local', pendingKey(exam.attemptId), keys.length ? JSON.stringify(pending.current) : null);
  }, [exam.attemptId]);

  const handleRefusal = useCallback(
    (error: unknown): boolean => {
      if (!(error instanceof ExamError)) return false;
      if (error.code === 'moved') {
        onMoved();
        return true;
      }
      if (error.code === 'signed-out' || error.code === 'closed') {
        onSignedOut(error.message);
        return true;
      }
      return false;
    },
    [onMoved, onSignedOut],
  );

  /**
   * Send whatever has changed. Never two at once: a save that arrives while
   * one is in flight sets `again`, and the loop goes round once more.
   */
  const flush = useCallback(async (): Promise<void> => {
    window.clearTimeout(timer.current);
    // Once handing in has started, `submit` carries whatever is pending; a
    // retry timer left over from a failed save must not send it a second time.
    if (finishing.current) return;
    if (inflight.current) {
      again.current = true;
      return;
    }
    const batch = { ...pending.current };
    if (!Object.keys(batch).length) return;

    inflight.current = true;
    setSaveState('saving');
    try {
      const reply = await examApi.save(token, batch);
      offset.current = Date.parse(reply.serverNow) - Date.now();
      if (reply.deadline) deadline.current = Date.parse(reply.deadline);
      // Clear only what was sent and has not changed since.
      for (const [k, v] of Object.entries(batch)) {
        if (pending.current[k] === v) delete pending.current[k];
      }
      persistPending();
      if (reply.finished) {
        finishing.current = true;
        store.set('local', pendingKey(exam.attemptId), null);
        onFinished(reply.result ?? null);
        return;
      }
      setSaveState('saved');
      setSavedAt(new Date());
      setProblem(null);
    } catch (error) {
      if (handleRefusal(error)) return;
      setSaveState('offline');
      setProblem(error instanceof Error ? error.message : null);
      // Try again shortly; nothing is lost meanwhile, it is in `pending` and in this browser.
      timer.current = window.setTimeout(() => void flush(), 5000);
    } finally {
      inflight.current = false;
      if (again.current) {
        again.current = false;
        void flush();
      }
    }
  }, [token, persistPending, exam.attemptId, onFinished, handleRefusal]);

  const schedule = useCallback(
    (delay: number) => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), delay);
    },
    [flush],
  );

  const answer = (qi: number, value: Answer | null, delay: number) => {
    setAnswers((current) => {
      const next = { ...current };
      if (value === null || value === '') delete next[qi];
      else next[qi] = value;
      return next;
    });
    pending.current[qi] = value === '' ? null : value;
    persistPending();
    schedule(delay);
  };

  /* Anything stashed from last time goes up straight away. */
  useEffect(() => {
    try {
      const stashed = JSON.parse(store.get('local', pendingKey(exam.attemptId)) ?? '{}') as Pending;
      if (Object.keys(stashed).length) {
        pending.current = { ...stashed, ...pending.current };
        void flush();
      }
    } catch {
      /* nothing to resend */
    }
    return () => window.clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* When the line comes back, send at once rather than waiting for the retry. */
  useEffect(() => {
    const online = () => void flush();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [flush]);

  /* Closing the tab with something unsent gets the browser's own warning. */
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (Object.keys(pending.current).length && !finishing.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, []);

  /* ------------------------------------------------------------ submit */

  const submit = useCallback(
    async (auto: boolean) => {
      if (finishing.current) return;
      finishing.current = true;
      setSubmitting(true);
      window.clearTimeout(timer.current);
      const batch = { ...pending.current };
      for (let tries = 0; tries < (auto ? 6 : 3); tries += 1) {
        try {
          const reply = await examApi.submit(token, batch);
          pending.current = {};
          store.set('local', pendingKey(exam.attemptId), null);
          onFinished(reply.result ?? null);
          return;
        } catch (error) {
          if (handleRefusal(error)) return;
          if (!(error instanceof ExamError) || !error.retryable) {
            setProblem(error instanceof Error ? error.message : 'Could not submit.');
            break;
          }
          await new Promise((r) => window.setTimeout(r, 2500));
        }
      }
      setSubmitting(false);
      if (auto) {
        // The server closes the attempt at the deadline whatever happens here.
        setProblem('Time is up. This computer could not reach the server to hand in, but everything already saved counts. Tell the invigilator.');
      } else {
        finishing.current = false;
        setProblem('Could not hand in — check the connection and press Submit again. Nothing has been lost.');
      }
    },
    [token, exam.attemptId, onFinished, handleRefusal],
  );

  /* -------------------------------------------------------------- clock */

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now() + offset.current), 500);
    return () => window.clearInterval(tick);
  }, []);

  const remaining = deadline.current - now;
  useEffect(() => {
    if (remaining <= 0 && !finishing.current) void submit(true);
  }, [remaining, submit]);

  /* --------------------------------------------------------- navigation */

  const go = useCallback(
    (next: number) => {
      if (next < 0 || next >= questions.length) return;
      if (Object.keys(pending.current).length) void flush();
      setIndex(next);
    },
    [questions.length, flush],
  );

  const question = questions[index];
  const answeredCount = questions.filter((q) => isAnswered(answers[q.qi])).length;
  const unanswered = questions.map((q, i) => (isAnswered(answers[q.qi]) ? null : i + 1)).filter((n): n is number => n !== null);
  const objectivesTotal = questions.filter((q) => q.kind === 'objective').length;

  /* Keys: A–D or 1–4 choose, arrows move. Not while typing a theory answer. */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      if (reviewOpen || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'ArrowRight') return go(index + 1);
      if (event.key === 'ArrowLeft') return go(index - 1);
      if (question?.kind === 'objective') {
        const key = event.key.toUpperCase();
        const at = LETTERS.indexOf(key) >= 0 ? LETTERS.indexOf(key) : /^[1-9]$/.test(key) ? Number(key) - 1 : -1;
        const option = question.options[at];
        if (option) {
          event.preventDefault();
          answer(question.qi, option.i, 900);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const low = remaining <= 5 * 60_000;
  const critical = remaining <= 60_000;

  return (
    <>
      {/* ----------------------------------------------------- status bar */}
      <div className="sticky top-0 z-20 border-b border-hairline surface-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-bold">
              {exam.sitting.subjectName} · {exam.sitting.className}
            </p>
            <p className="truncate text-[12px] text-muted">
              {exam.pupil.name} · {exam.pupil.admissionNo}
            </p>
          </div>
          <SaveBadge state={saveState} savedAt={savedAt} />
          <div
            className={cn(
              'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[15px] font-bold tabular-nums',
              critical
                ? 'bg-status-critical text-white animate-pulse'
                : low
                  ? 'bg-[#fab219]/20 text-[#8a6100] dark:text-[#fab219]'
                  : 'bg-[var(--surface-sunken)]',
            )}
            role="timer"
            aria-label={t('Time left')}
          >
            <Clock size={16} /> {clock(remaining)}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-5xl px-4 py-5">
        {problem && (
          <Alert tone={saveState === 'offline' ? 'warning' : 'critical'} className="mb-4">
            {problem}
          </Alert>
        )}

        {question && (
          <QuestionCard
            question={question}
            number={index + 1}
            total={questions.length}
            section={index < objectivesTotal ? 'A' : 'B'}
            value={answers[question.qi]}
            onChoose={(value) => answer(question.qi, value, 900)}
            onType={(value) => answer(question.qi, value, 2500)}
          />
        )}

        <div className="mt-4 flex items-center justify-between gap-3">
          <Button variant="outline" icon={<ArrowLeft size={16} />} onClick={() => go(index - 1)} disabled={index === 0}>
            {t('Previous')}
          </Button>
          {index < questions.length - 1 ? (
            <Button iconRight={<ArrowRight size={16} />} onClick={() => go(index + 1)}>
              {t('Next')}
            </Button>
          ) : (
            <Button variant="gold" icon={<Send size={16} />} onClick={() => setReviewOpen(true)}>
              {t('Review and submit')}
            </Button>
          )}
        </div>

        {/* ------------------------------------------------ number strip */}
        <Card className="mt-5" padded={false}>
          <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3">
            <p className="text-[13px] font-semibold text-secondary">
              {answeredCount} {t('of')} {questions.length} {t('answered')}
            </p>
            <Button size="sm" variant="outline" icon={<Send size={14} />} onClick={() => setReviewOpen(true)}>
              {t('Submit')}
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5 p-3">
            {questions.map((q, i) => (
              <button
                key={q.qi}
                type="button"
                onClick={() => go(i)}
                aria-label={`Question ${i + 1}${isAnswered(answers[q.qi]) ? ', answered' : ''}`}
                aria-current={i === index}
                className={cn(
                  'h-9 w-9 rounded-lg text-[13px] font-bold tabular-nums transition-colors',
                  isAnswered(answers[q.qi])
                    ? 'bg-brand-900 text-white dark:bg-brand-500 dark:text-brand-950'
                    : 'bg-[var(--surface-sunken)] text-secondary hover:bg-[var(--border-hairline)]',
                  i === index && 'ring-2 ring-gold-400 ring-offset-2 ring-offset-[var(--surface-card)]',
                  i === objectivesTotal && objectivesTotal > 0 && 'ml-3',
                )}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </Card>
      </main>

      <Modal
        open={reviewOpen}
        onClose={() => !submitting && setReviewOpen(false)}
        title={t('Hand in your paper?')}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReviewOpen(false)} disabled={submitting}>
              {t('Keep writing')}
            </Button>
            <Button variant="gold" loading={submitting} icon={<Send size={16} />} onClick={() => void submit(false)}>
              {t('Submit')}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-secondary">
          {t('You have answered')} <strong className="text-primary">{answeredCount}</strong> {t('of')} {questions.length} {t('questions. Once you submit you cannot change anything.')}
        </p>
        {unanswered.length > 0 && (
          <p className="mt-3 text-sm leading-relaxed text-secondary">
            {t('Not answered:')} {unanswered.slice(0, 30).join(', ')}
            {unanswered.length > 30 ? '…' : ''}
          </p>
        )}
      </Modal>
    </>
  );
}

function SaveBadge({ state, savedAt }: { state: SaveState; savedAt: Date | null }) {
  const t = useT();
  if (state === 'offline') {
    return (
      <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[#8a6100] dark:text-[#fab219]">
        <CloudOff size={15} /> {t('Offline — kept on this computer')}
      </span>
    );
  }
  if (state === 'saving') {
    return (
      <span className="flex items-center gap-1.5 text-[12px] font-semibold text-muted">
        <Spinner size={13} /> {t('Saving')}
      </span>
    );
  }
  if (state === 'saved' && savedAt) {
    return (
      <span className="flex items-center gap-1.5 text-[12px] font-semibold text-muted">
        <Cloud size={15} /> {t('Saved')}
      </span>
    );
  }
  return null;
}

function QuestionCard({
  question,
  number,
  total,
  section,
  value,
  onChoose,
  onType,
}: {
  question: PupilQuestion;
  number: number;
  total: number;
  section: 'A' | 'B';
  value: Answer | undefined;
  onChoose: (option: number) => void;
  onType: (text: string) => void;
}) {
  const t = useT();
  return (
    <Card>
      <p className="text-[12px] font-bold uppercase tracking-wide text-muted">
        {t('Question')} {number} {t('of')} {total} {t('· Section')} {section}
        {question.kind === 'theory' ? ` · ${question.marks} mark${question.marks === 1 ? '' : 's'}` : ''}
      </p>
      <p className="mt-3 whitespace-pre-wrap text-[17px] leading-relaxed text-primary">{question.text}</p>
      {question.imageUrl && (
        <img src={question.imageUrl} alt="" className="mt-4 max-h-80 rounded-xl border border-hairline object-contain" />
      )}

      {question.kind === 'objective' ? (
        <div className="mt-5 grid gap-2.5" role="radiogroup" aria-label={`Options for question ${number}`}>
          {question.options.map((option, at) => {
            const chosen = value === option.i;
            return (
              <button
                key={option.i}
                type="button"
                role="radio"
                aria-checked={chosen}
                onClick={() => onChoose(option.i)}
                className={cn(
                  'flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors',
                  chosen
                    ? 'border-brand-600 bg-brand-50 dark:border-brand-400 dark:bg-brand-900/40'
                    : 'border-[var(--border-hairline)] hover:bg-[var(--surface-sunken)]',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold',
                    chosen ? 'bg-brand-900 text-white dark:bg-brand-400 dark:text-brand-950' : 'bg-[var(--surface-sunken)] text-secondary',
                  )}
                >
                  {LETTERS[at]}
                </span>
                <span className="pt-0.5 text-[15px] leading-relaxed">{option.text}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mt-5">
          <Textarea
            rows={9}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => onType(e.target.value)}
            placeholder={t('Type your answer here. It saves as you go.')}
            spellCheck={false}
            maxLength={6000}
          />
          <p className="mt-1.5 text-[12px] text-muted">{t('Your teacher marks this part.')}</p>
        </div>
      )}
    </Card>
  );
}

/* ================================================================== done */

function Finished({ exam, result, onNext }: { exam: ExamView; result: ExamResult | null; onNext: () => void }) {
  const t = useT();
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <Card>
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 shrink-0 text-status-good" size={26} />
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold">{t('Your paper has been handed in')}</h1>
            <p className="mt-1 text-sm text-secondary">
              {exam.pupil.name} · {exam.sitting.subjectName}
            </p>
          </div>
        </div>

        {result?.autoSubmitted && (
          <Alert tone="info" className="mt-4">
            {t('Time ran out. Everything you had answered was saved and handed in.')}
          </Alert>
        )}

        {result && (
          <div className="mt-5 space-y-3">
            <p className="text-sm text-secondary">
              {t('You answered')} <strong className="text-primary">{result.answered}</strong> {t('of')} {result.questions} {t('questions.')}
            </p>
            {result.showScore && typeof result.score === 'number' && (
              <div className="rounded-xl surface-sunken px-4 py-3">
                <p className="text-[12px] font-bold uppercase tracking-wide text-muted">{t('Objectives')}</p>
                <p className="mt-1 text-3xl font-extrabold tabular-nums">
                  {result.score} <span className="text-lg font-bold text-muted">/ {result.objectiveMarks}</span>
                </p>
                {Boolean(result.theoryCount) && (
                  <p className="mt-1 text-[12.5px] text-muted">{t('Your teacher will mark the theory. This is not your final score.')}</p>
                )}
              </div>
            )}
          </div>
        )}

        <Button className="mt-6" full onClick={onNext}>
          {t('Done — next pupil')}
        </Button>
      </Card>
    </main>
  );
}
