/**
 * The subjects this school actually teaches.
 *
 * WHY IT EXISTS
 *
 * The list was seeded once from `school-setup.json` and then frozen. That list
 * is a sensible Nigerian default — English, Mathematics, Basic Science, CRS,
 * Yoruba — and it is nobody's real curriculum. A school in Enugu wants Igbo,
 * one in Kano wants Hausa, plenty want French, and a technical college wants
 * Catering Craft because that is what its workshop is for. None of them could
 * add it, and a subject that cannot be added is a mark that cannot be entered
 * and a report card that leaves a child's best subject off.
 *
 * WHAT A SUBJECT IS, HERE
 *
 * A name, a short code for the report card, a category, and the groups that
 * take it. The groups matter more than they look: they are what fills a
 * teacher's subject list, what a score sheet offers, and what the lesson note
 * wizard shows. A subject ticked for Toddler and Secondary alike will be
 * offered to a three-year-old.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState, type FormEvent } from 'react';
import { BookOpen, Plus, Save, Trash2, X } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { SECTION_SHORT } from '@/components/ClassPicker';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  useToast,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import { deleteSubject, saveSubject } from '@/lib/db';
import { SECTIONS, STREAMS } from '@/lib/constants';
import { cn } from '@/lib/cn';
import type { SchoolSection, Stream, Subject, SubjectCategory } from '@/types';
import { Hint } from '@/components/ui/Hint';

const CATEGORIES: SubjectCategory[] = ['Core', 'Elective', 'Vocational', 'Non-Academic'];

const BLANK: Subject = {
  id: '',
  name: '',
  code: '',
  category: 'Core',
  sections: [],
  streams: [],
};

/** A tappable tick. Same shape as the section chooser on the new-school form. */
function Chip({
  on,
  label,
  onClick,
}: {
  on: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        'tap rounded-xl border px-3.5 text-[13.5px] font-semibold transition-colors',
        on
          ? 'border-brand-700 bg-brand-50 text-brand-900 dark:border-brand-500 dark:bg-brand-500/15 dark:text-brand-200'
          : 'border-hairline text-secondary hover:bg-[var(--surface-sunken)] hover:text-primary',
      )}
    >
      {label}
    </button>
  );
}

