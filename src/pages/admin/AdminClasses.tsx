import { useEffect, useMemo, useState } from 'react';
import { useT } from '@/lib/i18n';
import { BookOpen, GraduationCap, Layers, Plus, Tag, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Avatar,
  Badge,
  Button,
  Alert,
  Card,
  ConfirmDialog,
  DataTable,
  Field,
  Modal,
  ProgressBar,
  SegmentedControl,
  Select,
  Input,
  useToast,
  type Column,
  HintFooter,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { qk } from '@/lib/queryCache';
import { addClasses, classRollCounts, listUsers, mergeArms, needsTidying, renameClass, retireClass } from '@/lib/db';
import { aliasProblem, classLabel } from '@/lib/classLabel';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import { CLASS_LEVELS, SECTIONS } from '@/lib/constants';
import type { SchoolClass, SchoolSection, Subject } from '@/types';
import { Hint } from '@/components/ui/Hint';

type View = 'classes' | 'subjects';

export default function AdminClasses() {
  const t = useT();

  const [view, setView] = useState<View>('classes');
  const [section, setSection] = useState<SchoolSection | ''>('');
  const [selected, setSelected] = useState<SchoolClass | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [merging, setMerging] = useState(false);

  const { user } = useAuth();
  const toast = useToast();
  const { classes: storedClasses, subjects, reload } = useSchool();
  /* Roll sizes counted live — the stored `studentCount` depends on a Cloud
     Function and reads 0 wherever that has not run. */
  const { data: liveCounts } = useAsync(
    () => classRollCounts(storedClasses.map((c) => c.id)),
    [storedClasses.map((c) => c.id).join('|')],
    { handleError: true, cache: `rollCounts|${storedClasses.map((c) => c.id).join('|')}` },
  );
  const allClasses = useMemo(
    () => storedClasses.map((c) => ({ ...c, studentCount: liveCounts?.[c.id] ?? c.studentCount ?? 0 })),
    [storedClasses, liveCounts],
  );

  /*
   * The school's own subjects, not the bundled list.
   *
   * This screen read `SUBJECTS` from `src/data/subjects.ts` — a static file
   * compiled into the app — so the Subjects tab and the "Subjects offered"
   * figure showed the same thirty rows for every school on the platform,
   * whatever it actually teaches and whatever the office had set. A
   * nursery saw Further Mathematics and Technical Drawing.
   */
  const { data, loading } = useAsync(async () => ({ teachers: await listUsers('teacher') }), [], { cache: qk.staff() });

  const classes = useMemo(
    () => (section ? allClasses.filter((c) => c.section === section) : allClasses),
    [allClasses, section],
  );

  /*
   * Anything still carrying an old name.
   *
   * Two kinds, and one button fixes both: an arm ("Nursery 1B"), and a class
   * from before the groups were renamed ("Primary 4", "SSS 2"). See
   * `needsTidying` in db.ts — a rename keeps the document id, so every mark and
   * report card that points at the class follows it.
   */
  const armClasses = useMemo(() => allClasses.filter((c) => needsTidying(c)), [allClasses]);

  const merge = async () => {
    if (!user) return;
    setMerging(true);
    try {
      const { merged, moved } = await mergeArms(allClasses, user);
      toast.success(
        `${merged} class${merged === 1 ? '' : 'es'} merged`,
        moved ? `${moved} pupil${moved === 1 ? '' : 's'} moved to their year group.` : 'No pupils needed moving.',
      );
      setMergeOpen(false);
      reload();
    } catch (error) {
      toast.error(t('Could not merge them'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setMerging(false);
    }
  };

  /**
   * Who takes what in this class.
   *
   * Derived from the teachers' own profiles rather than an allocation table:
   * a teacher who lists Mathematics and takes JSS 2 appears against JSS 2
   * without anybody entering a row for it.
   */
  const selectedTeachers = useMemo(() => {
    if (!selected) return [];
    return (data?.teachers ?? []).filter((t) => (t.levels ?? []).includes(selected.level));
  }, [data, selected]);

  /*
   * Which year groups this school could still add.
   *
   * A year group the school does not already run. One class per year group —
   * there are no arms — so a level is either on the list or it is not.
   * Grouped by section so a nursery-and-primary school is not scrolling past
   * SSS 3 to find Primary 4.
   */
  const addable = useMemo(() => {
    const running = new Set(allClasses.map((c) => c.level));
    return CLASS_LEVELS.filter((entry) => !running.has(entry.level));
  }, [allClasses]);

  const [newLevel, setNewLevel] = useState('');
  const [newAlias, setNewAlias] = useState('');

  const submitAdd = async () => {
    const entry = CLASS_LEVELS.find((l) => l.level === newLevel);
    if (!user || !entry) return;
    setBusy(true);
    try {
      const created = await addClasses(
        { level: entry.level, section: entry.section, alias: newAlias },
        user,
      );
      toast.success(`${classLabel(created[0])} added`);
      setAdding(false);
      setNewLevel('');
      setNewAlias('');
      reload();
    } catch (error) {
      toast.error(t('Could not add it'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  /*
   * WHAT THIS SCHOOL CALLS THE CLASS.
   *
   * Held here rather than inside the modal so that closing the sheet with an
   * unsaved edit throws the edit away, which is the behaviour somebody expects
   * of a sheet, and so the Save button can be disabled until the text actually
   * differs from what is stored.
   */
  const [alias, setAlias] = useState('');

  useEffect(() => setAlias(selected?.alias ?? ''), [selected]);

  const aliasError = selected ? aliasProblem(alias, selected, allClasses) : '';
  const aliasDirty = selected ? alias.trim() !== (selected.alias ?? '').trim() : false;

  const saveAlias = async () => {
    if (!user || !selected || aliasError) return;
    setBusy(true);
    try {
      const next = await renameClass(selected, alias, user);
      toast.success(
        next.alias ? `${selected.level} is now shown as ${next.alias}` : `Back to ${selected.level}`,
        next.alias
          ? 'Registers, score sheets and the class list all use it from now on.'
          : 'The school\u2019s own name for it has been cleared.',
      );
      setSelected(null);
      reload();
    } catch (error) {
      toast.error(t('Could not save it'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const removeClass = async (cls: SchoolClass) => {
    if (!user) return;
    setBusy(true);
    try {
      await retireClass(cls, user);
      toast.success(`${classLabel(cls)} retired`);
      setSelected(null);
      reload();
    } catch (error) {
      toast.error(t('Could not retire it'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const subjectColumns: Column<Subject>[] = [
    { key: 'name', header: 'Subject', sortValue: (s) => s.name, cell: (s) => <span className="font-semibold text-primary">{s.name}</span> },
    { key: 'code', header: 'Code', cell: (s) => <span className="font-mono text-[12px] text-muted">{s.code}</span> },
    {
      key: 'category',
      header: 'Category',
      cell: (s) => (
        <Badge tone={s.category === 'Core' ? 'brand' : s.category === 'Elective' ? 'info' : 'neutral'}>
          {s.category}
        </Badge>
      ),
    },
    {
      key: 'sections',
      header: 'Offered in',
      hideOnMobile: true,
      cell: (s) => <span className="text-[12.5px] text-secondary">{s.sections.join(', ')}</span>,
    },
    {
      key: 'streams',
      header: 'Streams',
      hideOnMobile: true,
      cell: (s) => <span className="text-[12.5px] text-muted">{s.streams?.join(', ') ?? 'All'}</span>,
    },
    {
      key: 'classes',
      header: 'Teachers',
      align: 'right',
      cell: (s) => (
        <span className="tabular text-[13px] font-semibold text-primary">
          {(data?.teachers ?? []).filter((t) => (t.subjectIds ?? []).includes(s.id)).length}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('Classes & subjects')}

        actions={
          <SegmentedControl
            value={view}
            onChange={setView}
            options={[
              { value: 'classes', label: t('Classes'), icon: <GraduationCap size={14} /> },
              { value: 'subjects', label: t('Subjects'), icon: <BookOpen size={14} /> },
            ]}
          />
        }
      >
      </PageHeader>

      {/*
        Old arm classes, and one button to be rid of them.

        Arms were taken out of the product, but a school seeded before that
        still has "Nursery 1A" and "Nursery 1B" in Firestore, and the code
        cannot quietly rewrite somebody's class list without asking. So it says
        what it found and offers to fold them together.
      */}
      {armClasses.length > 0 && (
        <Alert tone="info" className="mb-5" title={t('Some classes are still on the old names')}>
          <p className="leading-relaxed">
            {armClasses
              .slice(0, 4)
              .map((c) => c.name)
              .join(', ')}
            {armClasses.length > 4 ? ` and ${armClasses.length - 4} more` : ''}{t('. A class is now just its year group, in five: Toddler, Nursery, Grade, Junior and Secondary. Arms go, Primary 4 becomes Grade 4, and SSS 2 becomes SS 2. Every pupil, mark and report card stays exactly where it is.')}
          </p>
          <Button
            size="sm"
            className="mt-3"
            icon={<Layers size={15} />}
            loading={merging}
            onClick={() => setMergeOpen(true)}
          >
            {t('Tidy up the class names')}
          </Button>
        </Alert>
      )}

      <ConfirmDialog
        open={mergeOpen}
        onClose={() => setMergeOpen(false)}
        onConfirm={merge}
        title={`Tidy up ${armClasses.length} class${armClasses.length === 1 ? '' : 'es'}?`}
        message={`Nursery 1A and Nursery 1B become Nursery 1. Primary 4 becomes Grade 4. SSS 2 becomes SS 2. Every pupil, mark, lesson note and report card follows, because all of them point at the class rather than its name. This cannot be undone.`}
        confirmLabel={t('Tidy them up')}
      />

      {view === 'classes' && (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            {/*
              Only the sections this school actually has. Offering "Senior
              Secondary" as a filter to a nursery is the same wrong answer the
              seed used to give, one screen along.
            */}
            <SegmentedControl
              value={section}
              onChange={setSection}
              options={[
                { value: '' as const, label: t('All') },
                ...SECTIONS.filter((s) => allClasses.some((c) => c.section === s)).map((s) => ({
                  value: s,
                  label: s.replace(' Secondary', ' Sec.'),
                })),
              ]}
            />
            <Button icon={<Plus size={16} />} onClick={() => setAdding(true)}>
              {t('Add a class')}
            </Button>
          </div>

          {loading ? (
            <Loading label={t('Fetching your classes')} variant="cards" rows={6} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {classes.map((cls) => {
                const fill = (cls.studentCount / cls.capacity) * 100;
                return (
                  <button
                    key={cls.id}
                    onClick={() => setSelected(cls)}
                    className="surface-card group rounded-2xl border border-hairline p-5 text-left shadow-card transition-all hover:-translate-y-0.5 hover:shadow-pop"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-display text-xl font-bold text-primary">
                          {classLabel(cls)}
                        </h3>
                        {/*
                          The canonical level under the nickname, and only when
                          there is a nickname. "Diamond" alone is a card that
                          tells the office nothing about where the class sits in
                          the school, and it is the level that promotion, the
                          scheme of work and every teacher allocation are keyed
                          on. Two lines, both true.
                        */}
                        <p className="mt-0.5 truncate text-[12px] text-muted">
                          {cls.alias?.trim() ? `${cls.level} · ${cls.section}` : cls.section}
                        </p>
                      </div>
                      <Badge tone={fill > 95 ? 'critical' : fill > 80 ? 'warning' : 'good'}>
                        {cls.studentCount}/{cls.capacity}
                      </Badge>
                    </div>

                    <ProgressBar
                      className="mt-4"
                      value={cls.studentCount}
                      max={cls.capacity}
                      tone={fill > 95 ? 'critical' : fill > 80 ? 'warning' : 'brand'}
                    />

                    {/* `room` is optional and almost never set, so it is only
                        shown when it exists — it used to render "· undefined". */}
                    <p className="mt-4 border-t border-hairline pt-3.5 text-[11.5px] text-muted">
                      {(data?.teachers ?? []).filter((t) => (t.levels ?? []).includes(cls.level)).length} {t('teachers')}
                      {cls.room ? ` · ${cls.room}` : ''}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {view === 'subjects' && (
        <DataTable
          rows={subjects}
          columns={subjectColumns}
          getRowId={(s) => s.id}
          loading={loading}
          emptyTitle="No subjects configured"
        />
      )}

      {/* -------------------------------------------------- class detail --- */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${classLabel(selected)} · who teaches here` : ''}

        size="lg"
      >
        <div className="space-y-2">
          {selectedTeachers.map((teacher) => (
            <div
              key={teacher.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar name={`${teacher.firstName} ${teacher.lastName}`} size="xs" />
                <span className="min-w-0">
                  <span className="block truncate text-[13.5px] font-bold text-primary">
                    {teacher.title ? `${teacher.title} ` : ''}
                    {teacher.firstName} {teacher.lastName}
                  </span>
                  <span className="block truncate text-[12px] text-muted">
                    {(teacher.subjectIds ?? [])
                      .map((id) => subjects.find((sub) => sub.id === id)?.name ?? id)
                      .join(', ') || 'No subjects set'}
                  </span>
                </span>
              </div>
            </div>
          ))}
          {selectedTeachers.length === 0 && (
            <HintFooter>
              {t('Nobody has this year group on their profile yet. Set it under Teachers.')}
            </HintFooter>
          )}

          {/* --------------------------------------- what we call it here */}
          {selected && (
            <div className="mt-5 border-t border-hairline pt-4">
              <div className="mb-2 flex items-center gap-2">
                <Tag size={14} className="text-brand-700 dark:text-brand-400" aria-hidden />
                <h3 className="text-[13px] font-bold text-primary">{t('What this school calls it')}</h3>
                <Hint label={t('About the class name')}>
                  {t('If your school calls')} {selected.level} {t('something else, such as Diamond or Set B, type it here and everyone sees that name.')} {selected.level} {t('stays underneath, so promotions and filed report cards are untouched.')}
                </Hint>
              </div>
              <Field label={`Preferred name for ${selected.level}`} error={aliasError || undefined}>
                <Input
                  value={alias}
                  onChange={(e) => setAlias(e.target.value)}
                  maxLength={24}
                  placeholder={`Leave blank to keep ${selected.level}`}
                />
              </Field>
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                {selected.alias?.trim() && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => setAlias('')}
                  >
                    {t('Clear it')}
                  </Button>
                )}
                <Button
                  size="sm"
                  loading={busy}
                  disabled={!aliasDirty || Boolean(aliasError)}
                  onClick={() => void saveAlias()}
                >
                  {t('Save the name')}
                </Button>
              </div>
            </div>
          )}

          {selected && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
              <p className="text-[12.5px] text-muted">
                {selected.studentCount === 0
                  ? 'Empty. It can be retired.'
                  : `${selected.studentCount} pupil${selected.studentCount === 1 ? '' : 's'} on the roll. Move them before you retire it.`}
              </p>
              <Button
                variant="outline"
                size="sm"
                icon={<Trash2 size={14} />}
                loading={busy}
                disabled={selected.studentCount > 0}
                onClick={() => void removeClass(selected)}
              >
                {t('Retire')} {classLabel(selected)}
              </Button>
            </div>
          )}
        </div>
      </Modal>

      {/* ------------------------------------------------------ add a class */}
      <Modal open={adding} onClose={() => setAdding(false)} title={t('Add a class')}>
        {addable.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">
            {t('Every year group this school runs is already on the list.')}
          </p>
        ) : (
          <div className="space-y-4">
            <Field label={t('Year group')} required>
              <Select value={newLevel} onChange={(e) => setNewLevel(e.target.value)}>
                <option value="">{t('Choose a year group…')}</option>
                {SECTIONS.filter((s) => addable.some((a) => a.section === s)).map((s) => (
                  <optgroup key={s} label={s}>
                    {addable
                      .filter((a) => a.section === s)
                      .map((a) => (
                        <option key={a.level} value={a.level}>
                          {a.level}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </Select>
            </Field>

            {/*
              Optional, and second, because the year group is the thing that
              matters and asking for a nickname first would suggest otherwise.
              Offered here as well as on the class itself so a school setting up
              can name its classes as it creates them rather than going back
              round the list afterwards.
            */}
            <Field
              label={t('What this school calls it')}
              hint={t('Optional. Diamond, Ruby, Set B. The year group stays underneath.')}
            >
              <Input
                value={newAlias}
                onChange={(e) => setNewAlias(e.target.value)}
                maxLength={24}
                placeholder={newLevel ? `Leave blank to keep ${newLevel}` : 'Leave blank for the year group'}
              />
            </Field>

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" onClick={() => setAdding(false)} disabled={busy}>
                {t('Cancel')}
              </Button>
              <Button onClick={() => void submitAdd()} loading={busy} disabled={!newLevel}>
                {t('Add')}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {view === 'classes' && !loading && classes.length === 0 && (
        <Card className="text-center">
          <p className="py-8 text-sm text-muted">{t('No classes in this section.')}</p>
        </Card>
      )}
    </>
  );
}
