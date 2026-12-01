/**
 * GetSchool AI — Guide.
 *
 * Ask how to do anything in GetSchool and get numbered steps, each with a
 * button to the screen it happens on. The question goes with a few facts
 * about the school, so "why can't my teacher see her class?" gets an answer
 * about THIS school, not a generic one.
 *
 * Nothing here is stored: the conversation lives in the page and is gone when
 * the person leaves it.
 */

import { useT } from '@/lib/i18n';
import { AiThinking } from '@/components/AiThinking';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, ArrowRight, Lightbulb, Send, Sparkles, Trash2 } from 'lucide-react';
import { Hint } from '@/components/ui/Hint';
import { Button, Card, LinkButton, Textarea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import { getHomeSummary, teacherClasses, teacherSubjects, termPosition } from '@/lib/db';
import { askGuide, type GuideAnswer } from '@/lib/guide';

const OFFICE_SUGGESTIONS = [
  'How do I publish results?',
  'How do I set up my school from scratch?',
  'How do I add a teacher and give them a sign-in?',
  'How do I move students to the next class at the end of the session?',
  'Is anything wrong with my school setup?',
];

const TEACHER_SUGGESTIONS = [
  'How do I enter my scores?',
  'How do I set a CBT test?',
  'How do I write a lesson note?',
  'Where do I rate psychomotor skills?',
  'Why can’t I see my class?',
];

interface Turn {
  question: string;
  answer?: GuideAnswer;
  error?: string;
  /** When it was asked, so a week-old chat can be cleared. */
  at?: number;
}

/*
 * The chat is kept on this device for a week, so leaving the screen and
 * coming back does not start over. Only this browser has it; nothing is
 * stored in the school's database.
 */
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_TURNS = 40;
const storeKey = (uid: string) => `gs-guide-chat:${uid}`;

function loadTurns(uid: string | undefined): Turn[] {
  if (!uid) return [];
  try {
    const raw = localStorage.getItem(storeKey(uid));
    const rows = raw ? (JSON.parse(raw) as Turn[]) : [];
    const fresh = rows.filter((t) => t.answer && t.at && Date.now() - t.at < KEEP_MS);
    if (fresh.length !== rows.length) localStorage.setItem(storeKey(uid), JSON.stringify(fresh));
    return fresh;
  } catch {
    return [];
  }
}

function saveTurns(uid: string | undefined, turns: Turn[]) {
  if (!uid) return;
  try {
    const keep = turns.filter((t) => t.answer).slice(-MAX_TURNS);
    if (keep.length) localStorage.setItem(storeKey(uid), JSON.stringify(keep));
    else localStorage.removeItem(storeKey(uid));
  } catch {
    /* private window or full storage: the chat simply is not kept */
  }
}

/**
 * The guide itself, with no page header, so the office's GetSchool AI screen
 * can hold it as a tab beside the credits.
 */
export function GuideChat() {
  const t = useT();
  const { user } = useAuth();
  const { currentTerm, classes, subjects } = useSchool();
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>(() => loadTurns(user?.id));

  /* Load once the account is known, then keep every change. */
  const loadedFor = useRef<string | undefined>(user?.id);
  useEffect(() => {
    if (!user?.id || loadedFor.current === user.id) return;
    loadedFor.current = user.id;
    setTurns(loadTurns(user.id));
  }, [user?.id]);
  useEffect(() => {
    if (loadedFor.current === user?.id) saveTurns(user?.id, turns);
  }, [turns, user?.id]);
  useEffect(() => {
    if (turns.length) bottom.current?.scrollIntoView({ block: 'end' });
    // Only on arrival: jump to the latest answer, not on every change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  const office = user?.role === 'superadmin' || user?.role === 'admin';
  const suggestions = office ? OFFICE_SUGGESTIONS : TEACHER_SUGGESTIONS;

  /* The facts that do not need a read: already loaded by the shell. */
  const baseFacts = useMemo(() => {
    if (!user) return [];
    const lines: string[] = [];
    if (currentTerm) {
      const { week, onBreak } = termPosition(currentTerm);
      lines.push(
        `Current term: ${currentTerm.name}, ${currentTerm.sessionName}${onBreak ? ' (mid-term break)' : week ? `, week ${week}` : ''}.`,
      );
    } else {
      lines.push('There is NO current term: nothing can be entered until a session is created and started (Settings → Term).');
    }
    lines.push(`Classes set up: ${classes.length}${classes.length ? ` (${classes.map((c) => c.alias || c.level).join(', ')})` : ''}.`);
    lines.push(`Subjects set up: ${subjects.length}.`);
    if (!office) {
      const mine = teacherClasses(user, classes);
      const mySubjects = teacherSubjects(user, subjects);
      lines.push(
        mine.length
          ? `This teacher takes: ${mine.map((c) => c.alias || c.level).join(', ')}.`
          : 'This teacher has NO classes allocated yet (the office sets them on the Teachers screen).',
      );
      lines.push(
        mySubjects.length
          ? `This teacher's subjects: ${mySubjects.map((s) => s.name).join(', ')}.`
          : 'This teacher has NO subjects allocated yet.',
      );
    }
    return lines;
  }, [user, currentTerm, classes, subjects, office]);

  const gatherFacts = async (): Promise<string> => {
    const lines = [...baseFacts];
    if (user && currentTerm) {
      try {
        const summary = await getHomeSummary({ role: user.role, termId: currentTerm.id, teacherId: user.id });
        if (office) {
          lines.push(`Students on the roll: ${summary.students}. Teachers: ${summary.teachers}.`);
          lines.push(`Report cards compiled this term: ${summary.compiled}.`);
          lines.push(`Lesson notes and tests waiting for approval: ${summary.waiting}.`);
        } else {
          lines.push(`Lesson notes this teacher has this term: ${summary.notes}.`);
        }
      } catch {
        /* the answer is still useful without the counts */
      }
    }
    return lines.join('\n');
  };

  const ask = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    setQuestion('');
    setBusy(true);
    const history = turns
      .filter((t) => t.answer)
      .slice(-3)
      .map((t) => ({ q: t.question, a: `${t.answer!.title}. ${t.answer!.answer}` }));
    setTurns((all) => [...all, { question: q, at: Date.now() }]);
    window.setTimeout(() => bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 50);
    try {
      const answer = await askGuide({ question: q, facts: await gatherFacts(), history });
      setTurns((all) => all.map((t, i) => (i === all.length - 1 ? { ...t, answer } : t)));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not answer that.';
      setTurns((all) => all.map((t, i) => (i === all.length - 1 ? { ...t, error: message } : t)));
    } finally {
      setBusy(false);
      window.setTimeout(() => bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 50);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void ask(question);
  };

  return (
    <>
      {turns.length === 0 && (
        <Card className="mb-4">
          <p className="flex items-center gap-2 text-[14px] font-bold text-primary">
            <Sparkles size={16} className="text-brand-600 dark:text-brand-400" aria-hidden />
            {t('What do you need help with?')}
            <Hint label={t('About the guide')}>
              {t('Ask how to do anything in GetSchool, or what is wrong with your setup. You get step-by-step directions with a button to each screen. Each question uses one GetSchool AI credit, and the chat stays on this device for a week.')}
            </Hint>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void ask(s)}
                disabled={busy}
                className="tap rounded-full border border-hairline px-3.5 text-[13px] font-semibold text-secondary transition-colors hover:bg-[var(--surface-sunken)] hover:text-primary disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
        </Card>
      )}

      <div className="space-y-4">
        {turns.map((turn, index) => (
          <div key={index} className="space-y-2">
            <div className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-700 px-4 py-2.5 text-[14px] text-white dark:bg-brand-600">
                {turn.question}
              </p>
            </div>

            {!turn.answer && !turn.error && (
              <AiThinking label={t('GetSchool AI is thinking')} hint={t('Working out the steps for your school.')} />
            )}

            {turn.error && (
              <Card>
                <p className="text-[13.5px] text-[#b3261e]">{turn.error}</p>
              </Card>
            )}

            {turn.answer && <AnswerCard answer={turn.answer} />}
          </div>
        ))}
        <div ref={bottom} />
      </div>

      {turns.length > 0 && !busy && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => setTurns([])}
            className="tap inline-flex items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-semibold text-muted transition-colors hover:text-primary"
          >
            <Trash2 size={13} aria-hidden />
            {t('Clear chat')}
          </button>
        </div>
      )}

      <form onSubmit={submit} className="sticky bottom-0 z-10 mt-5 pb-safe-4 pt-2 surface-page">
        <Card className="p-3">
          <div className="flex items-end gap-2">
            <Textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void ask(question);
                }
              }}
              rows={2}
              maxLength={600}
              placeholder={office ? 'e.g. How do I publish JSS 1 results?' : 'e.g. How do I submit my score sheet?'}
              className="min-w-0 flex-1"
              aria-label={t('Your question')}
            />
            <Button type="submit" icon={<Send size={16} />} loading={busy} disabled={!question.trim()}>
              {t('Ask')}
            </Button>
          </div>
        </Card>
      </form>
    </>
  );
}

