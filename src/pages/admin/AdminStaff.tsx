/**
 * Teachers, and what each of them takes.
 *
 * This is the screen that replaced the allocation table. The old model asked an
 * administrator to record who teaches which subject to which class for every
 * class in the school — over five hundred rows a term for 37 classes. Nobody
 * was ever going to keep that up, so it never got done, and every score sheet
 * in the building stayed empty.
 *
 * A teacher takes two or three subjects and a handful of year groups. Saying so
 * on their own record is a minute's work each, describes exactly the same
 * facts, and is the thing a school can actually maintain. The year groups are
 * expanded to real class ids when saved, so a new teacher can open a score
 * sheet immediately.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { BookOpen, Check, GraduationCap, Save, Search, UserCog } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  useToast,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync, useDebounced } from '@/hooks/useAsync';
import { qk } from '@/lib/queryCache';
import { listUsers, saveTeaching } from '@/lib/db';
import { useSchool } from '@/context/SchoolContext';
import { useAuth } from '@/context/AuthContext';
import { CLASS_LEVELS } from '@/lib/constants';
import { cn } from '@/lib/cn';
import type { Subject, UserProfile } from '@/types';

export default function AdminStaff() {
  const t = useT();
  const { classes, subjects } = useSchool();
  const { user } = useAuth();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [draftSubjects, setDraftSubjects] = useState<string[]>([]);
  const [draftLevels, setDraftLevels] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const debounced = useDebounced(search, 200);

  const { data, loading, reload } = useAsync(
    async () => ({ teachers: await listUsers('teacher') }),
    [],
    { cache: qk.staff() },
  );

  const subjectName = useMemo(() => {
    const map = new Map(subjects.map((s: Subject) => [s.id, s.name]));
    return (id: string) => map.get(id) ?? id;
  }, [subjects]);

  const rows = useMemo(() => {
    const q = debounced.trim().toLowerCase();
    const list = (data?.teachers ?? []).filter((t) => {
      if (!q) return true;
      const subjects = (t.subjectIds ?? []).map(subjectName).join(' ').toLowerCase();
      return (
        `${t.firstName} ${t.lastName}`.toLowerCase().includes(q) ||
        (t.staffId ?? '').toLowerCase().includes(q) ||
        (t.department ?? '').toLowerCase().includes(q) ||
        subjects.includes(q)
      );
    });
    return [...list].sort((a, b) => a.lastName.localeCompare(b.lastName));
  }, [data, debounced, subjectName]);

  const unset = useMemo(
    () => (data?.teachers ?? []).filter((t) => !(t.subjectIds ?? []).length || !(t.levels ?? []).length).length,
    [data],
  );

  /** Levels the school actually runs, in progression order. */
  const levels = useMemo(() => {
    const running = new Set(classes.map((c) => c.level));
    return CLASS_LEVELS.filter((l) => running.has(l.level));
  }, [classes]);

  const open = (teacher: UserProfile) => {
    setEditing(teacher);
    setDraftSubjects(teacher.subjectIds ?? []);
    setDraftLevels(teacher.levels ?? []);
  };

  const toggle = (list: string[], value: string) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const save = async () => {
    if (!editing || !user) return;
    setSaving(true);
    try {
      await saveTeaching(editing.id, { subjectIds: draftSubjects, levels: draftLevels }, user);
      const taught = classes.filter((c) => draftLevels.includes(c.level)).length;
      toast.success(
        t('Saved'),
        `${editing.firstName} can now open ${draftSubjects.length} subject${
          draftSubjects.length === 1 ? '' : 's'
        } across ${taught} class${taught === 1 ? '' : 'es'}.`,
      );
      setEditing(null);
      reload();
    } catch (error) {
      toast.error(t('Could not save'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title={t('Teachers')}>
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('Search a name, staff number or subject…')}
          leading={<Search size={16} />}
          aria-label={t('Search teachers')}
        />

        {unset > 0 && (
          <p className="mt-3 rounded-xl bg-[#fab219]/12 px-4 py-2.5 text-[13px] font-medium text-[#8a6100] dark:text-[#fab219]">
            {unset} {t('teacher')}{unset === 1 ? ' has' : 's have'} {t('no subjects or year groups set, so they cannot open a score sheet until they do.')}
          </p>
        )}
      </PageHeader>

      {loading ? (
        <Loading label={t('Fetching your staff')} variant="table" />
      ) : rows.length === 0 ? (
        <EmptyState icon={<UserCog size={24} />} title={t('Nobody matches that search')} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((teacher) => {
            const incomplete = !(teacher.subjectIds ?? []).length || !(teacher.levels ?? []).length;
            return (
              <Card key={teacher.id} className={cn(incomplete && 'border-[#fab219]/50')}>
                <div className="flex items-start gap-3">
                  <Avatar name={`${teacher.firstName} ${teacher.lastName}`} src={teacher.photoURL} size="md" />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[15px] font-bold text-primary">
                      {teacher.title ? `${teacher.title} ` : ''}
                      {teacher.firstName} {teacher.lastName}
                    </h3>
                    <p className="truncate font-mono text-[11.5px] text-muted">{teacher.staffId}</p>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5">
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">{t('Subjects')}</p>
                    <p className="mt-0.5 text-[13px] text-secondary">
                      {(teacher.subjectIds ?? []).map(subjectName).join(', ') || (
                        <span className="text-[#8a6100] dark:text-[#fab219]">{t('Not set')}</span>
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">{t('Year groups')}</p>
                    <p className="mt-0.5 text-[13px] text-secondary">
                      {(teacher.levels ?? []).join(' · ') || (
                        <span className="text-[#8a6100] dark:text-[#fab219]">{t('Not set')}</span>
                      )}
                    </p>
                  </div>
                </div>

                <Button variant="outline" size="sm" className="mt-4 w-full" onClick={() => open(teacher)}>
                  {incomplete ? 'Set what they teach' : 'Change'}
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      {/* ------------------------------------------------------- the editor */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `${editing.firstName} ${editing.lastName}` : ''}

        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)} disabled={saving}>
              {t('Cancel')}
            </Button>
            <Button onClick={save} loading={saving} icon={<Save size={16} />}>
              {t('Save')}
            </Button>
          </>
        }
      >
        <div className="space-y-6">
          <section>
            <p className="mb-2.5 flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.1em] text-muted">
              <BookOpen size={13} />
              {t('Subjects')}
            </p>
            <div className="flex flex-wrap gap-2">
              {subjects.map((subject) => {
                const on = draftSubjects.includes(subject.id);
                return (
                  <button
                    key={subject.id}
                    type="button"
                    onClick={() => setDraftSubjects((list) => toggle(list, subject.id))}
                    aria-pressed={on}
                    className={cn(
                      'inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold transition-colors',
                      on
                        ? 'border-brand-900 bg-brand-900 text-white dark:border-brand-500 dark:bg-brand-500 dark:text-brand-950'
                        : 'border-hairline text-secondary hover:bg-[var(--surface-sunken)]',
                    )}
                  >
                    {on && <Check size={12} strokeWidth={3} />}
                    {subject.name}
                  </button>
                );
              })}
            </div>
          </section>

          <section>
            <p className="mb-2.5 flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.1em] text-muted">
              <GraduationCap size={13} />
              {t('Year groups')}
            </p>
            <div className="flex flex-wrap gap-2">
              {levels.map((level) => {
                const on = draftLevels.includes(level.level);
                const running = classes.filter((c) => c.level === level.level).length;
                return (
                  <button
                    key={level.level}
                    type="button"
                    onClick={() => setDraftLevels((list) => toggle(list, level.level))}
                    aria-pressed={on}
                    className={cn(
                      'inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold transition-colors',
                      on
                        ? 'border-gold-400 bg-gold-400 text-gold-950'
                        : 'border-hairline text-secondary hover:bg-[var(--surface-sunken)]',
                    )}
                  >
                    {on && <Check size={12} strokeWidth={3} />}
                    {level.level}
                    <span className="text-[11px] opacity-70">{running}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <p className="rounded-xl surface-sunken px-4 py-3 text-[13px] leading-relaxed text-secondary">
            {draftSubjects.length === 0 || draftLevels.length === 0 ? (
              'Pick at least one subject and one year group, or they will not be able to enter any marks.'
            ) : (
              <>
                {t('They will be able to enter marks for')}{' '}
                <strong className="text-primary">
                  {draftSubjects.map(subjectName).join(', ')}
                </strong>{' '}
                {t('in')}{' '}
                <strong className="text-primary">
                  {classes.filter((c) => draftLevels.includes(c.level)).length} {t('classes')}
                </strong>{' '}
                : {draftLevels.join(', ')}.
              </>
            )}
          </p>
        </div>
      </Modal>
    </>
  );
}
