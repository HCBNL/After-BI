/**
 * Lesson notes. Questions in a sheet, work on the page.
 *
 * THE SHAPE
 *
 * Everything that is a question happens in a bottom sheet, one question at a
 * time, with an obvious way back. Everything that is work happens on the page,
 * and the page holds nothing else.
 *
 * That split is the whole design. The list screen is a list and a button. No
 * explaining card, no toggle, no panel describing what the screen is for. A
 * teacher opens this to find the note they were writing, and anything above
 * that list is something they have to scroll past to do it.
 *
 * THREE WAYS IN
 *
 * A teacher does not always start from nothing. Sometimes they have a note
 * already, copied from a textbook or handed over by a colleague, and what they
 * want is for it to be brought up to the standard the office signs. Sometimes
 * that note is on paper, in their bag. So the first question is how, not what:
 *
 *   write   the app drafts it, from a topic and a description
 *   paste   they paste a note in and it is brought up to standard
 *   photo   they photograph the pages and it types them out first
 *
 * THE PLAN AND THE NOTE
 *
 * Two documents, one generation. The office asks for both and the first thing
 * a head teacher checks is that their objectives agree, so the plan is not
 * written beside the note: it is LIFTED OUT of it, from the note's own
 * `## Objectives` section, by `objectivesOf`. That makes them identical by
 * construction rather than by luck, and it costs nothing. The one case that
 * still asks the model is a note that arrived by paste or by photograph, which
 * has no Objectives heading to lift, and there the model is told to read the
 * objectives OUT of the note rather than invent them next to it.
 *
 * THE SCHEME OF WORK IS THE BOUNDARY
 *
 * When the school has filed a scheme for the subject, it is sent with every
 * request and the server refuses to teach outside the entry that matches the
 * topic. That is not tidiness. A note that wanders past the syllabus becomes a
 * test two weeks later that asks a class about something nobody taught them,
 * and the teacher carries that. Deeper, never wider.
 *
 * THE PDF
 *
 * Back, and watermarked. It was removed on the argument that a note is
 * written, approved and kept on screen, which was right about the workflow and
 * wrong about the building: a Nigerian school keeps a lesson note file, and a
 * teacher who cannot produce one photographs the screen page by page. The
 * model is still never asked to produce a file and never sees one — laying out
 * a page is work a library does for nothing and a language model charges for.
 */

import { useT } from '@/lib/i18n';
import { AiThinking } from '@/components/AiThinking';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Camera,
  Check,
  FileDown,
  FileText,
  ListChecks,
  ImagePlus,
  Pencil,
  Plus,
  Save,
  ScanLine,
  Send,
  Sparkles,
  Trash2,
  Wand2,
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
  useToast,
  WizardSheet,
  type WizardStep,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { CreditBar } from '@/components/CreditBar';
import { SECTION_SHORT } from '@/components/ClassPicker';
import { LessonNoteView, type LessonNoteHeader } from '@/components/LessonNoteView';
import { MarkdownEditor } from '@/components/MarkdownEditor';
import { useAsync } from '@/hooks/useAsync';
import { qk } from '@/lib/queryCache';
import {
  deleteLessonNote,
  getAiUsageToday,
  listLessonNotes,
  listSchemes,
  saveLessonNote,
  schemeTopics,
  submitLessonNote,
  teachableSubjects,
  OFFICE_LIST_LIMIT,
  KEEP_LESSON_NOTES,
} from '@/lib/db';
import { draftBrief, draftLessonNote, objectivesOf, shrinkPhoto } from '@/lib/lessonNote';
import { useSchool } from '@/context/SchoolContext';
import { useAuth } from '@/context/AuthContext';
import { useSchoolBrand } from '@/context/BrandContext';
import {
  AI_LEVEL_HINT,
  AI_LEVEL_LABEL,
  AI_NOTES_PER_DAY,
  type AiLevel,
  type LessonNote,
  type LessonStatus,
  type SchoolSection,
} from '@/types';

const draftKey = (id: string) => `gs.lessonNote.${id}`;

const STATUS: Record<LessonStatus, { label: string; tone: 'neutral' | 'info' | 'good' | 'critical' }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  'awaiting-approval': { label: 'Waiting for approval', tone: 'info' },
  approved: { label: 'Approved', tone: 'good' },
  rejected: { label: 'Sent back', tone: 'critical' },
};

/** How the teacher chose to start. Shapes the workspace, nothing else. */
type Way = 'write' | 'paste' | 'photo';

function wayOf(note: LessonNote): Way {
  if (note.source === 'uploaded') return 'photo';
  if (note.source === 'written') return 'paste';
  return 'write';
}