function AnswerCard({ answer }: { answer: GuideAnswer }) {
  const t = useT();
  return (
    <Card>
      <h2 className="text-[16px] font-bold text-primary">{answer.title}</h2>
      {answer.answer && <p className="mt-1 text-[14px] leading-relaxed text-secondary">{answer.answer}</p>}

      {answer.diagnosis && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-[#b26a00]/10 px-3 py-2.5 text-[13.5px] text-primary">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[#b26a00]" aria-hidden />
          {answer.diagnosis}
        </p>
      )}

      {answer.steps.length > 0 && (
        <ol className="mt-4 space-y-2.5">
          {answer.steps.map((step, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-700/10 text-[13px] font-bold text-brand-700 dark:text-brand-400">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-[14px] leading-relaxed text-primary">{step.text}</p>
                {step.path && (
                  <LinkButton
                    to={step.path}
                    variant="ghost"
                    size="sm"
                    iconRight={<ArrowRight size={14} />}
                    className="mt-1 -ml-2"
                  >
                    {t('Go there')}
                  </LinkButton>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      {answer.tips.length > 0 && (
        <ul className="mt-4 space-y-1.5 border-t border-hairline pt-3">
          {answer.tips.map((tip, i) => (
            <li key={i} className="flex items-start gap-2 text-[13px] text-secondary">
              <Lightbulb size={14} className="mt-0.5 shrink-0 text-gold-500" aria-hidden />
              {tip}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