export default function AdminSubjects() {
  const t = useT();
  const { user } = useAuth();
  const { subjects, loading, reload } = useSchool();
  const toast = useToast();

  const [editing, setEditing] = useState<Subject | null>(null);
  const [removing, setRemoving] = useState<Subject | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* Grouped by category, because that is how a curriculum is read. */
  const grouped = useMemo(() => {
    const map = new Map<SubjectCategory, Subject[]>();
    for (const category of CATEGORIES) map.set(category, []);
    for (const subject of subjects) {
      const list = map.get(subject.category) ?? [];
      list.push(subject);
      map.set(subject.category, list);
    }
    return [...map.entries()].filter(([, list]) => list.length);
  }, [subjects]);

  const toggle = (key: 'sections' | 'streams', value: string) => {
    if (!editing) return;
    const current = (editing[key] ?? []) as string[];
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    setEditing({ ...editing, [key]: next } as Subject);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing || !user) return;
    setBusy(true);
    setError(null);
    try {
      await saveSubject(editing, user);
      setEditing(null);
      reload();
      toast.success(t('Saved'), t('It is on every score sheet and lesson note from now.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that.');
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = async () => {
    if (!removing || !user) return;
    setBusy(true);
    try {
      await deleteSubject(removing, user);
      setRemoving(null);
      reload();
      toast.success(t('Removed'));
    } catch (err) {
      toast.error(t('Could not remove it'), err instanceof Error ? err.message : 'Please try again.');
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title={t('Subjects')} />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-secondary">
          {subjects.length} {t('subject')}{subjects.length === 1 ? '' : 's'}
          <Hint label={t('About subjects')}>
            {t('What is here is what a teacher can be given, what a score sheet offers, and what a report card can print.')}
          </Hint>
        </p>
        <Button icon={<Plus size={16} />} onClick={() => { setEditing({ ...BLANK }); setError(null); }}>
          {t('Add a subject')}
        </Button>
      </div>

      {loading && !subjects.length ? (
        <Loading label={t('Fetching the subjects')} variant="table" />
      ) : subjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={22} />}
          title={t('No subjects yet')}
          description={t('Add the ones this school teaches. English and Mathematics are a start; Igbo, French, Further Mathematics and anything your workshop runs all belong here too.')}
        />
      ) : (
        <div className="space-y-6">
          {grouped.map(([category, list]) => (
            <section key={category}>
              <h2 className="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
                {category}
              </h2>
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {list.map((subject) => (
                  <Card key={subject.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        onClick={() => { setEditing(subject); setError(null); }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[14.5px] font-bold text-primary">{subject.name}</h3>
                          <Badge tone="neutral">{subject.code}</Badge>
                        </div>
                        <p className="mt-1.5 text-[12.5px] leading-snug text-muted">
                          {subject.sections.length === SECTIONS.length
                            ? 'Every group'
                            : subject.sections.map((s) => SECTION_SHORT[s]).join(', ') || 'No group set'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRemoving(subject)}
                        aria-label={`Remove ${subject.name}`}
                        className="tap -mr-1 -mt-1 flex shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:text-[#b3261e]"
                      >
                        <Trash2 size={15} aria-hidden />
                      </button>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* ------------------------------------------------------- the form */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? editing.name : 'A new subject'}
        description={t('It appears on score sheets, lesson notes and report cards for the groups you tick.')}
      >
        {editing && (
          <form id="subject-form" onSubmit={submit} className="space-y-4">
            <Field label={t('Name')} required>
              <Input
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                required
                maxLength={60}
                placeholder={t('Igbo Language')}
                autoFocus
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={t('Short code')}
                hint={t('For the report card, where there is no room for the name. Left empty, it is made from the name.')}
              >
                <Input
                  value={editing.code}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
                  maxLength={4}
                  placeholder="IGB"
                  className="font-mono uppercase"
                />
              </Field>
              <Field label={t('Category')}>
                <Select
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value as SubjectCategory })}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
              </Field>
            </div>

            <Field label={t('Who is taught it')} required hint={t('Only these groups will be offered it.')}>
              <div className="flex flex-wrap gap-2">
                {SECTIONS.map((section: SchoolSection) => (
                  <Chip
                    key={section}
                    label={SECTION_SHORT[section]}
                    on={editing.sections.includes(section)}
                    onClick={() => toggle('sections', section)}
                  />
                ))}
              </div>
            </Field>

            {/* Streams only mean anything in Secondary, so they only appear there. */}
            {editing.sections.includes('Secondary') && (
              <Field
                label={t('Streams')}
                hint={t('Leave all three untouched if every stream takes it. Plenty of schools do not stream at all.')}
              >
                <div className="flex flex-wrap gap-2">
                  {STREAMS.map((stream: Stream) => (
                    <Chip
                      key={stream}
                      label={stream}
                      on={(editing.streams ?? []).includes(stream)}
                      onClick={() => toggle('streams', stream)}
                    />
                  ))}
                </div>
              </Field>
            )}

            {error && <Alert tone="critical" title={t('Not saved')}>{error}</Alert>}

            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="submit" loading={busy} icon={<Save size={16} />}>
                {editing.id ? 'Save' : 'Add it'}
              </Button>
              <Button type="button" variant="ghost" icon={<X size={15} />} onClick={() => setEditing(null)}>
                {t('Cancel')}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={() => void confirmRemove()}
        title={`Remove ${removing?.name}?`}
        tone="danger"
        confirmLabel={t('Remove it')}
        loading={busy}
        message="It comes off every score sheet and every lesson note from now on. Marks already entered against it are not deleted, but nothing new can be filed under it. If a teacher is still marked as taking it, move them first."
      />
    </>
  );
}
