import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardCopy, Download, Plus, SearchX, Users } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  DataTable,
  Field,
  Input,
  Modal,
  SearchInput,
  Select,
  useToast,
  type Column,
  HintFooter,
} from '@/components/ui';
import { useAsync, useDebounced } from '@/hooks/useAsync';
import { invalidateQuery, qk } from '@/lib/queryCache';
import { exportStudents } from '@/lib/backup';
import { useAuth } from '@/context/AuthContext';
import { createStudent, getUser, listStudentsPage, type FamilyAccountOutcome } from '@/lib/db';
import { isFamilyRole } from '@/lib/roles';
import { useSchool } from '@/context/SchoolContext';
import { ClassPickerBar, type ClassFilter } from '@/components/ClassPicker';
import { formatDate } from '@/lib/format';
import { NIGERIAN_STATES, HOUSES } from '@/lib/constants';
import { FamilyPicker, familyOf, type ChosenFamily } from '@/components/admin/FamilyPicker';
import type { Student } from '@/types';
import { classLabel, classLabelFor } from '@/lib/classLabel';

export default function AdminStudents() {
  const t = useT();

  const navigate = useNavigate();
  const toast = useToast();

  const { classes } = useSchool();
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<ClassFilter>({});
  const [status, setStatus] = useState('active');
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  /*
   * The household this child is joining, when the office picked one.
   *
   * Null means a family typed by hand, which is every first child. Cleared
   * whenever the modal closes so the next admission starts clean — leaving it
   * set is how the third child of one family quietly gets attached to the
   * second family's account.
   */
  const [family, setFamily] = useState<ChosenFamily | null>(null);

  /*
   * Closing the form forgets the household as well as hiding it.
   *
   * Every exit goes through here — Cancel, the backdrop, the close button and
   * a successful admission — because a chosen family left behind is the third
   * child of one household quietly joining another.
   */
  const closeAdd = () => {
    setAddOpen(false);
    setFamily(null);
  };

  /*
   * The child that was just admitted, held only long enough to show the family
   * their password. Cleared the moment the box is closed.
   */
  const [admitted, setAdmitted] = useState<{
    studentName: string;
    admissionNo: string;
    family: FamilyAccountOutcome;
  } | null>(null);

  /*
   * Arriving from Admissions in the menu: open the form straight away, and
   * drop the flag so a refresh does not reopen it over the list.
   */
  const [params, setParams] = useSearchParams();
  const wantedFamily = params.get('family');
  useEffect(() => {
    if (params.get('admit') === null) return;
    setAddOpen(true);
    const next = new URLSearchParams(params);
    next.delete('admit');
    next.delete('family');
    setParams(next, { replace: true });
  }, [params, setParams]);

  /*
   * Arriving from Families → "Admit a sibling", with the household named.
   *
   * The id travels in the URL and the account is read here rather than being
   * handed across in router state, because state does not survive a refresh
   * and a half-filled admission form that has forgotten which family it was
   * for is worse than one that never knew.
   *
   * A failure is deliberately quiet: the form opens with the guardian fields
   * empty, which is the ordinary new-family case, and the office can search
   * for the household in the picker.
   */
  useEffect(() => {
    if (!wantedFamily) return;
    let cancelled = false;
    /* One account by id — not every family in the school to find one. */
    void getUser(wantedFamily)
      .then((parent) => {
        if (!cancelled && parent && isFamilyRole(parent.role)) setFamily(familyOf(parent));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [wantedFamily]);

  const debouncedSearch = useDebounced(search, 200);

  /*
   * One page at a time, from the server.
   *
   * This screen used to read every student in the school and paginate the
   * result in the browser — fine at 900 pupils, 10,000 reads a page view at
   * 10,000. The cursor stack keeps "previous" working without re-reading
   * anything: each page remembers the cursor that produced it.
   */
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [page, setPage] = useState(0);

  // Any change to the filters starts the paging over.
  useEffect(() => {
    setCursors([undefined]);
    setPage(0);
  }, [classFilter.classId, classFilter.section, status, debouncedSearch]);

  const { data: result, loading, reload } = useAsync(
    () =>
      listStudentsPage({
        classId: classFilter.classId,
        status: (status || undefined) as Student['status'] | undefined,
        search: debouncedSearch || undefined,
        cursor: cursors[page],
      }),
    /*
     * `cursors[page]` — a string — rather than `cursors`, the array.
     *
     * The reset effect above builds a fresh `[undefined]` on mount whose
     * identity differs from the initial state, so depending on the array itself
     * meant every mount and every filter change fired the query twice and
     * flashed the loader twice. The cursor is what the query actually reads.
     */
    [classFilter.classId, status, debouncedSearch, page, cursors[page]],
    /* Keyed on the whole filter: without it a class or status change left the
       previous filter's page of children on screen, and the Next/Previous
       buttons were driven by the wrong page's `hasMore`. */
    { cache: qk.students(classFilter.classId ?? '', status, debouncedSearch, page) },
  );

  const rows = result?.items ?? [];

  const nextPage = () => {
    if (!result?.hasMore) return;
    setCursors((current) => {
      const next = current.slice(0, page + 1);
      next.push(result.cursor);
      return next;
    });
    setPage((p) => p + 1);
  };

  const columns: Column<Student>[] = [
    {
      key: 'student',
      header: 'Student',
      sortValue: (row) => `${row.lastName} ${row.firstName}`,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar name={`${row.firstName} ${row.lastName}`} src={row.photoURL} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-bold text-primary">
              {row.lastName} {row.firstName}
            </p>
            <p className="truncate font-mono text-[11.5px] text-muted">{row.admissionNo}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'class',
      header: 'Class',
      sortValue: (row) => row.className,
      cell: (row) => (
        <div>
          <p className="text-[13px] font-semibold text-primary">
            {classLabelFor(row.className, classes)}
          </p>
          <p className="text-[11.5px] text-muted">{row.stream ?? row.section}</p>
        </div>
      ),
    },
    {
      key: 'gender',
      header: 'Gender',
      hideOnMobile: true,
      sortValue: (row) => row.gender,
      cell: (row) => <span className="text-[13px]">{row.gender}</span>,
    },
    {
      key: 'house',
      header: 'House',
      hideOnMobile: true,
      cell: (row) => (
        <Badge
          tone={
            row.house === 'Red' ? 'critical'
            : row.house === 'Blue' ? 'info'
            : row.house === 'Green' ? 'good'
            : 'warning'
          }
        >
          {row.house}
        </Badge>
      ),
    },
    {
      key: 'guardian',
      header: 'Parent / guardian',
      hideOnMobile: true,
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-[13px] text-primary">{row.guardianName}</p>
        </div>
      ),
    },
    {
      key: 'admitted',
      header: 'Admitted',
      align: 'right',
      hideOnMobile: true,
      sortValue: (row) => row.admittedOn,
      cell: (row) => <span className="text-[12.5px] text-muted">{formatDate(row.admittedOn)}</span>,
    },
  ];

  // The export is the whole roll, not the page on screen — reading everything
  // is exactly what an export is for, and the only place it is still correct.
  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    try {
      await exportStudents();
      toast.success(t('Export ready'));
    } catch (error) {
      toast.error(t('Export failed'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const handleAdd = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? '').trim();

    setSaving(true);
    try {
      const student = await createStudent(
        {
          firstName: text('firstName'),
          lastName: text('lastName'),
          middleName: text('middleName') || undefined,
          gender: text('gender') === 'Female' ? 'Female' : 'Male',
          dateOfBirth: text('dateOfBirth'),
          classId: text('classId'),
          house: (text('house') || undefined) as Student['house'],
          stateOfOrigin: text('stateOfOrigin') || undefined,
          guardianName: text('guardianName'),
          guardianPhone: text('guardianPhone'),
          guardianEmail: text('guardianEmail') || undefined,
          address: text('address') || undefined,
        },
        user,
      );
      closeAdd();
      /*
       * The toast says the child is on the roll; the box that follows says
       * what happened to the family's sign-in. Two messages because they are
       * two facts, and the second one has a password in it that has to be
       * read before it is gone.
       */
      toast.success(t('Admitted'), `${student.lastName} ${student.firstName} · ${student.admissionNo}`);
      setAdmitted({
        studentName: `${student.firstName} ${student.lastName}`,
        admissionNo: student.admissionNo,
        family: student.family,
      });
      /*
       * Forget every cached roster page and every cached dashboard, so opening
       * the list or going home shows the new child at once rather than the
       * copy from before the admission. `reload()` refreshes THIS screen; this
       * covers the others the office might open next.
       */
      invalidateQuery('students|');
      invalidateQuery('home|');
      /* The picker shows how many children each household has; this one just
         gained one. */
      invalidateQuery('families|');
      reload();
    } catch (error) {
      toast.error(t('Could not admit'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title={t('Students')}

        actions={
          <>
            <Button variant="outline" icon={<Download size={16} />} onClick={exportCsv} loading={exporting}>
              {t('Export CSV')}
            </Button>
            <Button icon={<Plus size={16} />} onClick={() => setAddOpen(true)}>
              {t('Admit student')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex flex-wrap gap-3">
            <div className="min-w-[220px] flex-1">
              <SearchInput value={search} onChange={setSearch} placeholder={t('Search name or admission number…')} />
            </div>
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-auto min-w-[130px]"
              aria-label={t('Status')}
            >
              <option value="active">{t('Active')}</option>
              <option value="graduated">{t('Graduated')}</option>
              <option value="withdrawn">{t('Withdrawn')}</option>
              <option value="">{t('Any status')}</option>
            </Select>
          </div>

          <ClassPickerBar
            classes={classes}
            value={classFilter}
            onChange={setClassFilter}
            allowAll
            showCounts
            label={null}
          />
        </div>
      </PageHeader>

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(row) => row.id}
        loading={loading}
        onRowClick={(row) => navigate(`/portal/admin/students/${row.id}`)}
        emptyIcon={search ? <SearchX size={24} /> : <Users size={24} />}
        emptyTitle={search ? 'Nobody matches that search' : 'No students on this filter'}
        emptyDescription={
          search
            ? 'Names match from the beginning. Try a surname, or an admission number.'
            : 'Adjust the class or status filter above.'
        }
        footer={
          (page > 0 || result?.hasMore) && (
            <div className="flex items-center justify-between gap-3 px-1">
              <span className="text-[12.5px] text-muted">{t('Page')} {page + 1}</span>
              <span className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  {t('Previous')}
                </Button>
                <Button variant="outline" size="sm" disabled={!result?.hasMore} onClick={nextPage}>
                  {t('Next')}
                </Button>
              </span>
            </div>
          )
        }
      />

      {/* ------------------------------------------------------- admit modal */}
      <Modal
        open={addOpen}
        onClose={closeAdd}
        title={t('Admit a new student')}

        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={closeAdd}>
              {t('Cancel')}
            </Button>
            <Button form="admit-form" type="submit" loading={saving}>
              {t('Admit student')}
            </Button>
          </>
        }
      >
        <form id="admit-form" onSubmit={handleAdd} className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Surname')} required>
            <Input name="lastName" required placeholder={t('Eze')} />
          </Field>
          <Field label={t('First name')} required>
            <Input name="firstName" required placeholder={t('Ifunanya')} />
          </Field>
          <Field label={t('Middle name')}>
            <Input name="middleName" placeholder={t('Chukwuemeka')} />
          </Field>
          <Field label={t('Date of birth')} required>
            <Input name="dateOfBirth" type="date" required />
          </Field>
          <Field label={t('Gender')} required>
            <Select name="gender" required defaultValue="Male">
              <option>{t('Male')}</option>
              <option>{t('Female')}</option>
            </Select>
          </Field>
          <Field label={t('Class')} required>
            <Select name="classId" required defaultValue="">
              <option value="" disabled>
                {t('Choose a class')}
              </option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {classLabel(cls)} · {cls.studentCount}/{cls.capacity}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('House')}>
            <Select name="house" defaultValue="Green">
              {HOUSES.map((house) => (
                <option key={house}>{house}</option>
              ))}
            </Select>
          </Field>
          <Field label={t('State of origin')}>
            <Select name="stateOfOrigin" defaultValue="Lagos">
              {NIGERIAN_STATES.map((state) => (
                <option key={state}>{state}</option>
              ))}
            </Select>
          </Field>

          <div className="sm:col-span-2 border-t border-hairline pt-4">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted">{t('Parent / guardian')}</p>
            {/*
              This is not just a contact record. The email here becomes the
              family's sign-in, made the moment the child is admitted — and if
              this guardian already has one, this child joins it rather than
              starting a second. See `ensureFamilyAccount`.
            */}
            <HintFooter>
              {t('The email address becomes their sign-in. If they already have one for another child, this child is added to it and no second account is made.')}
            </HintFooter>

            {/*
              The sibling case, first, because it is the one that used to go
              wrong. Picking a family fills the four fields below from the
              account and locks them, so the address that reaches
              `ensureFamilyAccount` is exactly the one the household already
              signs in with rather than a near-miss typed from memory.
            */}
            <div className="mb-4">
              <p className="mb-1.5 text-[12.5px] font-semibold text-secondary">
                {t('Is this child&rsquo;s family already at the school?')}
              </p>
              <FamilyPicker chosen={family} onChoose={setFamily} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Full name')} required>
                <Input
                  name="guardianName"
                  required
                  placeholder={t('Mr. Chukwuma Eze')}
                  /*
                   * `key` on every one of these four.
                   *
                   * They are uncontrolled inputs, so React keeps whatever was
                   * typed when `defaultValue` changes. Without the key, picking
                   * a family after typing a name by hand leaves the typed name
                   * on screen and sends it — the office sees the household they
                   * chose and the form submits somebody else. Changing the key
                   * remounts the field, which is what makes the new default
                   * take.
                   */
                  key={`name-${family?.id ?? 'new'}`}
                  defaultValue={family?.name ?? ''}
                  readOnly={Boolean(family)}
                />
              </Field>
              <Field label={t('Phone number')} required>
                <Input
                  name="guardianPhone"
                  type="tel"
                  required
                  placeholder="0802 345 6789"
                  key={`phone-${family?.id ?? 'new'}`}
                  defaultValue={family?.phone ?? ''}
                  readOnly={Boolean(family)}
                />
              </Field>
              <Field
                label={t('Email address')}
                hint={
                  family
                    ? 'The sign-in this household already uses.'
                    : 'Leave it empty and no account is made.'
                }
              >
                <Input
                  name="guardianEmail"
                  type="email"
                  placeholder="parent@example.com"
                  key={`email-${family?.id ?? 'new'}`}
                  defaultValue={family?.email ?? ''}
                  readOnly={Boolean(family)}
                />
              </Field>
              <Field label={t('Home address')}>
                <Input
                  name="address"
                  placeholder={t('27 Adeniyi Jones Avenue, Ikeja')}
                  key={`address-${family?.id ?? 'new'}`}
                  defaultValue={family?.address ?? ''}
                  readOnly={Boolean(family)}
                />
              </Field>
            </div>
          </div>
        </form>
      </Modal>

      {/* ------------------------------------ the family's password, once */}
      <Modal
        open={Boolean(admitted)}
        onClose={() => setAdmitted(null)}
        title={admitted ? `${admitted.studentName} is admitted` : ''}
        description={admitted?.admissionNo}
      >
        {admitted && <FamilyHandover outcome={admitted.family} onDone={() => setAdmitted(null)} />}
      </Modal>
    </>
  );
}

/* ------------------------------------------------- the handover, or not */

/**
 * What to tell the office the instant a child is admitted.
 *
 * Three shapes, because there are three honest answers, and the wrong thing to
 * do with the two that are not "here is a password" is to say nothing. An
 * office that is never told the account was skipped will assume every family
 * can sign in, and find out in the week results are published.
 *
 * The password is shown exactly once. It is not stored anywhere — storing it
 * so it could be shown again would mean the school holding every parent's
 * password in a collection somebody eventually exports.
 */
function FamilyHandover({
  outcome,
  onDone,
}: {
  outcome: FamilyAccountOutcome;
  onDone: () => void;
}) {
  const t = useT();
  const toast = useToast();

  if (outcome.status === 'skipped') {
    return (
      <div className="space-y-4">
        <Alert tone="warning" title={t('No sign-in was created')}>
          {outcome.reason}
        </Alert>
        <Button variant="outline" onClick={onDone} full>
          {t('Close')}
        </Button>
      </div>
    );
  }

  if (outcome.status === 'linked') {
    return (
      <div className="space-y-4">
        <Alert tone="good" title={t('Added to the family\'s existing account')}>
          {outcome.name ? `${outcome.name} ` : ''}already signs in with <strong>{outcome.email}</strong>{t('. This child now shows up there alongside their brothers and sisters — there is no new password to hand over.')}
        </Alert>
        <Button onClick={onDone} full>
          {t('Done')}
        </Button>
      </div>
    );
  }

  const slip = `${outcome.name}\nSign in: ${outcome.email}\nPassword: ${outcome.password}`;

  return (
    <div className="space-y-4">
      <HintFooter>
        {t('A Parent/Guardian account was created. Write this down and hand it over before you close this box — the password is not kept anywhere and cannot be shown again.')}
      </HintFooter>

      <div className="rounded-2xl border border-hairline bg-[var(--surface-sunken)] p-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('Sign in')}</p>
        <p className="mt-1 break-all font-mono text-[15px] text-primary">{outcome.email}</p>
        <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('Password')}</p>
        <p className="mt-1 font-mono text-[19px] font-bold tracking-[0.06em] text-primary">
          {outcome.password}
        </p>
      </div>

      {/*
        The account exists and the password above is real; something after it
        did not land. Shown alongside rather than instead of the credentials —
        hiding them would leave a live login nobody at the school knows about.
      */}
      {outcome.warning && (
        <Alert tone="warning" title={t('One thing still to do')}>
          {outcome.warning}
        </Alert>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          icon={<ClipboardCopy size={16} />}
          onClick={() => {
            navigator.clipboard
              ?.writeText(slip)
              .then(() => toast.success(t('Copied')))
              .catch(() => toast.error(t('Could not copy'), t('Write it down instead.')));
          }}
        >
          {t('Copy')}
        </Button>
        <Button onClick={onDone}>{t('I have written it down')}</Button>
      </div>
    </div>
  );
}