function newId(): string {
  return `ln-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/* ====================================================== the list screen === */

/** The topic, whether it was picked from a week of the scheme or typed. */
function topicOf(answers: Record<string, string>): string {
  return ((answers.source === 'week' ? answers.week : answers.topic) ?? '').trim();
}

export default function TeacherLessonNotes() {
  const t = useT();
  const { currentTerm, classes, subjects } = useSchool();
  const { user } = useAuth();

  /*
   * The open note lives in the address, not in a state variable.
   *
   * It used to be state, which meant the workspace needed its own Back button
   * on top of the one the shell already draws in the header — two arrows, one
   * above the other, doing different things. Worse, the shell's arrow called
   * `navigate(-1)` and took the teacher off the screen entirely, losing the
   * note they were looking at.
   *
   * With the id in the query string, opening a note is a navigation. The
   * header's Back button closes it, the phone's own back gesture closes it,
   * and the note survives a page refresh. One arrow, in the place every other
   * screen puts it.
   */
  const [params, setParams] = useSearchParams();
  const openId = params.get('note');
  const [draft, setDraft] = useState<LessonNote | null>(null);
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
    const [notes, usage] = await Promise.all([
      listLessonNotes({
        termId: currentTerm?.id,
        ...(user.role === 'teacher' ? { teacherId: user.id } : { limit: OFFICE_LIST_LIMIT }),
      }),
      /*
       * The meter, and it must never be able to take the screen down.
       *
       * `aiUsage` was administrator-only in `firestore.rules`, so this one
       * read was refused for every teacher — and because it sat inside this
       * `Promise.all`, the refusal threw away the teacher's notes as well and
       * the whole screen fell into the error boundary saying "you do not have
       * access to this". The rule is fixed, but a deployment whose rules have
       * not been republished yet must still open: a missing meter is a missing
       * number, not a missing screen.
       */
      getAiUsageToday(user.id).catch(() => null),
    ]);
    return { notes, usage };
  },
  [user?.id, user?.role, currentTerm?.id],
  {
    cache: user
      ? qk.lessonNotes((currentTerm?.id ?? ''), user.role === 'teacher' ? user.id : 'all')
      : undefined,
  });

  const used = data?.usage?.calls ?? 0;

  /*
   * THE SCHEMES OF WORK, AND WHY A NOTES SCREEN LOADS THEM.
   *
   * Because a note that teaches beyond the syllabus is the one failure this
   * feature cannot survive. Two weeks after a generous note comes a test set
   * from it, asking a class about something no teacher taught, and the teacher
   * carries that. The scheme entry that matches the topic is the ceiling; the
   * entries either side of it are the walls. `api/lesson-note.ts` does the
   * constraining in `boundsFor` — all this screen has to do is send the list.
   *
   * A failure answers with an empty list rather than throwing. A scheme that
   * cannot be read means the note is written from the teacher's own objectives
   * instead, which is the older behaviour, not a screen that will not open.
   */
  const { data: schemes } = useAsync(
    async () => {
      if (!user || !currentTerm?.id) return [];
      /* Not filtered by teacher: a scheme belongs to the subject and year
       * group, not to whoever typed it. See `listSchemes` in `db.ts`. */
      return listSchemes({ termId: currentTerm?.id }).catch(() => []);
    },
    [user?.id, currentTerm?.id],
    { handleError: true },
  );

  /**
   * Every topic planned for a subject this term, in teaching order, deduped.
   *
   * A teacher who takes the same subject in two year groups has two schemes,
   * and the same topic can appear in both. Handing the model the same line
   * twice makes it look like a topic with special weight, so the duplicates go
   * before the prompt is built.
   */
  const schemeTopicsFor = useCallback(
    (subjectId?: string): string[] => {
      if (!subjectId) return [];
      const seen = new Set<string>();
      const out: string[] = [];
      for (const scheme of (schemes ?? []).filter((sc) => sc.subjectId === subjectId)) {
        for (const topic of schemeTopics(scheme)) {
          const key = topic.toLowerCase().trim();
          if (!key || seen.has(key)) continue;
          seen.add(key);
          out.push(topic.trim());
        }
      }
      return out;
    },
    [schemes],
  );

  /**
   * The scheme laid out by week for one subject (and section), so a teacher
   * picks the week and the topic written there is used — not typed again.
   */
  const weekTopicsFor = useCallback(
    (subjectId?: string, section?: string): { topic: string; weeks: string }[] => {
      if (!subjectId) return [];
      const seen = new Map<string, { topic: string; weeks: string }>();
      const rows = (schemes ?? []).filter(
        (sc) => sc.subjectId === subjectId && (!section || !sc.section || sc.section === section),
      );
      for (const scheme of rows) {
        for (const block of [...scheme.blocks].sort((a, b) => a.block - b.block)) {
          const weeks = block.fromWeek === block.toWeek ? `Week ${block.fromWeek}` : `Weeks ${block.fromWeek}–${block.toWeek}`;
          for (const raw of block.topics) {
            const topic = raw.trim();
            if (!topic) continue;
            const key = topic.toLowerCase();
            const had = seen.get(key);
            if (had) {
              if (!had.weeks.includes(scheme.level)) had.weeks = `${had.weeks}, ${scheme.level}`;
            } else seen.set(key, { topic, weeks: `${weeks} · ${scheme.level}` });
          }
        }
      }
      return [...seen.values()];
    },
    [schemes],
  );

  /* ---------------------------------------------------------- the questions */

  /**
   * Six or seven questions, one per screen.
   *
   * Ordered so each one narrows the next. The way in comes first because it
   * decides what the last question is: somebody pasting a note they already
   * have should not be asked to describe a lesson the app is not going to
   * write.
   */
  const steps: WizardStep[] = useMemo(
    () => [
      {
        id: 'way',
        question: 'How do you want to make this note?',
        options: [
          { value: 'write', label: t('Write it for me'), hint: t('Answer a few questions and it drafts the note.') },
          { value: 'paste', label: t('I already have a note'), hint: t('Paste it in and it is brought up to standard.') },
          { value: 'photo', label: t('Take a photo of my note'), hint: t('Snap the pages and it types them out.') },
        ],
        layout: 'list',
      },
      {
        id: 'section',
        question: 'Which section?',
        help: 'One note covers every class in the section.',
        options: sections.map((s) => ({ value: s, label: SECTION_SHORT[s] ?? s })),
      },
      {
        id: 'subjectId',
        question: 'Which subject?',
        // A function of the answers so far, so a subject not taught in the
        // chosen section physically cannot appear.
        options: (answers) =>
          mySubjects
            .filter((s) => s.sections.includes(answers.section as SchoolSection))
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((s) => ({ value: s.id, label: s.name, hint: s.code })),
        layout: 'list',
      },
      /*
       * When a scheme of work is saved for this subject, the topic is already
       * written there: pick the week and it is filled in.
       */
      {
        id: 'source',
        question: 'Where does the topic come from?',
        options: [
          { value: 'week', label: t('A week in my scheme of work'), hint: t('The topic is filled in for you') },
          { value: 'topic', label: t('I will type it') },
        ],
        layout: 'list',
        when: (answers) => weekTopicsFor(answers.subjectId, answers.section).length > 0,
      },
      {
        id: 'week',
        question: 'Which week?',
        help: 'The topic comes from your scheme of work.',
        options: (answers) =>
          weekTopicsFor(answers.subjectId, answers.section).map((w) => ({
            value: w.topic,
            label: w.topic,
            hint: w.weeks,
          })),
        layout: 'list',
        when: (answers) => answers.source === 'week',
      },
      {
        id: 'topic',
        question: 'What is the topic called?',
        help: 'What the lesson is about, in a few words.',
        kind: 'text',
        placeholder: t('Photosynthesis'),
        maxLength: 140,
        when: (answers) => answers.source !== 'week',
      },
      {
        id: 'level',
        question: 'How much detail?',
        help: 'You can change this later and do it again.',
        options: (['basic', 'standard', 'professional'] as AiLevel[]).map((level) => ({
          value: level,
          label: AI_LEVEL_LABEL[level],
          hint: AI_LEVEL_HINT[level],
        })),
        layout: 'list',
      },
      {
        id: 'duration',
        question: 'How long is the lesson?',
        options: ['30 minutes', '40 minutes', '45 minutes', '60 minutes', '80 minutes'].map((d) => ({
          value: d,
          label: d,
        })),
      },
      /*
       * THE LAST STEP, AND THE ONE THAT DECIDES THE NOTE.
       *
       * This is the objectives. There used to be a separate lesson plan
       * generated first, and the note was built from that — two generations
       * and two documents for one lesson, with the second one the only thing
       * the teacher wanted. The plan is this paragraph now: what the teacher
       * says they will cover is what the note is written to serve.
       *
       * `assist` is why the change works. The honest answer here, for most
       * teachers on most days, is "the topic I typed two screens ago", and an
       * empty box demanding a paragraph before anything happens is exactly
       * where the flow was being abandoned. GetSchool AI writes a first draft
       * from the topic, in the box, editable, in a couple of seconds.
       */
      {
        id: 'brief',
        question: 'What will you cover?',
        help: 'The objectives, in your own words. Let GetSchool AI start it, or skip it and the topic is enough.',
        kind: 'textarea',
        optional: true,
        when: (answers) => answers.way === 'write',
        placeholder:
          t('I want them to name the parts of a leaf and say what each one does. We start with a real leaf from the compound, then draw it on the board.'),
        maxLength: 1200,
        assist: {
          label: t('Ask GetSchool AI'),
          busyLabel: 'GetSchool AI is writing…',
          run: async (answers) => {
            const subject = mySubjects.find((sub) => sub.id === answers.subjectId);
            const topic = topicOf(answers);
            if (!topic) {
              throw new Error('Go back and choose the topic first — that is what it writes from.');
            }
            return draftBrief({
              section: answers.section,
              subjectName: subject?.name ?? '',
              topic,
              duration: answers.duration,
            });
          },
        },
      },
    ],
    [sections, mySubjects, weekTopicsFor],
  );

  const start = (answers: Record<string, string>) => {
    if (!user) return;
    const subject = mySubjects.find((s) => s.id === answers.subjectId);
    const way = (answers.way as Way) || 'write';

    const started: LessonNote = {
      id: newId(),
      termId: (currentTerm?.id ?? ''),
      termName: currentTerm?.name ?? '',
      section: answers.section as SchoolSection,
      subjectId: answers.subjectId,
      subjectName: subject?.name ?? '',
      topic: topicOf(answers),
      subTopic: '',
      duration: answers.duration || '40 minutes',
      periods: '2 periods',
      brief: answers.brief?.trim() || undefined,
      level: (answers.level as AiLevel) || 'standard',
      plan: '',
      body: '',
      status: 'draft',
      /*
       * `source` is also how `wayOf` recovers the entry method, so the two must
       * not collide — and they did. `source: 'written'` means the PASTE path:
       * the teacher's own words, awaiting improvement. Setting it here for the
       * write path too made `wayOf` read every "write it for me" note back as
       * 'paste' the moment it opened — the paste box appeared, the "Improve
       * mine" button showed, and the auto-generate on arrival bailed out
       * because it believed `way !== 'write'`. Seven questions answered, an
       * objective typed, Start pressed, and nothing was written.
       *
       *   photo  → 'uploaded'   (off a page)
       *   paste  → 'written'    (the teacher's own words, until improved)
       *   write  → 'ai-drafted' (the app is about to draft it; the audit line
       *                          in `saveLessonNote` says exactly this)
       */
      source: way === 'photo' ? 'uploaded' : way === 'paste' ? 'written' : 'ai-drafted',
      teacherId: user.id,
      teacherName: `${user.title ?? ''} ${user.firstName} ${user.lastName}`.trim(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setAsking(false);
    setDraft(started);
    setParams({ note: started.id });
  };

  const close = () => {
    setDraft(null);
    setParams({});
    reload();
  };

  if (!user) return null;

  /*
   * A note that has been saved comes from the list; one that has only just been
   * started is still in `draft`, because it does not exist in the database yet.
   */
  const open = openId ? (draft?.id === openId ? draft : (data?.notes.find((n) => n.id === openId) ?? null)) : null;

  if (openId && !open && !loading) {
    // A stale link, or a note that has since been deleted. Back to the list
    // rather than a blank screen.
    return <Navigate to="." replace />;
  }

  if (open) {
    return (
      <NoteWorkspace
        key={open.id}
        note={open}
        steps={steps}
        subjects={mySubjects}
        schemeTopicsFor={schemeTopicsFor}
        used={used}
        onClose={close}
      />
    );
  }

  return (
    <>
      <PageHeader
        title={t('Lesson notes')}
        description={`Each teacher keeps their newest ${KEEP_LESSON_NOTES} notes; older ones are removed automatically (never one waiting for approval). The office list shows the newest ${OFFICE_LIST_LIMIT} this term.`}
        actions={
          <Button icon={<Plus size={16} />} onClick={() => setAsking(true)}>
            {t('New note')}
          </Button>
        }
      />

      {loading ? (
        <Loading label={t('Finding your notes')} rows={3} />
      ) : !data?.notes.length ? (
        <Card>
          <EmptyState
            icon={<BookOpen size={22} />}
            title={t('No lesson notes yet this term')}
            description={t('Press New note to start one.')}
          />
        </Card>
      ) : (
        <div className="space-y-2.5">
          {data.notes.map((note) => {
            const status = STATUS[note.status];
            return (
              <button
                key={note.id}
                type="button"
                onClick={() => setParams({ note: note.id })}
                className="surface-card flex w-full min-w-0 items-start gap-3 rounded-2xl border border-hairline p-4 text-left shadow-card transition-colors hover:bg-[var(--surface-sunken)]"
              >
                <span className="mt-0.5 shrink-0 text-muted">
                  <FileText size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-bold text-primary">
                    {note.topic || 'Untitled'}
                  </span>
                  <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                    {SECTION_SHORT[note.section] ?? note.section} · {note.subjectName}
                    {user.role !== 'teacher' ? ` · ${note.teacherName}` : ''}
                  </span>
                </span>
                <Badge tone={status.tone} className="shrink-0">
                  {status.label}
                </Badge>
              </button>
            );
          })}
        </div>
      )}

      {/*
        The allowance, below the list rather than above it.

        It is worth knowing and it is never the reason anybody opened this
        screen. Hidden until something has been used, because a full bar on a
        fresh morning is a bar about nothing.
      */}
      {used > 0 && (
        <Card className="mt-5">
          <CreditBar
            used={used}
            total={AI_NOTES_PER_DAY}
            label={t('Drafts used today')}
            note={t('The count starts again at 1am.')}
          />
        </Card>
      )}

      <WizardSheet
        title={t('New lesson note')}
        open={asking}
        steps={steps}
        onClose={() => setAsking(false)}
        onDone={start}
        doneLabel="Start"
      />
    </>
  );
}

/* ------------------------------------------------------------- the plan --- */

/**
 * The lesson plan: the objectives, listed, and nothing else.
 *
 * A separate component because it is a genuinely different screen from the
 * note — no photographs, no improve, no paste box, one button that usually is
 * not even there — and folding it into the note's JSX as a third branch of the
 * same ladder is how that ladder became unreadable in the first place.
 *
 * It opens in preview, not in the editor. Somebody who taps to the plan tab is
 * almost always reading it: the teacher checking what they promised, or the
 * head teacher checking that the note delivers it. Editing is a deliberate
 * second tap.
 */
function PlanPanel({
  plan,
  onChange,
  header,
  locked,
  busy,
  drafting,
  canBuild,
  onBuild,
}: {
  plan: string;
  onChange: (next: string) => void;
  header: LessonNoteHeader;
  locked: boolean;
  busy: boolean;
  drafting: boolean;
  canBuild: boolean;
  onBuild: () => void;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);

  if (!plan.trim() && !drafting) {
    return (
      <EmptyState
        icon={<ListChecks size={22} />}
        title={t('No objectives yet')}
        description={
          canBuild
            ? 'Read them out of the note you have. It takes a few seconds and they will match it line for line.'
            : 'Write the class note first. The objectives are taken straight out of it.'
        }
        action={
          canBuild && !locked ? (
            <Button icon={<Sparkles size={16} />} loading={busy} onClick={onBuild}>
              {t('Read the objectives from my note')}
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <>
      {drafting && <AiThinking compact label={t('GetSchool AI is reading the objectives from your note')} className="mb-3" />}
      {!locked && (
        <div className="mb-3 flex flex-wrap gap-2">
          <Button size="sm" variant={editing ? 'outline' : 'primary'} onClick={() => setEditing(false)}>
            {t('Preview')}
          </Button>
          <Button size="sm" variant={editing ? 'primary' : 'outline'} onClick={() => setEditing(true)}>
            {t('Edit')}
          </Button>
          {canBuild && (
            <Button size="sm" variant="ghost" icon={<Sparkles size={15} />} loading={busy} onClick={onBuild}>
              {t('Read them again from the note')}
            </Button>
          )}
        </div>
      )}

      {editing && !locked ? (
        <MarkdownEditor value={plan} onChange={onChange} rows={12} />
      ) : (
        <div className="max-h-[70vh] overflow-y-auto">
          <LessonNoteView header={header} body={plan} kind="plan" />
        </div>
      )}
    </>
  );
}

/* ==================================================== the workspace ======= */

type Tab = 'plan' | 'note';

function NoteWorkspace({
  note,
  steps,
  subjects,
  schemeTopicsFor,
  used,
  onClose,
}: {
  note: LessonNote;
  steps: WizardStep[];
  subjects: { id: string; name: string }[];
  /** The syllabus boundary for a subject. Empty when no scheme is filed. */
  schemeTopicsFor: (subjectId?: string) => string[];
  used: number;
  onClose: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const { user } = useAuth();
  const school = useSchoolBrand();

  /*
   * The office writing its own note.
   *
   * `submitLessonNote` approves in the same write when the office makes it
   * (see `db.ts`), so there is no "sent" state to describe to them and no
   * queue to point at. What changes here is only the wording: a head teacher
   * is not sending anything up, they are finishing it.
   */
  const isOfficeUser = user?.role === 'admin' || user?.role === 'superadmin';

  const way = useMemo(() => wayOf(note), [note]);
  const editableSteps = useMemo(() => steps.filter((s) => s.id !== 'way'), [steps]);

  /*
   * Defaulted here as well as in `hydrateLessonNote`.
   *
   * A note saved by an older build has no `plan` field, and this component
   * calls `.trim()` on it in a `useState` initialiser, which throws before the
   * first paint and loses the whole screen. The database read repairs it
   * properly; this is the second lock on the same door, because the cost of
   * being wrong here is a teacher staring at "This screen did not load".
   */
  const [plan, setPlan] = useState(note.plan ?? '');
  const [body, setBody] = useState(note.body ?? '');
  const [source, setSource] = useState(note.source ?? 'written');

  /*
   * The answers live here, not in the parent.
   *
   * Pressing Change reopens the sheet over the work in progress and applies
   * whatever comes back to this document. It used to start a new one, which
   * meant correcting a mistyped topic threw away the plan, and that is the
   * commonest reason to press Change in the first place.
   */
  const [facts, setFacts] = useState({
    section: note.section,
    subjectId: note.subjectId,
    subjectName: note.subjectName,
    topic: note.topic,
    duration: note.duration,
    brief: note.brief ?? '',
    level: note.level,
  });
  const level = facts.level;

  /* The note is written from the plan, except when the note came first. */
  const planFirst = way === 'write';

  /*
   * Which half to open on.
   *
   * Somebody pasting or photographing a note starts on the note, not on a plan
   * they have not got. Somebody who asked the app to write starts on the plan,
   * because that is where the objectives are decided.
   */
  /*
   * TWO DOCUMENTS AGAIN, BUT NOT TWO GENERATIONS.
   *
   * The office asks for a lesson plan and a class note and checks that their
   * objectives agree, and for a while this screen answered that by having
   * neither: there was one document, the note, and the plan was whatever the
   * teacher had typed into "what will you cover". A head teacher approving a
   * note had nothing to hold beside it.
   *
   * So the plan is back as its own tab, and it is a list of objectives and
   * nothing else. What it is NOT is a second trip to the model. It is lifted
   * out of the note's own `## Objectives` section by `objectivesOf`, which
   * makes the two identical by construction rather than by luck, costs no
   * credit, and cannot drift. A note that arrived by paste or by photograph,
   * with no Objectives heading in it, is the one case that still asks the
   * model — see `buildPlan` below.
   */
  const [tab, setTab] = useState<Tab>('note');

  const [preview, setPreview] = useState(false);
  const [drafting, setDrafting] = useState<Tab | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingPdf, setSavingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [changing, setChanging] = useState(false);

  /* The photographed pages, held until they have been read. Never saved. */
  const [pages, setPages] = useState<{ url: string; media_type: string; data: string }[]>([]);
  const [reading, setReading] = useState(false);

  const abort = useRef<AbortController | null>(null);
  const locked = note.status === 'approved';

  /*
   * Already sent, and not edited since.
   *
   * Once a note is awaiting approval, sending it again does nothing but make a
   * teacher on a slow connection wonder whether the first tap even worked. So
   * the send and save buttons lock and say "Sent for approval" rather than
   * sitting there active. Editing the note unlocks them again — a real change
   * is worth sending, and comparing the note against what was last saved is
   * what tells an idle reopen from a genuine edit.
   */
  const submitted = note.status === 'awaiting-approval';
  const dirty = body.trim() !== (note.body ?? '').trim();
  const sentAndUnchanged = submitted && !dirty;

  const text = body;
  const setText = setBody;

  /* A draft that survives a reload. Ten minutes of editing is not disposable. */
  useEffect(() => {
    const kept = localStorage.getItem(draftKey(note.id));
    if (!kept) return;
    try {
      const parsed = JSON.parse(kept) as { plan?: string; body?: string };
      if (!note.plan && parsed.plan) setPlan(parsed.plan);
      if (!note.body && parsed.body) setBody(parsed.body);
    } catch {
      /* a corrupt draft is not worth a crash */
    }
  }, [note.id, note.plan, note.body]);

  useEffect(() => {
    if (!plan && !body) return;
    localStorage.setItem(draftKey(note.id), JSON.stringify({ plan, body }));
  }, [plan, body, note.id]);

  /*
   * PRESSING START WRITES THE NOTE. That is the whole change.
   *
   * The wizard used to hand over an empty editor sitting on a lesson-plan tab,
   * and the teacher had to find a button and press it again — for a document
   * they had not asked for, before the one they had come for. Seven questions
   * answered and the app still had not done anything.
   *
   * So a note that has just come out of the wizard by the "write it for me"
   * route, with nothing in it yet, starts generating on arrival. The other two
   * routes are untouched: somebody pasting a note has to paste it first, and
   * somebody photographing one has to take the photographs.
   *
   * `started` guards React's development double-mount and any later re-render,
   * either of which would otherwise spend a second AI credit for one press.
   */
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    if (way !== 'write' || locked) return;
    if (note.body?.trim() || body.trim()) return;
    started.current = true;
    void generate('note', 'generate');
    // Once, on arrival. Everything it reads has settled by then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /*
   * Let go of the photographs when this screen closes.
   *
   * An object URL holds the whole file in memory until it is revoked, and four
   * camera shots is a good fraction of what a cheap Android phone has.
   */
  const held = useRef(pages);
  held.current = pages;
  useEffect(() => () => held.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  /* ------------------------------------------------------------- drafting */

  /**
   * The syllabus boundary for this note, or an empty list when none is filed.
   *
   * Recomputed from `facts.subjectId` rather than from `note.subjectId`,
   * because pressing Change can move a note to a different subject and the
   * boundary has to move with it. A note written against last subject's scheme
   * is worse than one written against none.
   */
  const bounds = useMemo(
    () => schemeTopicsFor(facts.subjectId),
    [schemeTopicsFor, facts.subjectId],
  );

  /*
   * `which` is always 'note' from the buttons. It is kept as a parameter so a
   * note carrying an old stored plan can still be regenerated against it, and
   * so `buildPlan` below can share the same request shape.
   */
  const generate = async (which: Tab, mode: 'generate' | 'improve') => {
    setError(null);
    setDrafting(which);
    setTab('note');
    /*
     * PREVIEW STAYS ON WHILE IT WRITES, AND THAT IS THE FIX.
     *
     * It used to drop to the raw editor for the twenty seconds a note takes,
     * so what a teacher watched arrive was markdown: hashes, pipes, asterisks
     * and a table as a column of broken lines. It looked like the app was
     * producing rubbish and only tidying it up at the end.
     *
     * `parseNote` is happy with half a document — an unterminated table is a
     * table with the rows it has so far — so the same view renders every
     * intermediate state. The note now builds itself on the page, laid out,
     * heading by heading.
     */
    setPreview(true);
    abort.current = new AbortController();

    const onText = setBody;

    try {
      const result = await draftLessonNote(
        {
          kind: which,
          mode,
          level,
          section: facts.section,
          subjectName: facts.subjectName,
          topic: facts.topic,
          subTopic: note.subTopic || undefined,
          duration: facts.duration,
          periods: note.periods,
          brief: facts.brief || undefined,
          /* The syllabus. See `bounds` above and `boundsFor` on the server. */
          scheme: bounds.length ? bounds : undefined,
          plan: which === 'note' ? plan : undefined,
          // The plan read back out of a note the teacher already had.
          note: which === 'plan' && !planFirst ? body : undefined,
          existing: mode === 'improve' ? (which === 'plan' ? plan : body) : undefined,
        },
        { onText, signal: abort.current.signal },
      );
      onText(result);
      setSource(mode === 'improve' || !planFirst ? 'ai-improved' : 'ai-drafted');
      setPreview(true);

      /*
       * The plan, free, out of the note that was just written.
       *
       * Only when the teacher has not written their own. Overwriting a plan
       * somebody edited by hand, every time they press "Write it again", is
       * the sort of quiet loss that makes people stop trusting a Save button.
       */
      const objectives = objectivesOf(result);
      if (objectives && !plan.trim()) setPlan(objectives);

      toast.success(
        t('Class note ready'),
        bounds.length
          ? 'Written inside your scheme of work. Read it and change anything that is not right for your class.'
          : 'Read it and change anything that is not right for your class.',
      );
    } catch (caught) {
      if ((caught as Error).name === 'AbortError') return;
      setError(caught instanceof Error ? caught.message : 'Could not draft that.');
    } finally {
      setDrafting(null);
      abort.current = null;
    }
  };

  /**
   * Write the plan for a note that has no Objectives section to lift.
   *
   * The paste and photograph routes only. A teacher arrives holding somebody
   * else's note; the office still wants the objectives page; and inventing
   * objectives beside a note guarantees the two will not match, so the model is
   * asked to read them OUT of the note instead. One credit, and only when the
   * teacher presses the button on the plan tab.
   */
  const buildPlan = async () => {
    setError(null);
    setDrafting('plan');
    abort.current = new AbortController();

    try {
      const result = await draftLessonNote(
        {
          kind: 'plan',
          mode: 'generate',
          level,
          section: facts.section,
          subjectName: facts.subjectName,
          topic: facts.topic,
          subTopic: note.subTopic || undefined,
          duration: facts.duration,
          periods: note.periods,
          brief: facts.brief || undefined,
          scheme: bounds.length ? bounds : undefined,
          /* Read the objectives out of the note, never invent them beside it. */
          note: body.trim() || undefined,
        },
        { onText: setPlan, signal: abort.current.signal },
      );
      setPlan(result);
      toast.success(t('Lesson plan ready'), t('These are the objectives your note actually teaches.'));
    } catch (caught) {
      if ((caught as Error).name === 'AbortError') return;
      setError(caught instanceof Error ? caught.message : 'Could not write the plan.');
    } finally {
      setDrafting(null);
      abort.current = null;
    }
  };

  /**
   * The note, and the plan, as one watermarked PDF.
   *
   * Built in the browser from the same parsed blocks the screen renders, so
   * there is no second layout to keep in step. Imported on demand: jsPDF is
   * about two hundred kilobytes and most teachers never press this.
   *
   * The note only. The plan is a screen for the person approving, not a third
   * printed page carrying five lines the note's own Objectives section already
   * carries word for word.
   */
  const savePdf = async () => {
    if (!body.trim()) return setError('There is nothing to save yet.');
    setSavingPdf(true);
    try {
      const { saveLessonNotePdf } = await import('@/lib/lessonNotePdf');
      const outcome = await saveLessonNotePdf({
        header: {
          schoolName: school.name,
          section: SECTION_SHORT[facts.section] ?? facts.section,
          subjectName: facts.subjectName,
          termName: note.termName,
          topic: facts.topic,
          subTopic: note.subTopic || undefined,
          duration: facts.duration,
          periods: note.periods,
          teacherName: note.teacherName,
        },
        body,
        school,
      });
      if (outcome.status === 'saved') toast.success(t('Lesson note saved'));
      else if (outcome.status === 'declined') toast.info(t('Save cancelled'));
      else toast.warning(t('Saved to your browser instead'), outcome.reason);
    } catch (caught) {
      toast.error(t('Could not build the PDF'), caught instanceof Error ? caught.message : 'Please try again.');
    } finally {
      setSavingPdf(false);
    }
  };

  /* --------------------------------------------------------- photographed */

  const addPages = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);

    const room = 4 - pages.length;
    if (room <= 0) return setError('Four pages is the most it can read at once.');

    try {
      const added = await Promise.all(
        [...files].slice(0, room).map(async (file) => ({
          url: URL.createObjectURL(file),
          ...(await shrinkPhoto(file)),
        })),
      );
      setPages((prev) => [...prev, ...added]);
    } catch {
      setError('That photo could not be opened. Try taking it again.');
    }
  };

  const readPages = async () => {
    if (!pages.length) return;
    setError(null);
    setReading(true);
    setPreview(false);

    try {
      const result = await draftLessonNote({
        kind: 'note',
        mode: 'improve',
        level,
        section: facts.section,
        subjectName: facts.subjectName,
        topic: facts.topic,
        duration: facts.duration,
        periods: note.periods,
        images: pages.map(({ media_type, data }) => ({ media_type, data })),
      });
      setBody(result);
      setSource('ai-improved');
      const objectives = objectivesOf(result);
      if (objectives && !plan.trim()) setPlan(objectives);
      // The photographs have done their job and they are large. Let them go.
      pages.forEach((p) => URL.revokeObjectURL(p.url));
      setPages([]);
      setPreview(true);
      toast.success(t('Your pages are typed out'), t('Check it against the paper, then open the Lesson plan tab.'));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not read those pages.');
    } finally {
      setReading(false);
    }
  };

  /* ----------------------------------------------------------- saving out */

  const build = (status: LessonStatus): LessonNote => ({
    ...note,
    section: facts.section,
    subjectId: facts.subjectId,
    subjectName: facts.subjectName,
    topic: facts.topic,
    duration: facts.duration,
    brief: facts.brief || undefined,
    level: facts.level,
    /*
     * Store what the teacher is actually looking at.
     *
     * The plan tab shows `plan || objectivesOf(body)`, so saving a bare
     * `plan.trim()` would write an empty string under a tab that is visibly
     * full — and the next person to open the note from the approvals queue
     * would see nothing. Persisting the derived value keeps what is stored and
     * what is shown the same thing.
     */
    plan: plan.trim() || objectivesOf(body.trim()),
    body: body.trim(),
    status,
    source,
    updatedAt: new Date().toISOString(),
  });

  const save = async (andSubmit: boolean) => {
    /*
     * Only the note is checked, saved and sent — nothing else.
     *
     * There used to be a second requirement here: a lesson PLAN, refused on
     * submit with "The office needs the plan as well. Build it first." But the
     * plan stopped being a document the teacher builds — it is the objectives
     * that guide the draft, and they travel in `brief`. Nothing fills `plan`
     * any more, so that check could never pass and NO note could be sent for
     * approval at all. The note is the whole of what the office reads and
     * signs, so the note is the whole of what is required.
     */
    if (!body.trim()) {
      return setError(
        andSubmit
          ? isOfficeUser
            ? 'Write the class note before you approve it.'
            : 'Write the class note before you send it up.'
          : 'There is nothing to save yet.',
      );
    }

    setSaving(true);
    try {
      const row = build('draft');
      await saveLessonNote(row, user);
      if (andSubmit) {
        await submitLessonNote(row, user);
        toast.success(
          isOfficeUser ? 'Approved' : 'Sent for approval',
          isOfficeUser
            ? 'It is final. Save it as a PDF and teach from it.'
            : 'The head teacher will see it in Approvals.',
        );
      } else {
        toast.success(t('Saved'));
      }
      localStorage.removeItem(draftKey(note.id));
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save it.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    try {
      await deleteLessonNote(note, user);
      localStorage.removeItem(draftKey(note.id));
      toast.success(t('Deleted'));
      onClose();
    } catch (caught) {
      toast.error(t('Could not delete it'), caught instanceof Error ? caught.message : 'Please try again.');
    }
  };

  /* ------------------------------------------------------------------ view */

  const busy = Boolean(drafting) || reading;
  const showPhotos = way === 'photo' && !body.trim() && !locked;

  /*
   * `source === 'written'`, not `!body.trim()`.
   *
   * This read `!body.trim()`, and that one clause made the whole paste feature
   * impossible to use. The primary button below is disabled by
   * `showPasteBox && !body.trim()` — with `!body.trim()` inside `showPasteBox`
   * as well, that expression is just `showPasteBox`, and the button reads
   * "Improve mine" only when `showPasteBox` is true. So the button was
   * disabled in exactly the state where it offered to do the thing: a teacher
   * pasted their note, pressed it, and nothing happened at all — no request,
   * no spinner, no error, because a disabled button swallows the click.
   *
   * Worse, pasting flipped `showPasteBox` to false, the box vanished, and the
   * same button relabelled to "Do it again" running a plain generate, which
   * the server refuses because there is no plan yet.
   *
   * Keyed on the source instead: the box stays up while this is still the
   * teacher's own untouched note, and goes when `generate('improve')` has run
   * and set the source to `ai-improved`.
   */
  const showPasteBox = way === 'paste' && source === 'written' && !locked;

  return (
    <>
      {/*
        One block at the top: out of here on the left, change the details on the
        right, and what this document is in between. Nothing else.
      */}
      {/*
        No Back button here. The shell's header already draws one, and the id
        is in the address, so its arrow closes the note. Two arrows stacked one
        above the other was the bug this removes.
      */}
      <div className="mb-4 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[10.5px] font-bold uppercase tracking-[0.13em] text-brand-700 dark:text-brand-400">
            {facts.subjectName} · {SECTION_SHORT[facts.section] ?? facts.section} · {AI_LEVEL_LABEL[level]}
          </p>
          <h1 className="mt-0.5 break-words text-[19px] font-bold leading-snug text-primary">
            {facts.topic}
          </h1>
        </div>

        {!locked && (
          <Button
            variant="outline"
            size="sm"
            className="mt-0.5 shrink-0"
            icon={<Pencil size={14} />}
            onClick={() => setChanging(true)}
          >
            {t('Change')}
          </Button>
        )}
      </div>

      {note.status === 'rejected' && note.rejectionReason && (
        <Alert tone="critical" className="mb-4" title={t('Sent back by the office')}>
          {note.rejectionReason}
        </Alert>
      )}

      {locked && (
        <Alert tone="good" className="mb-4" icon={<Check size={16} />} title={t('Approved')}>
          {t('Save it as a PDF and teach from it. It stays here for the rest of the term.')}
        </Alert>
      )}

      {sentAndUnchanged && (
        <Alert tone="info" className="mb-4" icon={<Check size={16} />} title={t('Sent for approval')}>
          {t('The office has it. You will see it move to Approved, or come back with a reason. Edit it to make a change and send again.')}
        </Alert>
      )}

      {error && (
        <Alert tone="critical" className="mb-4">
          {error}
        </Alert>
      )}

      {/*
        THE TWO DOCUMENTS.

        Shown as a segmented pair rather than as ordinary tabs because that is
        what they are: one lesson, two views of it, and the head teacher
        approving the note wants to flick between them without losing their
        place. Hidden while the paste box or the camera panel is up, where
        there is not yet a note for a plan to belong to.
      */}
      {!showPhotos && !showPasteBox && (
        <div className="mb-3 inline-flex rounded-xl border border-hairline bg-[var(--surface-sunken)] p-1">
          {([
            ['note', 'Lesson note', <FileText key="n" size={14} />],
            ['plan', 'Lesson plan', <ListChecks key="p" size={14} />],
          ] as [Tab, string, ReactNode][]).map(([value, label, icon]) => (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value)}
              aria-pressed={tab === value}
              className={
                tab === value
                  ? 'tap inline-flex items-center gap-1.5 rounded-lg bg-[var(--surface-card)] px-3.5 text-[13px] font-bold text-primary shadow-card'
                  : 'tap inline-flex items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-semibold text-secondary'
              }
            >
              {icon}
              {label}
            </button>
          ))}
        </div>
      )}

      <Card>
        {tab === 'plan' ? (
          /*
            THE PLAN, WHICH IS A LIST OF OBJECTIVES AND NOTHING ELSE.

            It is lifted out of the note when the note has an Objectives
            section, which is every note this app writes, so in the ordinary
            case there is nothing to press and nothing to spend. The button
            below only appears for a note that arrived by paste or photograph
            and therefore has no heading to lift.
          */
          /*
            `plan || objectivesOf(body)` — the note's own objectives, shown
            straight away.
            
            The stored `plan` was only ever filled as a side effect of pressing
            Generate, so a note that was typed, pasted or photographed had an
            empty tab and a button asking the teacher to produce something that
            was already sitting in their note two lines above. Deriving it here
            means the tab is right the moment the note is.
            
            Still falls back to the button: a note with no objectives in it at
            all has nothing to lift, and that is when asking the model earns its
            credit.
          */
          <PlanPanel
            plan={plan.trim() || objectivesOf(body)}
            onChange={setPlan}
            locked={locked}
            busy={busy}
            drafting={drafting === 'plan'}
            header={{
              schoolName: school.name,
              section: SECTION_SHORT[facts.section] ?? facts.section,
              subjectName: facts.subjectName,
              termName: note.termName,
              topic: facts.topic,
              subTopic: note.subTopic || undefined,
              duration: facts.duration,
              periods: note.periods,
              teacherName: note.teacherName,
            }}
            canBuild={Boolean(body.trim())}
            onBuild={() => void buildPlan()}
          />
        ) : (
          <>
            {!locked && !showPhotos && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Button
                  icon={<Sparkles size={16} />}
                  loading={Boolean(drafting)}
                  disabled={busy || (showPasteBox && !body.trim())}
                  onClick={() => void generate('note', showPasteBox ? 'improve' : 'generate')}
                >
                  {body.trim()
                    ? 'Write it again'
                    : showPasteBox
                      ? 'Improve mine'
                      : 'Write it with GetSchool AI'}
                </Button>

                {text.trim() && (
                  <Button
                    variant="outline"
                    icon={<Wand2 size={16} />}
                    disabled={busy}
                    onClick={() => void generate('note', 'improve')}
                  >
                    {t('Improve mine')}
                  </Button>
                )}

                {drafting && (
                  <Button variant="ghost" icon={<X size={16} />} onClick={() => abort.current?.abort()}>
                    {t('Stop')}
                  </Button>
                )}
              </div>
            )}

            {showPhotos ? (
              <PhotoPanel
                pages={pages}
                reading={reading}
                onAdd={(files) => void addPages(files)}
                onRemove={(index) =>
                  setPages((prev) => {
                    URL.revokeObjectURL(prev[index].url);
                    return prev.filter((_, i) => i !== index);
                  })
                }
                onRead={() => void readPages()}
              />
            ) : showPasteBox ? (
              /* Nothing to explain. The box says what to put in it. */
              <MarkdownEditor
                value={body}
                onChange={setBody}
                rows={16}
                placeholder={t('Paste your note here, then press Improve mine.')}
              />
            ) : text.trim() ? (
              <>
                {drafting && <AiThinking compact label={t('GetSchool AI is still writing')} className="mb-3" />}
                <div className="mb-3 flex flex-wrap gap-2">
                  <Button size="sm" variant={preview ? 'primary' : 'outline'} onClick={() => setPreview(true)}>
                    {t('Preview')}
                  </Button>
                  {!locked && (
                    <Button size="sm" variant={preview ? 'outline' : 'primary'} onClick={() => setPreview(false)}>
                      {t('Edit')}
                    </Button>
                  )}
                </div>

                {preview || locked ? (
                  <div className="max-h-[70vh] overflow-y-auto">
                    <LessonNoteView
                      header={{
                        schoolName: school.name,
                        section: SECTION_SHORT[facts.section] ?? facts.section,
                        subjectName: facts.subjectName,
                        termName: note.termName,
                        topic: facts.topic,
                        subTopic: note.subTopic || undefined,
                        duration: facts.duration,
                        periods: note.periods,
                        teacherName: note.teacherName,
                      }}
                      body={text}
                    />
                  </div>
                ) : (
                  <MarkdownEditor value={text} onChange={setText} rows={18} />
                )}
              </>
            ) : drafting ? (
              /*
                The seconds before the first word arrives.

                The empty state used to sit here saying "No class note yet.
                Press Write it with GetSchool AI" while GetSchool AI was in
                fact already writing it, because the note is empty until the
                first chunk lands. A teacher who has just pressed the button
                and is told to press the button presses it again.
              */
              <AiThinking label={t('GetSchool AI is writing your note')} hint={t('About twenty seconds. The words appear here as they come.')} />
            ) : (
              <EmptyState
                icon={<BookOpen size={22} />}
                title={t('No class note yet')}
                description={t('Press Write it with GetSchool AI. It takes about twenty seconds.')} 
              />
            )}
          </>
        )}

        {/*
          The allowance, where it is about to be spent. One line, and only once
          something has been used, so it is never in the way on a fresh morning.
        */}
        {!locked && used > 0 && (
          <div className="mt-4 border-t border-hairline pt-4">
            <CreditBar used={used} total={AI_NOTES_PER_DAY} label={t('Drafts used today')} />
          </div>
        )}
      </Card>

      {/* ------------------------------------------------------- the actions */}

      <div className="mt-5 flex flex-wrap gap-2 pb-safe-4">
        {!locked && (
          <>
            <Button
              icon={sentAndUnchanged ? <Check size={16} /> : <Send size={16} />}
              loading={saving}
              /*
                Locked once sent, until the note is edited. There must be a note
                to send, and re-sending an unchanged, already-submitted note is
                blocked so a teacher cannot tap twice and doubt whether it went.
              */
              disabled={!body.trim() || sentAndUnchanged}
              onClick={() => void save(true)}
            >
              {isOfficeUser
                ? 'Approve this note'
                : sentAndUnchanged
                  ? 'Sent for approval'
                  : submitted
                    ? 'Send the changes'
                    : 'Send for approval'}
            </Button>
            <Button
              variant="outline"
              icon={<Save size={16} />}
              loading={saving}
              disabled={!body.trim() || sentAndUnchanged}
              onClick={() => void save(false)}
            >
              {t('Save draft')}
            </Button>
          </>
        )}

        {/*
          THE PDF, WHICH IS BACK.

          It was taken out on the argument that a note is written, approved and
          kept on screen, so a file was a copy of something nobody had agreed
          to. That was right about the workflow and wrong about the building: a
          Nigerian school keeps a lesson note file, for the head teacher's
          cupboard and for the inspection folder, and a teacher who cannot
          produce one photographs the screen page by page. The file carries the
          plan on its own page after the note, and a GetSchool watermark tiled
          across every page of both.
        */}
        <Button
          variant="outline"
          icon={<FileDown size={16} />}
          loading={savingPdf}
          disabled={!body.trim() || busy}
          onClick={() => void savePdf()}
        >
          {t('Save as PDF')}
        </Button>

        <Button
          variant="ghost"
          className="ml-auto text-[#b3261e]"
          icon={<Trash2 size={16} />}
          onClick={() => setDeleteOpen(true)}
        >
          {t('Delete')}
        </Button>
      </div>

      {/*
        Re-asking the same questions, filled in with what was chosen.

        Without the first one. How this note was started is history by now: a
        note that has been photographed and typed out cannot be un-photographed,
        and offering the choice again would be a control that does nothing.
      */}
      <WizardSheet
        title={t('Change this note')}
        open={changing}
        steps={editableSteps}
        initial={{
          way,
          section: facts.section,
          subjectId: facts.subjectId,
          source: 'topic',
          topic: facts.topic,
          level: facts.level,
          duration: facts.duration,
          brief: facts.brief,
        }}
        onClose={() => setChanging(false)}
        onDone={(answers) => {
          setChanging(false);
          setFacts({
            section: answers.section as SchoolSection,
            subjectId: answers.subjectId,
            subjectName: subjects.find((s) => s.id === answers.subjectId)?.name ?? facts.subjectName,
            topic: topicOf(answers) || facts.topic,
            duration: answers.duration || facts.duration,
            brief: answers.brief?.trim() ?? '',
            level: (answers.level as AiLevel) || facts.level,
          });
          toast.success(t('Updated'), t('Do it again to rewrite with the new details.'));
        }}
        doneLabel="Apply"
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={remove}
        title={t('Delete this lesson note?')}
        message="The note goes for good. A PDF you have already saved is not affected."
        confirmLabel={t('Delete')}
        tone="danger"
      />
    </>
  );
}

