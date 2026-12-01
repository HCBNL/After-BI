import { useMemo, useState } from 'react';
import { useT } from '@/lib/i18n';
import { BookOpen, GraduationCap, Star, Table2, Users } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Avatar,
  Badge,
  Card,
  DataTable,
  LinkButton,
  Modal,
  SearchInput,
  StatTile,
  type Column,
  HintFooter,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync, useDebounced } from '@/hooks/useAsync';
import {
  classRollCounts,
  listScores,
  listStudents,
  teachableClasses,
  teachableSubjects,
} from '@/lib/db';
import { useSchool } from '@/context/SchoolContext';
import { average, bandIn, computeTotal, ordinal, rankBy, scaleForClass } from '@/lib/grading';
import { useAuth } from '@/context/AuthContext';
import type { SchoolClass, Student } from '@/types';
import { classLabel } from '@/lib/classLabel';

export default function TeacherClasses() {
  const t = useT();
  const { currentTerm, classes, subjects: allSubjects, settings, loading: schoolLoading } = useSchool();
  const { user } = useAuth();
  const [selected, setSelected] = useState<SchoolClass | null>(null);
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 200);

  // Straight off the profile — no query, no allocation table.
  const myClasses = useMemo(() => teachableClasses(user, classes), [user, classes]);
  /* The office sees the whole school here; see `teachableClasses`. */
  const office = user?.role === 'admin' || user?.role === 'superadmin';

  const mySubjects = useMemo(() => teachableSubjects(user, allSubjects ?? []), [user, allSubjects]);

  /*
   * Counted live. `studentCount` on the class record is kept by a Cloud
   * Function, and where that has not run the tile said 0 for a full class.
   * The stored figure is only the fallback while the count is on its way.
   */
  const classKey = myClasses.map((c) => c.id).join('|');
  const { data: liveCounts } = useAsync(
    () => classRollCounts(myClasses.map((c) => c.id)),
    [classKey],
    { handleError: true, cache: `rollCounts|${classKey}` },
  );
  const rollOf = (cls: SchoolClass) => liveCounts?.[cls.id] ?? cls.studentCount ?? 0;

  const { data: detail, loading: loadingDetail } = useAsync(async () => {
    if (!selected) return null;
    const [students, scores] = await Promise.all([
      listStudents({ classId: selected.id }),
      listScores({ termId: (currentTerm?.id ?? ''), classId: selected.id }),
    ]);
    return { students, scores };
  },
  [selected?.id],
  /* `key` on the class: the modal title is the newly picked class while the
     roll, positions and averages underneath were the previous one's. */
  /* Not cached: the positions and averages here are computed from marks the
     teacher enters on the score sheet a tap away, so this stays server-first
     for the same reason the score sheet does. The `key` still guards identity. */
  { key: selected?.id ?? '' });

  const rankings = useMemo(() => {
    if (!detail) return {};
    const aggregates = detail.students.map((student) => ({
      id: student.id,
      total: detail.scores
        .filter((s) => s.studentId === student.id)
        .reduce((sum, s) => sum + (computeTotal(s) ?? 0), 0),
    }));
    return rankBy(aggregates, (a) => a.id, (a) => a.total);
  }, [detail]);

  const studentAverage = (studentId: string) => {
    const rows = (detail?.scores ?? []).filter((s) => s.studentId === studentId);
    return rows.length ? average(rows.map((s) => computeTotal(s) ?? 0)) : 0;
  };

  const filteredStudents = useMemo(() => {
    let rows = detail?.students ?? [];
    if (debounced) {
      const q = debounced.toLowerCase();
      rows = rows.filter(
        (s) => `${s.firstName} ${s.lastName}`.toLowerCase().includes(q) || s.admissionNo.toLowerCase().includes(q),
      );
    }
    return [...rows].sort((a, b) => (rankings[a.id] ?? 999) - (rankings[b.id] ?? 999));
  }, [detail, debounced, rankings]);

  const columns: Column<Student>[] = [
    {
      key: 'position',
      header: 'Pos.',
      align: 'center',
      width: '60px',
      cell: (row) => <span className="tabular text-[12.5px] font-bold text-secondary">{rankings[row.id] ?? '-'}</span>,
    },
    {
      key: 'student',
      header: 'Student',
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar name={`${row.firstName} ${row.lastName}`} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-bold text-primary">
              {row.lastName} {row.firstName}
            </p>
            <p className="truncate font-mono text-[11px] text-muted">{row.admissionNo}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'house',
      header: 'House',
      align: 'center',
      hideOnMobile: true,
      cell: (row) => <span className="text-[12.5px] text-secondary">{row.house}</span>,
    },
    {
      key: 'average',
      header: 'Term average',
      align: 'right',
      sortValue: (row) => studentAverage(row.id),
      cell: (row) => {
        const avg = studentAverage(row.id);
        const band = bandIn(scaleForClass(settings, { section: selected?.section, className: selected?.name }), avg);
        return (
          <div className="flex items-center justify-end gap-2">
            <span className="tabular text-[13.5px] font-bold text-primary">{avg.toFixed(1)}%</span>
            <Badge
              tone={
                band.tone === 'fail' ? 'critical'
                : band.tone === 'pass' ? 'warning'
                : band.tone === 'credit' ? 'info'
                : 'good'
              }
            >
              {band.grade}
            </Badge>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title={t('My classes')}

      >
        <div className="gs-tiles grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatTile label={t('Classes')} value={myClasses.length} icon={<GraduationCap size={17} />} tone="brand" />
          <StatTile
            label={t('Students taught')}
            value={myClasses.reduce((sum, c) => sum + rollOf(c), 0)}
            icon={<Users size={17} />}
            tone="info"
          />
          <StatTile
            label={t('Subjects')}
            value={mySubjects.length}

            icon={<BookOpen size={17} />}
            tone="gold"
          />
        </div>
      </PageHeader>

      {/*
        The class list comes off the teacher's own profile, which the shell has
        already loaded, so there is nothing to wait for. This branch used to sit
        behind `const loading = false` — a literal, so the skeletons were dead
        code and the real flag was never used.
      */}
      {schoolLoading ? (
        <Loading label={t('Fetching your classes')} variant="cards" rows={6} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {myClasses.map((cls) => (
              <button
                key={cls.id}
                onClick={() => {
                  setSelected(cls);
                  setSearch('');
                }}
                className="surface-card rounded-2xl border border-hairline p-5 text-left shadow-card transition-all hover:-translate-y-0.5 hover:shadow-pop"
              >
                <h3 className="font-display text-xl font-bold text-primary">{cls.name}</h3>
                <p className="mt-0.5 text-[12px] text-muted">
                  {cls.section}
                  {cls.room ? ` · ${cls.room}` : ''}
                </p>

                <p className="mt-4 flex items-center gap-1.5 text-[13px] text-secondary">
                  <Users size={14} className="text-muted" />
                  {rollOf(cls)} {t('student')}{rollOf(cls) === 1 ? '' : 's'}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {mySubjects.slice(0, 3).map((subject) => (
                    <span
                      key={subject.id}
                      className="rounded-md bg-[var(--surface-sunken)] px-2 py-1 text-[11px] font-medium text-muted"
                    >
                      {subject.name}
                    </span>
                  ))}
                  {mySubjects.length > 3 && (
                    <span className="px-1 py-1 text-[11px] text-muted">+{mySubjects.length - 3} {t('more')}</span>
                  )}
                </div>
              </button>
          ))}

          {myClasses.length === 0 && (
            <Card className="sm:col-span-2 lg:col-span-3">
              <HintFooter>
                {office
                  ? 'This school has no classes yet. Create the year groups under Classes.'
                  : 'No classes on your profile yet. Ask the office to add the year groups you take.'}
              </HintFooter>
            </Card>
          )}
        </div>
      )}

      {/* ------------------------------------------------------ class detail */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={classLabel(selected)}

        size="xl"
        footer={
          /*
           * Marks in, and nothing else.
           *
           * Building report cards used to be here, behind a form-teacher
           * check. There is no form teacher now: the office compiles, reads
           * and publishes, which is where the approval always happened
           * anyway. A teacher's job on this screen is the score grid.
           */
          <LinkButton to="/portal/teacher/scores" icon={<Table2 size={16} />}>
            {t('Open score grid')}
          </LinkButton>
        }
      >
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="min-w-[220px] flex-1">
            <SearchInput value={search} onChange={setSearch} placeholder={t('Find a student…')} />
          </div>
          {filteredStudents[0] && (
            <div className="flex items-center gap-2 rounded-xl surface-sunken px-3.5 py-2">
              <Star size={14} className="text-gold-500" />
              <span className="text-[12.5px] text-secondary">
                Top: <strong className="text-primary">{filteredStudents[0].firstName} {filteredStudents[0].lastName}</strong>{' '}
                ({ordinal(1)})
              </span>
            </div>
          )}
        </div>

        <DataTable
          rows={filteredStudents}
          columns={columns}
          getRowId={(row) => row.id}
          loading={loadingDetail}
          dense
          emptyTitle="No students match that search"
        />

        {/*
          THE WEEKLY TIMETABLE WAS HERE, AND IT COULD NEVER DRAW.
          Its condition was `detail.timetable.length > 0`, and nothing in the
          app has ever written a timetable — `getTimetable` was the only client
          touch of that collection and there is no `saveTimetable`. So this was
          a dead panel plus a wasted query on every open of this modal. The
          timetable is listed in `App.tsx` among the features that were removed.
        */}
      </Modal>
    </>
  );
}
