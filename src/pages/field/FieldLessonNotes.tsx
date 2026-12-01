/**
 * Demo lesson notes: two ready-made notes to open and download, and GetSchool
 * AI drafting a new one live, in front of the school.
 *
 * Live drafts are counted against the staff member's own daily demo allowance
 * (see `api/lesson-note.ts`), never against any school's credits, and are not
 * saved: they live on this screen until it is left.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useRef, useState } from 'react';
import { Download, Sparkles, Square } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Button, Card, Field, Input, SegmentedControl, Select, useToast } from '@/components/ui';
import { Hint } from '@/components/ui/Hint';
import { AiThinking } from '@/components/AiThinking';
import { LessonNoteView, type LessonNoteHeader } from '@/components/LessonNoteView';
import { useAuth } from '@/context/AuthContext';
import { DEMO_NOTES, DEMO_SCHOOL, demoTerm, publicDataUrl } from '@/lib/demo/data';
import { saveFile } from '@/lib/download';
import { formatLongDate } from '@/lib/format';
import { cn } from '@/lib/cn';

const SECTIONS = [
  { value: 'Grade', label: 'Primary' },
  { value: 'Junior', label: 'Junior Secondary' },
  { value: 'Secondary', label: 'Senior Secondary' },
];

const SUBJECTS = [
  'English Language',
  'Mathematics',
  'Basic Science',
  'Basic Technology',
  'Social Studies',
  'Civic Education',
  'Agricultural Science',
  'Computer Studies',
  'Biology',
  'Chemistry',
  'Physics',
  'Economics',
  'Government',
  'Literature in English',
];

async function downloadNote(header: LessonNoteHeader, body: string) {
  const [{ buildLessonNotePdf, lessonNotePdfFilename }, logo] = await Promise.all([
    import('@/lib/lessonNotePdf'),
    publicDataUrl('/demo/crest.png'),
  ]);
  const doc = buildLessonNotePdf({ header, body, school: DEMO_SCHOOL, logoDataUrl: logo });
  return saveFile(lessonNotePdfFilename(header), doc.output('blob'));
}

export default function FieldLessonNotes() {
  const t = useT();
  const toast = useToast();
  const { user } = useAuth();
  const { termName } = demoTerm();
  const today = formatLongDate(new Date().toISOString().slice(0, 10));
  const [tab, setTab] = useState<string>(DEMO_NOTES[0].id);
  const [busy, setBusy] = useState(false);

  /* the live draft */
  const [form, setForm] = useState({ section: 'Junior', subject: 'Basic Science', topic: '', level: 'standard' });
  const [draft, setDraft] = useState('');
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState('');
  const stop = useRef<AbortController | null>(null);

  const sample = DEMO_NOTES.find((n) => n.id === tab);
  const header: LessonNoteHeader | null = useMemo(() => {
    if (sample) {
      return {
        schoolName: DEMO_SCHOOL.name,
        section: sample.section,
        subjectName: sample.subjectName,
        termName,
        topic: sample.topic,
        subTopic: sample.subTopic,
        duration: sample.duration,
        periods: sample.periods,
        teacherName: sample.teacherName,
        date: today,
      };
    }
    return {
      schoolName: DEMO_SCHOOL.name,
      section: SECTIONS.find((s) => s.value === form.section)?.label ?? form.section,
      subjectName: form.subject,
      termName,
      topic: form.topic || 'Your topic',
      duration: '40 minutes',
      periods: '2 periods',
      teacherName: user ? `${user.firstName} ${user.lastName}` : 'Teacher',
      date: today,
    };
  }, [sample, form, termName, today, user]);

  const body = sample ? sample.body : draft;

  const write = async () => {
    if (!form.topic.trim()) return setError('Type a topic first.');
    setError('');
    setDraft('');
    setDrafting(true);
    const controller = new AbortController();
    stop.current = controller;
    try {
      const { draftLessonNote } = await import('@/lib/lessonNote');
      const text = await draftLessonNote(
        {
          kind: 'note',
          mode: 'generate',
          level: form.level as 'basic' | 'standard' | 'professional',
          section: form.section,
          subjectName: form.subject,
          topic: form.topic.trim(),
          duration: '40 minutes',
          periods: '2 periods',
        },
        { onText: setDraft, signal: controller.signal },
      );
      setDraft(text);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'GetSchool AI could not write that just now.');
    } finally {
      setDrafting(false);
      stop.current = null;
    }
  };

  const download = async () => {
    if (!header || !body.trim()) return;
    setBusy(true);
    try {
      await downloadNote(header, body);
    } catch (err) {
      toast.error(t('Could not make the PDF'), err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title={t('Lesson notes')}
        actions={
          <Hint label={t('About lesson notes')}>
            {t('Open a ready-made note, or let GetSchool AI write one live on any topic. Live drafts use your own daily demo allowance, never a school&rsquo;s credits, and are not saved.')}
          </Hint>
        }
      />

      <div className="mb-4 overflow-x-auto">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            ...DEMO_NOTES.map((n) => ({ value: n.id, label: `${n.subjectName}: ${n.topic}` })),
            { value: 'live', label: t('✦ Write one live') },
          ]}
        />
      </div>

      {tab === 'live' && (
        <Card className="mb-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t('Section')}>
              <Select value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })}>
                {SECTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('Subject')}>
              <Select value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}>
                {SUBJECTS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('Topic')} className="lg:col-span-2">
              <Input
                value={form.topic}
                onChange={(e) => setForm({ ...form, topic: e.target.value })}
                placeholder={t('e.g. Photosynthesis, Simple interest, Parts of speech')}
                onKeyDown={(e) => e.key === 'Enter' && !drafting && void write()}
              />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <SegmentedControl
              value={form.level}
              onChange={(level) => setForm({ ...form, level })}
              options={[
                { value: 'basic', label: t('Basic') },
                { value: 'standard', label: t('Standard') },
                { value: 'professional', label: t('Detailed') },
              ]}
            />
            {drafting ? (
              <Button variant="outline" icon={<Square size={14} />} onClick={() => stop.current?.abort()}>
                {t('Stop')}
              </Button>
            ) : (
              <Button icon={<Sparkles size={16} />} onClick={() => void write()}>
                {t('Write the note')}
              </Button>
            )}
          </div>
          {error && (
            <Alert tone="critical" className="mt-4">
              {error}
            </Alert>
          )}
        </Card>
      )}

      {tab === 'live' && drafting && !draft && <AiThinking label={t('GetSchool AI is writing the note')} hint={t('Usually under a minute.')} />}

      {header && body.trim() && (
        <>
          <div className="mb-3 flex justify-end">
            <Button icon={<Download size={16} />} loading={busy} disabled={drafting} onClick={() => void download()}>
              {t('Download PDF')}
            </Button>
          </div>
          <Card className={cn('overflow-hidden', drafting && 'opacity-90')}>
            <LessonNoteView header={header} body={body} />
          </Card>
        </>
      )}
    </>
  );
}