/* ============================================================ the pages == */

/**
 * Photographs of a note, on their way to being typed out.
 *
 * Two buttons rather than one. `capture="environment"` opens the camera
 * straight away, which is what somebody standing over the page wants; the
 * plain picker is for the shot they took an hour ago. Android honours both and
 * iOS shows its own sheet either way, so having the two means neither
 * behaviour is a dead end.
 */
function PhotoPanel({
  pages,
  reading,
  onAdd,
  onRemove,
  onRead,
}: {
  pages: { url: string }[];
  reading: boolean;
  onAdd: (files: FileList | null) => void;
  onRemove: (index: number) => void;
  onRead: () => void;
}) {
  const t = useT();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  if (reading) return <AiThinking label={t('GetSchool AI is reading your pages')} hint={t('Typing out what is on each photo.')} />;

  return (
    <div>
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          onAdd(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={gallery}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          onAdd(e.target.files);
          e.target.value = '';
        }}
      />

      {pages.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] px-4 py-9 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl surface-sunken text-muted">
            <ScanLine size={22} aria-hidden />
          </span>
          <p className="text-[14.5px] font-bold text-primary">{t('Photograph your note')}</p>
          <p className="mx-auto mt-1 max-w-xs text-[12.5px] leading-relaxed text-muted">
            {t('Up to four pages')}
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-4 gap-2">
          {pages.map((page, index) => (
            <li key={page.url} className="relative">
              <img
                src={page.url}
                alt={`Page ${index + 1}`}
                className="aspect-[3/4] w-full rounded-xl border border-hairline object-cover"
              />
              <button
                type="button"
                onClick={() => onRemove(index)}
                aria-label={`Remove page ${index + 1}`}
                className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#b3261e] text-white shadow-card"
              >
                <X size={13} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant={pages.length ? 'outline' : 'primary'}
          icon={<Camera size={16} />}
          disabled={pages.length >= 4}
          onClick={() => camera.current?.click()}
        >
          {t('Take a photo')}
        </Button>
        <Button
          variant="outline"
          icon={<ImagePlus size={16} />}
          disabled={pages.length >= 4}
          onClick={() => gallery.current?.click()}
        >
          {t('Choose files')}
        </Button>
        {pages.length > 0 && (
          <Button icon={<Sparkles size={16} />} onClick={onRead}>
            {t('Type it out')}
          </Button>
        )}
      </div>
    </div>
  );
}

