import { useState } from 'react';
import { useT } from '@/lib/i18n';
import { PagePanel } from '@/components/layout/PagePanel';
import { useNavigate, useParams } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FileText,
  FileBarChart,
  Home,
  Pencil,
  Table2,
  UserRound,
} from 'lucide-react';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  StatTile,
  Tabs,
  subjectsForClass,
  useToast,
  type Column,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { DocumentsPanel } from '@/components/DocumentsPanel';
import { ReportCardActions } from '@/components/ReportCardActions';
import { useAuth } from '@/context/AuthContext';
import { useMemo } from 'react';
import { useAsync } from '@/hooks/useAsync';
import {
  getAttendanceSummary,
  getGuardian,
  getStudent,
  listScores,
  resultsForStudent,
  setPromotionChoice,
  updateStudent,
} from '@/lib/db';
import { qk } from '@/lib/queryCache';
import { useSchool } from '@/context/SchoolContext';
import { can } from '@/lib/permissions';
import { isHeld, isLive } from '@/lib/release';
import { formatDate, formatPhone } from '@/lib/format';
import { HOUSES } from '@/lib/constants';
import { bandIn, computeTotal, ordinal, scaleForClass } from '@/lib/grading';
import type { ResultLine, Student } from '@/types';
import { classLabel, classLabelFor } from '@/lib/classLabel';


export default function AdminStudentDetail() {
  const t = useT();
  const { classes, currentTerm, terms, subjects, settings } = useSchool();
  const { user } = useAuth();
  const { studentId = '' } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState('overview');
  const toast = useToast();
  /* The office's end-of-session choice, once changed on this screen. */
  const [promotion, setPromotion] = useState<{ id: string; value: '' | 'repeat' | 'demote' } | null>(null);
  const [savingPromotion, setSavingPromotion] = useState(false);
  /* The office correcting the record in place; see the modal at the foot. */
  const [editing, setEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const { data, loading, reload } = useAsync(async () => {
    const student = await getStudent(studentId);
    if (!student) return null;

    const [entries, attendance, guardian, marks] = await Promise.all([
      // Drafts included: the office is entitled to read a card while it is
      // still being compiled — that is the sheet they are checking.
      resultsForStudent(studentId, terms, { publishedOnly: false }),
      // `currentTerm` is already in hand from `useSchool`; passing it saves a read.
      getAttendanceSummary(studentId, (currentTerm?.id ?? ''), student.classId, currentTerm ?? undefined),
      // Its own record, and only the office may read it.
      getGuardian(studentId),
      /*
       * This term's marks, for the Subjects tab.
       *
       * Read off the score sheets rather than the compiled result, because
       * the question the tab answers — what is this child taking, and how
       * are they doing in it — has to be answerable in week four, when
       * nothing has been compiled and the Results tab is empty. `listScores`
       * without a `subjectId` returns the class's whole term; filtering to
       * this child in the browser is one read instead of one per subject.
       */
      currentTerm
        ? listScores({ termId: currentTerm.id, classId: student.classId })
        : Promise.resolve([]),
    ]);

    return {
      student,
      guardian,
      entries,
      attendance,
      marks: marks.filter((row) => row.studentId === studentId),
    };
  },
  [studentId, terms.map((t) => t.id).join('|')],
  /*
   * `key` on the child. The route is `/portal/admin/students/:studentId` with
   * no React key, so navigating from one child to another reuses this
   * component — and `loading` is false after the first settle. The office saw
   * the new child's URL with the previous child's name, photograph, guardian
   * phone, home address, report-card lines and attendance rate. A clerk
   * reading an allergy off this screen read the wrong child's.
   */
  { cache: qk.studentDetail(studentId, terms.map((t) => t.id).join('|')) });

  const current = data?.entries.at(-1)?.result ?? null;

  /*
   * The ladder this child's class is marked against. Taken from the class
   * record rather than the report card, so it is right even before the first
   * result of a term has been compiled.
   */
  const subjectScale = useMemo(() => {
    const klass = classes.find((c) => c.id === data?.student.classId);
    return scaleForClass(settings, { section: klass?.section, className: klass?.name });
  }, [settings, classes, data]);

  /*
   * WHAT THIS CHILD IS ACTUALLY TAKING.
   *
   * Until now the only place a subject appeared on this screen was inside a
   * compiled report card, which meant that for most of a term — before
   * anything is compiled — the office could open a child's record and find
   * nothing at all about what the child is being taught. A parent on the
   * phone asking "is my son offering Basic Technology this year" could not
   * be answered from the child's own page.
   *
   * The list is the class's offering, not the marks: a subject with no mark
   * yet is still a subject the child takes, and leaving it out would turn
   * "not marked" into "not taught". Whatever marks exist are laid beside it.
   */
  const takenSubjects = useMemo(() => {
    const klass = classes.find((c) => c.id === data?.student.classId);
    const offered = subjectsForClass(subjects, klass);
    const byId = new Map((data?.marks ?? []).map((row) => [row.subjectId, row]));
    return offered.map((subject) => {
      const mark = byId.get(subject.id);
      const total = mark ? computeTotal(mark) : null;
      return {
        id: subject.id,
        name: subject.name,
        code: subject.code,
        ca1: mark?.ca1 ?? null,
        ca2: mark?.ca2 ?? null,
        assignment: mark?.assignment ?? null,
        exam: mark?.exam ?? null,
        total,
        submitted: mark?.submitted === true,
        band: total === null ? null : bandIn(subjectScale, total),
      };
    });
  }, [classes, subjects, data, subjectScale]);

  const subjectColumns: Column<ResultLine>[] = [
    { key: 'subject', header: 'Subject', cell: (row) => <span className="font-semibold text-primary">{row.subjectName}</span>, sortValue: (r) => r.subjectName },
    { key: 'ca1', header: '1st CA', align: 'center', hideOnMobile: true, cell: (r) => <span className="tabular">{r.ca1}</span> },
    { key: 'ca2', header: '2nd CA', align: 'center', hideOnMobile: true, cell: (r) => <span className="tabular">{r.ca2}</span> },
    { key: 'assign', header: 'Assign.', align: 'center', hideOnMobile: true, cell: (r) => <span className="tabular">{r.assignment}</span> },
    { key: 'exam', header: 'Exam', align: 'center', cell: (r) => <span className="tabular">{r.exam}</span> },
    { key: 'total', header: 'Total', align: 'center', sortValue: (r) => r.total, cell: (r) => <span className="font-bold tabular text-primary">{r.total}</span> },
    {
      key: 'grade',
      header: 'Grade',
      align: 'center',
      cell: (r) => {
        const band = bandIn(subjectScale, r.total);
        return (
          <Badge tone={band.tone === 'fail' ? 'critical' : band.tone === 'pass' ? 'warning' : band.tone === 'credit' ? 'info' : 'good'}>
            {r.grade}
          </Badge>
        );
      },
    },
    { key: 'position', header: 'Position', align: 'center', hideOnMobile: true, cell: (r) => <span className="tabular text-muted">{ordinal(r.position)}</span> },
    { key: 'avg', header: 'Class avg', align: 'right', hideOnMobile: true, cell: (r) => <span className="tabular text-muted">{r.classAverage.toFixed(1)}</span> },
  ];

  /* `!data` rather than `loading`: with a `key` set, a result for a different
     child is not returned at all, so this covers the switch too. */
  if (loading || !data) {
    return (
      <div className="space-y-5">
        <Loading label={t('Fetching the record')} variant="text" />
      </div>
    );
  }

  if (!data) {
    return (
      <EmptyState
        icon={<UserRound size={24} />}
        title={t('Student not found')}

      />
    );
  }

  const { student, guardian, attendance } = data;

  /*
   * Save a correction to the record.
   *
   * Only the fields on the form are sent. `updateStudent` reads the student
   * lock before it writes and stamps the audit trail with who changed what,
   * so a correction made here is as accountable as one made anywhere else —
   * which is the condition for letting it be made here at all.
   */
  async function saveRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? '').trim();

    const chosenClass = classes.find((c) => c.id === text('classId'));
    const patch: Partial<Student> = {
      firstName: text('firstName'),
      lastName: text('lastName'),
      middleName: text('middleName'),
      dateOfBirth: text('dateOfBirth'),
      gender: text('gender') as Student['gender'],
      house: (text('house') || undefined) as Student['house'],
      guardianName: text('guardianName'),
      ...(chosenClass && chosenClass.id !== student.classId
        ? {
            /*
              Moving a child between classes rewrites three fields, not one.
              `className` and `section` are denormalised onto the record and
              read by the register, the broadsheet and the report card; a
              `classId` changed on its own leaves a child whose own record
              disagrees with itself.
            */
            classId: chosenClass.id,
            className: chosenClass.level,
            section: chosenClass.section,
          }
        : {}),
    };

    if (!patch.firstName || !patch.lastName) {
      toast.error(t('A record needs a surname and a first name.'));
      return;
    }

    setSavingEdit(true);
    try {
      await updateStudent(studentId, patch, user);
      toast.success(t('Record updated'));
      setEditing(false);
      reload();
    } catch (error) {
      toast.error(t('Could not save it'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <>
      <PagePanel title={t('Student record')} className="mb-3" />

      {/* -------------------------------------------------------- identity */}
      {/*
        THE RECORD, SET OUT AS A RECORD.
        
        This was a photograph beside a paragraph of inline facts — "Admission
        no. X   Class Y   House Z   Date of birth …" — wrapping across the card
        in whatever order the line breaks fell, with three of the same facts
        repeated underneath as tiles. Nothing lined up, so nothing could be
        scanned: an office looking for one number read the whole paragraph.
        
        A portrait, an identity, and then a ruled list of label and value. It is
        how a student record has looked on paper for a century, and the reason
        is that a column of labels can be scanned in one movement of the eye
        while a paragraph cannot.
      */}
      <Card className="mb-6">
        <div className="flex flex-wrap items-center gap-5">
          {/*
            Square and large. A round avatar is right for a comment thread; a
            passport photograph on a school record is square, and at 88px it is
            recognisably a face rather than a token.
          */}
          <Avatar
            name={`${student.firstName} ${student.lastName}`}
            src={student.photoURL}
            size="xl"
            className="h-16 w-16 !rounded-2xl sm:h-[88px] sm:w-[88px]"
          />

          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[1.25rem] font-bold leading-tight text-primary sm:text-[1.6rem]">
              {student.lastName} {student.firstName} {student.middleName}
            </h2>
            <p className="mt-1 text-[14px] font-semibold text-secondary">
              {classLabelFor(student.className, classes)}
              {student.stream ? ` · ${student.stream}` : ''}
            </p>
            <div className="mt-2.5">
              <Badge tone={student.status === 'active' ? 'good' : 'neutral'} dot>
                {student.status}
              </Badge>
            </div>
          </div>

          {/*
            Correcting the record where the record is.

            Everything on this card could be changed only from the roster's
            admission form, which meant a clerk who spotted a misspelt
            surname while reading the child's page had to go back, find the
            row again and open a form built for admitting somebody new.
            `students.edit` is an office capability; a teacher opening this
            screen sees the record and no button.
          */}
          {can(user, 'students.edit') && (
            <Button variant="outline" icon={<Pencil size={15} />} onClick={() => setEditing(true)}>
              {t('Edit record')}
            </Button>
          )}
        </div>

        {/*
          Two columns on a laptop, one on a phone — never three. A label and a
          value belong on the same line, and a third column squeezes the value
          until "Mrs. Chiamaka Okonkwo" wraps under its own label.
        */}
        <dl className="mt-6 grid gap-x-10 gap-y-0 border-t border-hairline pt-1 sm:grid-cols-2">
          {[
            ['Admission no.', student.admissionNo],
            ['Date of birth', student.dateOfBirth ? formatDate(student.dateOfBirth) : '-'],
            ['Gender', student.gender || '-'],
            ['Class', classLabelFor(student.className, classes)],
            ['House', student.house || '-'],
            ['Blood group / genotype', [student.bloodGroup, student.genotype].filter(Boolean).join(' · ') || '-'],
            ['Parent / guardian', student.guardianName || '-'],
            ['Contact', guardian?.guardianPhone ? formatPhone(guardian.guardianPhone) : '-'],
            ['Address', guardian?.address || '-'],
          ].map(([label, value]) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-4 border-b border-hairline py-2.5 last:border-b-0 sm:last:border-b"
            >
              <dt className="shrink-0 text-[12.5px] text-muted">{label}</dt>
              <dd className="min-w-0 break-words text-right text-[13.5px] font-semibold text-primary">
                {value}
              </dd>
            </div>
          ))}
        </dl>

        {/*
          End of session. Everyone moves up when the session is closed; this is
          only for the special case — a child repeating, or stepping down.
        */}
        {student.status === 'active' && user && user.role !== 'teacher' && user.role !== 'pg' && (
          <div className="mt-4 border-t border-hairline pt-4">
            <Field
              label={t('When this session closes')}
              hint={t('Every pupil moves up one class automatically. Change this only for a special case.')}
            >
              <Select
                value={promotion?.id === student.id ? promotion.value : (student.promotion ?? '')}
                disabled={savingPromotion}
                onChange={async (e) => {
                  const value = e.target.value as '' | 'repeat' | 'demote';
                  setSavingPromotion(true);
                  try {
                    await setPromotionChoice(student.id, value || null, user);
                    setPromotion({ id: student.id, value });
                    toast.success(
                      t('Saved'),
                      value === 'repeat'
                        ? `${student.firstName} will repeat this class.`
                        : value === 'demote'
                          ? `${student.firstName} will step down one class.`
                          : `${student.firstName} will move up with the class.`,
                    );
                  } catch (error) {
                    toast.error(t('Could not save that'), error instanceof Error ? error.message : 'Please try again.');
                  } finally {
                    setSavingPromotion(false);
                  }
                }}
              >
                <option value="">{t('Move up to the next class (normal)')}</option>
                <option value="repeat">{t('Repeat this class')}</option>
                <option value="demote">{t('Step down one class')}</option>
              </Select>
            </Field>
          </div>
        )}
      </Card>

      <Tabs
        className="mb-6"
        active={tab}
        onChange={setTab}
        items={[
          { id: 'overview', label: t('Overview'), icon: <FileBarChart size={14} /> },
          { id: 'subjects', label: t('Subjects'), count: takenSubjects.length, icon: <BookOpen size={14} /> },
          { id: 'results', label: t('Results'), count: data.entries.length, icon: <FileBarChart size={14} /> },
          { id: 'attendance', label: t('Attendance'), icon: <ClipboardCheck size={14} /> },
          { id: 'bio', label: t('Bio data'), icon: <Home size={14} /> },
          { id: 'documents', label: t('Documents'), icon: <FileText size={14} /> },
        ]}
      />

      {/* -------------------------------------------------------- overview */}
      {tab === 'overview' && (
        <>
          <div className="gs-tiles grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile
              label={t('Term average')}
              value={current ? `${current.average.toFixed(1)}%` : '-'}

              icon={<FileBarChart size={17} />}
              tone="brand"
            />
            <StatTile
              label={t('Position in class')}
              value={current ? ordinal(current.position) : '-'}

              icon={<UserRound size={17} />}
              tone="gold"
            />
            <StatTile
              label={t('Attendance')}
              value={`${attendance.rate}%`}

              icon={<ClipboardCheck size={17} />}
              tone={attendance.rate >= 90 ? 'good' : attendance.rate >= 80 ? 'warning' : 'critical'}
            />
          </div>

          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            

            
          </div>
        </>
      )}


      {/* -------------------------------------------------------- subjects */}
      {tab === 'subjects' && (
        <>
          {takenSubjects.length === 0 ? (
            <EmptyState
              icon={<BookOpen size={24} />}
              title={t('No subjects are offered to this class yet')}
              description={t('Subjects are attached to a section under Subjects. Once this class\'s section has some, they appear here.')}
            />
          ) : (
            <Card padded={false}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold text-primary">
                    {takenSubjects.length} subjects in {classLabelFor(student.className, classes)}
                  </p>
                  <p className="mt-0.5 text-[12px] text-muted">
                    {currentTerm
                      ? `Marks shown are ${currentTerm.name}, as they stand now.`
                      : 'No term is running, so there are no marks to show yet.'}
                  </p>
                </div>
                {/*
                  Straight to the sheet the mark lives on. The office can
                  correct a figure the moment it notices one, which before
                  meant leaving the child's page, opening Scores, and
                  finding the class and subject again by hand.
                */}
                {can(user, 'scores.edit') && currentTerm && (
                  <Button
                    variant="outline"
                    icon={<Table2 size={15} />}
                    onClick={() =>
                      navigate(`/portal/admin/scores?classId=${student.classId}&termId=${currentTerm.id}`)
                    }
                  >
                    {t('Open the score sheet')}
                  </Button>
                )}
              </div>

              <ul className="divide-y divide-[var(--border-hairline)]">
                {takenSubjects.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14.5px] font-semibold text-primary">{row.name}</p>
                      <p className="mt-0.5 text-[12px] text-muted">
                        {row.code}
                        {row.total === null
                          ? ' · no marks entered yet'
                          : ` · ${row.ca1 ?? 0} + ${row.ca2 ?? 0} + ${row.assignment ?? 0} + ${row.exam ?? 0}`}
                      </p>
                    </div>

                    {row.total === null ? (
                      <Badge tone="neutral">{t('Not marked')}</Badge>
                    ) : (
                      <>
                        <span className="tabular text-[15px] font-bold text-primary">{row.total}</span>
                        {row.band && (
                          <Badge
                            tone={
                              row.band.tone === 'fail'
                                ? 'critical'
                                : row.band.tone === 'pass'
                                  ? 'warning'
                                  : row.band.tone === 'credit'
                                    ? 'info'
                                    : 'good'
                            }
                          >
                            {row.band.grade}
                          </Badge>
                        )}
                        {!row.submitted && <Badge tone="neutral">{t('Draft')}</Badge>}
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      {/* --------------------------------------------------------- results */}
      {tab === 'results' && (
        <div className="space-y-6">
          {data.entries.length === 0 && (
            <EmptyState icon={<FileBarChart size={24} />} title={t('No results compiled yet')} />
          )}
          {data.entries.map(({ result }) => (
            <div key={result.id}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-[15px] font-bold text-primary">
                    {result.termName} · {result.sessionName}
                  </h3>
                  <p className="text-[12.5px] text-muted">
                    {t('Average')} {result.average.toFixed(1)}% · {ordinal(result.position)} {t('of')} {result.classSize} {t('· Total')} {result.totalScore}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {/* "held" rather than "pending" — see the same wording on the broadsheet. */}
                  <Badge tone={isLive(result) ? 'good' : 'warning'}>
                    {isHeld(result) ? 'held' : isLive(result) ? 'published' : result.status}
                  </Badge>
                  {/* The family's own PDF, for sending on WhatsApp or printing. */}
                  <ReportCardActions result={result} student={student} />
                </div>
              </div>
              <DataTable rows={result.subjects} columns={subjectColumns} getRowId={(r) => r.subjectId} dense />
            </div>
          ))}
        </div>
      )}

      {/* ------------------------------------------------------ attendance */}
      {tab === 'attendance' && (
        <div className="grid gap-5 lg:grid-cols-[auto_1fr]">
          <Card className="flex items-center justify-center">
            
          </Card>

          <div className="gs-tiles grid gap-4 sm:grid-cols-2">
            <StatTile label={t('Days open')} value={attendance.daysOpen} icon={<CalendarDays size={17} />} />
            <StatTile label={t('Days present')} value={attendance.present} tone="good" icon={<ClipboardCheck size={17} />} />
            <StatTile label={t('Days absent')} value={attendance.absent} tone="critical" icon={<CalendarDays size={17} />} />
            <StatTile label={t('Times late')} value={attendance.late} tone="warning" icon={<CalendarDays size={17} />} />

            {attendance.rate < 85 && (
              <Alert tone="warning" className="sm:col-span-2" title={t('Attendance below the school threshold')}>
                {t('This child has missed enough school to affect their marks. Consider contacting the guardian.')}
              </Alert>
            )}
          </div>
        </div>
      )}

      {tab === 'bio' && (
        <Card>
          <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['Full name', `${student.lastName} ${student.firstName} ${student.middleName ?? ''}`],
              ['Admission number', student.admissionNo],
              ['Date of birth', formatDate(student.dateOfBirth)],
              ['Gender', student.gender],
              ['Class', classLabelFor(student.className, classes)],
              ['Section', student.section],
              ['Stream', student.stream ?? '-'],
              ['House', student.house ?? '-'],
              ['State of origin', student.stateOfOrigin ?? '-'],
              ['Blood group', student.bloodGroup ?? '-'],
              ['Genotype', student.genotype ?? '-'],
              ['Allergies', student.allergies ?? 'None recorded'],
              ['Guardian', student.guardianName],
              ['Guardian phone', guardian?.guardianPhone ? formatPhone(guardian.guardianPhone) : '-'],
              ['Guardian email', guardian?.guardianEmail ?? '-'],
              ['Home address', guardian?.address ?? '-'],
              ['Admitted on', formatDate(student.admittedOn)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-[11px] font-bold uppercase tracking-wide text-muted">{label}</dt>
                <dd className="mt-1 text-[14px] font-semibold text-primary">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      {/* ------------------------------------------------------- documents */}
      {tab === 'documents' && (
        <DocumentsPanel
          studentId={studentId}
          user={user}
          studentName={`${student.lastName} ${student.firstName}`}
        />
      )}

      {/* ---------------------------------------------- correcting the record */}
      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        size="lg"
        title={t('Edit this record')}
        description={t('Corrections are stamped with your name and the time, and a locked record refuses the write.')}
        footer={
          <>
            <Button variant="outline" onClick={() => setEditing(false)} disabled={savingEdit}>
              {t('Cancel')}
            </Button>
            <Button form="edit-student" type="submit" loading={savingEdit}>
              {t('Save changes')}
            </Button>
          </>
        }
      >
        <form id="edit-student" onSubmit={saveRecord} className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Surname')} required>
            <Input name="lastName" required defaultValue={student.lastName} />
          </Field>
          <Field label={t('First name')} required>
            <Input name="firstName" required defaultValue={student.firstName} />
          </Field>
          <Field label={t('Middle name')}>
            <Input name="middleName" defaultValue={student.middleName ?? ''} />
          </Field>
          <Field label={t('Date of birth')}>
            <Input name="dateOfBirth" type="date" defaultValue={student.dateOfBirth ?? ''} />
          </Field>
          <Field label={t('Gender')}>
            <Select name="gender" defaultValue={student.gender}>
              <option>{t('Male')}</option>
              <option>{t('Female')}</option>
            </Select>
          </Field>
          <Field
            label={t('Class')}
            hint={t('Moving a child here moves them on the register and the broadsheet too.')}
          >
            <Select name="classId" defaultValue={student.classId}>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {classLabel(cls)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('House')}>
            <Select name="house" defaultValue={student.house ?? ''}>
              <option value="">{t('Not set')}</option>
              {HOUSES.map((house) => (
                <option key={house}>{house}</option>
              ))}
            </Select>
          </Field>
          <Field label={t('Parent / guardian')}>
            <Input name="guardianName" defaultValue={student.guardianName ?? ''} />
          </Field>
        </form>
      </Modal>
    </>
  );
}

