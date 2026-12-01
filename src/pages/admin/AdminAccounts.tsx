/**
 * Onboarding — where logins are made.
 *
 * Before this screen existed, adding a teacher meant opening the Firebase
 * console, creating an auth user, copying its uid, starting a document in the
 * `users` collection with that exact id, and typing five fields by hand without
 * a typo. Every school would have got one of them wrong, and the symptom — the
 * portal accepting a password and then signing the person straight back out —
 * gives no hint what the cause was.
 *
 * It is deliberately about *logins*, not about people. A child's record lives
 * under Students and is created when they are admitted; this page gives them a
 * way in. Keeping the two apart is what stops a school ending up with a student
 * who has an account and no marks, or marks and no account, and nobody sure
 * which list is the real one.
 *
 * The password is shown once, in full, on purpose. A Nigerian school office
 * hands out an initial password on paper; a reset link to an inbox the parent
 * checks twice a year is not a workflow, it is a wall.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ClipboardCopy,
  Download,
  GraduationCap,
  KeyRound,
  RefreshCw,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  SegmentedControl,
  useToast,
  HintFooter,
} from '@/components/ui';
import { useAsync, useDebounced } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import {
  convertFamilyAccounts,
  ensureFamilyAccount,
  getGuardian,
  listLegacyFamilyAccounts,
  listStudentsPage,
  listUsers,
} from '@/lib/db';
import { createAccount, suggestPassword } from '@/lib/accounts';
import { saveFile } from '@/lib/download';
import { cn } from '@/lib/cn';
import type { Role, Student, UserProfile } from '@/types';
import { classLabelFor } from '@/lib/classLabel';

/* ------------------------------------------------------------------ kinds */

/**
 * Three kinds where there were four.
 *
 * `Parent` and `Student` were separate tabs producing separate logins, so a
 * family with three children at the school walked away with four passwords.
 * They are one tab now, and one account, holding as many children as the
 * office ticks.
 *
 * Most of the time this tab is not used at all: admitting a child on the
 * Students screen creates the family's account by itself from the guardian
 * details on the admission form, and a second child under the same email joins
 * the account that already exists. This is here for the cases that does not
 * cover — a grandmother who collects one of the children, a father who wants
 * his own sign-in, a family whose email was wrong at admission.
 */
type Kind = 'teacher' | 'family' | 'admin';

const KINDS: {
  value: Kind;
  label: string;
  role: Role;
  icon: typeof Users;
}[] = [
  {
    value: 'teacher',
    label: 'Teacher',
    role: 'teacher',
    icon: GraduationCap,
  },
  {
    value: 'family',
    label: 'Parent / Guardian',
    role: 'pg',
    icon: Users,
  },
  {
    value: 'admin',
    label: 'Administrator',
    role: 'admin',
    icon: UserCog,
  },
];

/* ------------------------------------------------- the handover credentials */

/**
 * What the office writes down and hands over.
 *
 * Shown once and never retrievable. The alternative — storing it so it can be
 * shown again — would mean the school holding every parent's password in a
 * collection somebody will eventually export.
 */
function Handover({
  email,
  password,
  name,
  onDone,
}: {
  email: string;
  password: string;
  name: string;
  onDone: () => void;
}) {
  const t = useT();
  const [copied, setCopied] = useState<'none' | 'all'>('none');

  /**
   * The handover slip as a PDF.
   *
   * Small enough to build inline: four lines and a heading. jsPDF is loaded
   * only when somebody actually asks for the file, so the onboarding screen
   * does not carry 400 kB it usually never uses.
   */
  const savePdf = async () => {
    // jsPDF alone is the heavy one and the only thing worth deferring;
    // `saveFile` is already in the main chunk via the report card.
    const { jsPDF } = await import('jspdf');

    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    doc.setFont('times', 'bold');
    doc.setFontSize(15);
    doc.text('Portal sign-in details', 20, 28);

    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    doc.text(name, 20, 40);

    const rows: [string, string][] = [
      ['Portal', `${window.location.origin}/login`],
      ['Email', email],
      ['Password', password],
    ];
    rows.forEach(([label, value], index) => {
      const y = 52 + index * 9;
      doc.setFont('times', 'bold');
      doc.text(`${label}:`, 20, y);
      doc.setFont(label === 'Password' ? 'courier' : 'times', 'normal');
      doc.text(value, 48, y);
    });

    doc.setFont('times', 'italic');
    doc.setFontSize(9.5);
    doc.text(
      'Please change this password after signing in for the first time.',
      20,
      52 + rows.length * 9 + 6,
    );

    await saveFile(`sign-in-${name.replace(/[^a-z0-9]+/gi, '-')}.pdf`, doc.output('blob'));
  };

  const block = `${name}\nPortal: ${window.location.origin}/login\nEmail: ${email}\nPassword: ${password}`;

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(block);
      setCopied('all');
      window.setTimeout(() => setCopied('none'), 2200);
    } catch {
      /* clipboard blocked — it is all on screen anyway */
    }
  };

  return (
    <Card>
      <CardHeader
        icon={<KeyRound size={17} />}
        title={`${name} can now sign in`}

      />

      <dl className="overflow-hidden rounded-xl border border-hairline">
        {[
          ['Portal', `${window.location.origin}/login`],
          ['Email', email],
          ['Password', password],
        ].map(([label, value], i) => (
          <div
            key={label}
            className={cn('flex flex-wrap items-baseline gap-2 px-4 py-3', i > 0 && 'border-t border-hairline')}
          >
            <dt className="w-24 shrink-0 text-[11.5px] font-bold uppercase tracking-wide text-muted">{label}</dt>
            <dd
              className={cn(
                'min-w-0 flex-1 break-all text-[14px] text-primary',
                label === 'Password' && 'font-mono text-[16px] font-bold tracking-[0.06em]',
              )}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="outline"
          icon={copied === 'all' ? <Check size={15} /> : <ClipboardCopy size={15} />}
          onClick={copyAll}
        >
          {copied === 'all' ? 'Copied' : 'Copy all four lines'}
        </Button>
        {/*
          A file, not a print dialog. The office hands these details over on
          paper or over WhatsApp; a PDF does both and the print dialog did
          neither well on a phone.
        */}
        <Button variant="outline" icon={<Download size={15} />} onClick={savePdf}>
          {t('Save PDF')}
        </Button>
        <Button icon={<UserPlus size={15} />} onClick={onDone}>
          {t('Add another')}
        </Button>
      </div>

    </Card>
  );
}

/* ---------------------------------------------------- multi-select of chips */

/*
 * Chips, optionally under a heading.
 *
 * Grouping is not decoration here. This screen offered every year group in the
 * bundled list — fourteen levels, and thirty-eight class chips for the form
 * teacher field — in one undifferentiated grid, so onboarding a nursery
 * teacher meant scrolling past SSS 3 to reach the submit button. Under a
 * heading per section, a school sees only its own sections and finds the row
 * it wants without reading the others.
 */
interface ChipOption {
  id: string;
  label: string;
  hint?: string;
  group?: string;
}

function ChipPicker({
  options,
  value,
  onChange,
  emptyHint,
}: {
  options: ChipOption[];
  value: string[];
  onChange: (next: string[]) => void;
  emptyHint?: string;
}) {
  if (!options.length) {
    return <p className="text-[13px] text-muted">{emptyHint ?? 'Nothing to choose from yet.'}</p>;
  }

  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  const groups = [...new Set(options.map((o) => o.group).filter(Boolean))] as string[];
  if (groups.length > 1) {
    return (
      <div className="space-y-3">
        {groups.map((group) => (
          <div key={group}>
            <p className="mb-1.5 text-[11px] font-semibold text-muted">{group}</p>
            <ChipPicker
              options={options.filter((o) => o.group === group).map(({ group: _g, ...rest }) => rest)}
              value={value}
              onChange={onChange}
            />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-1.5">
      {options.map((option) => {
        const active = value.includes(option.id);
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => toggle(option.id)}
            aria-pressed={active}
            className={cn(
              'flex min-h-10 items-center gap-1.5 rounded-xl border px-3 text-left text-[13px] font-semibold transition-colors',
              active
                ? 'border-brand-900 bg-brand-900 text-white dark:border-brand-500 dark:bg-brand-500 dark:text-brand-950'
                : 'border-hairline text-secondary hover:bg-[var(--surface-sunken)] hover:text-primary',
            )}
          >
            {active && <Check size={12} strokeWidth={3} className="shrink-0" />}
            <span className="min-w-0 truncate">
              {option.label}
              {option.hint && (
                <span className={cn('ml-1 font-medium', active ? 'opacity-70' : 'text-muted')}>{option.hint}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* --------------------------------------------------- the one-time cleanup */

/**
 * The card that finishes the parent/student merge for a school.
 *
 * It draws nothing at all once there is nothing left to convert, which is the
 * normal state and will be the permanent one. A migration notice that stays on
 * the screen forever is a migration notice nobody reads.
 *
 * Why a button rather than something automatic: converting rewrites `users`
 * documents and `students.parentIds`, and doing that silently to a school's
 * live data the first time an administrator happens to open a page is not a
 * thing to do without being asked. It is also idempotent, so pressing it twice
 * costs a query and changes nothing.
 */
function ConvertOldAccounts({ actor, onDone }: { actor: UserProfile; onDone: () => void }) {
  const t = useT();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const { data, loading, reload } = useAsync(
    () => listLegacyFamilyAccounts(),
    [],
    { handleError: true },
  );

  const rows = data ?? [];
  if (loading || rows.length === 0) return null;

  const run = async () => {
    setBusy(true);
    try {
      const outcome = await convertFamilyAccounts(actor);
      if (outcome.failed.length) {
        toast.warning(
          `${outcome.converted} converted, ${outcome.failed.length} could not be`,
          outcome.failed.map((f) => `${f.name}: ${f.reason}`).join(' · '),
        );
      } else {
        toast.success(
          `${outcome.converted} account${outcome.converted === 1 ? '' : 's'} converted`,
          t('Everyone keeps their password, their children and their results.'),
        );
      }
      reload();
      onDone();
    } catch (err) {
      toast.error(t('Could not convert them'), err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const students = rows.filter((r) => (r as { role?: string }).role === 'student').length;
  const parents = rows.length - students;

  return (
    <Card className="mb-6 border-brand-700/30 bg-brand-50/40 dark:border-brand-500/25 dark:bg-brand-500/10">
      <CardHeader
        icon={<RefreshCw size={17} />}
        title={t('Older accounts to tidy up')}
        subtitle={t('Parent and student logins made before the two became one account.')}
      />
      <p className="text-[13.5px] leading-relaxed text-secondary">
        {t('There')} {rows.length === 1 ? 'is' : 'are'} <strong className="text-primary">{rows.length}</strong>{' '}
        {rows.length === 1 ? 'account' : 'accounts'} still on the old shape
        {parents > 0 && students > 0
          ? ` — ${parents} parent${parents === 1 ? '' : 's'} and ${students} student${students === 1 ? '' : 's'}`
          : ''}
        {t('. They work exactly as they do today; converting them simply puts them on the single Parent/Guardian account the rest of the school now uses.')}
      </p>
      <HintFooter label={t('What happens to the old logins?')}>
        {t('Nothing is deleted and no password changes. A child who had their own login keeps signing in with it — it just stops being a separate kind of account, and their record is attached to it properly instead of by a field nothing else reads.')}
      </HintFooter>
      <Button className="mt-4" onClick={() => void run()} loading={busy} icon={<Check size={16} />}>
        {t('Convert')} {rows.length === 1 ? 'it' : 'them all'}
      </Button>
    </Card>
  );
}

/* ------------------------------------------------------------------- page */

export default function AdminAccounts() {
  const t = useT();

  const { user } = useAuth();
  const { classes, subjects } = useSchool();
  const toast = useToast();

  const [kind, setKind] = useState<Kind>('teacher');
  const [password, setPassword] = useState(() => suggestPassword());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ email: string; password: string; name: string } | null>(null);

  // Teacher allocation
  const [subjectIds, setSubjectIds] = useState<string[]>([]);
  const [levels, setLevels] = useState<string[]>([]);

  /*
   * ONE CHILD, FOUND BY NAME. NOT A TICK-LIST OF THE WHOLE SCHOOL.
   *
   * This was a multi-select over every pupil, and it asked the wrong question.
   * An office creating a login for Ifunanya's mother does not want to be shown
   * six hundred other children and asked which ones belong to her — at a school
   * of any size that list is unreadable, and the answer is already on Ifunanya's
   * own record, where it was typed on the admission form.
   *
   * So: find the child, and the guardian's details come with them. Siblings
   * need no ticking at all — `ensureFamilyAccount` merges on the email address,
   * so the second child's form finds the first child's account and joins it.
   * One login per family, arrived at without anybody being asked to assemble
   * the family by hand.
   */
  const [child, setChild] = useState<Student | null>(null);
  const [studentSearch, setStudentSearch] = useState('');

  /*
   * The student list is searched at the server, not fetched whole.
   *
   * This used to call `listStudents()`, which reads every child on the roll —
   * three hundred documents to fill a search box on a screen most of whose
   * visitors are creating a teacher and never touch it. `listStudentsPage`
   * returns twenty-five matches for what was actually typed.
   *
   * `debouncedSearch` keeps a keystroke from becoming a query.
   */
  const debouncedSearch = useDebounced(studentSearch, 300);
  const needsStudents = kind === 'family';

  const { data, loading } = useAsync(
    async () => {
      const [page, teachers] = await Promise.all([
        needsStudents
          ? listStudentsPage({ search: debouncedSearch.trim() || undefined, limit: 25 })
          : Promise.resolve({ items: [] as Student[], hasMore: false }),
        listUsers('teacher'),
      ]);
      return { students: page.items, teachers };
    },
    [needsStudents, debouncedSearch],
  );

  /*
   * The guardian, read off the child's admission record.
   *
   * `guardianName` is stored as one string because that is how it is written
   * on an admission form — "Mrs. Chinelo Okafor". Split it back into title,
   * first and surname so the office is confirming what is already known rather
   * than typing it a second time and introducing a second spelling of the same
   * person. Everything stays editable: the record may be out of date, and the
   * person at the desk can see the parent.
   */
  /*
   * Phone and email are NOT on the student record — they live in
   * `guardians/{studentId}`, deliberately, so that a teacher who must be able
   * to read every child they teach cannot read any parent's contact details.
   * So the contact card is fetched once a child is chosen; the name comes from
   * the student record, which teachers may read anyway.
   */
  const { data: contact } = useAsync(
    async () => (child ? getGuardian(child.id) : null),
    [child?.id],
  );

  const guardian = useMemo(() => {
    const parts = (child?.guardianName ?? '').trim().split(/\s+/).filter(Boolean);
    const title = parts[0] && /^(mr|mrs|miss|ms|dr|prof|chief|engr|barr|rev|pastor)\.?$/i.test(parts[0])
      ? parts.shift()!
      : '';
    return {
      title,
      firstName: parts[0] ?? '',
      lastName: parts.slice(1).join(' '),
      phone: contact?.guardianPhone ?? '',
      email: contact?.guardianEmail ?? '',
      address: contact?.address ?? '',
    };
  }, [child, contact]);

  const current = KINDS.find((k) => k.value === kind)!;

  /** Year groups this school actually has, newest section last. */
  const schoolLevels = useMemo(() => {
    const seen = new Map<string, string>();
    for (const cls of classes) if (!seen.has(cls.level)) seen.set(cls.level, cls.section);
    return [...seen].map(([level, section]) => ({ id: level, label: level, group: section }));
  }, [classes]);

  const teachingClassIds = useMemo(
    () => classes.filter((c) => levels.includes(c.level)).map((c) => c.id),
    [classes, levels],
  );

  // Already filtered and limited by the query above; only the order is ours.
  const students = useMemo(
    () =>
      [...(data?.students ?? [])].sort(
        (a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName),
      ),
    [data],
  );

  const reset = () => {
    setMade(null);
    setPassword(suggestPassword());
    setSubjectIds([]);
    setLevels([]);
    setChild(null);
    setStudentSearch('');
    setError(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;

    const form = new FormData(event.currentTarget);
    const firstName = String(form.get('firstName') ?? '').trim();
    const lastName = String(form.get('lastName') ?? '').trim();
    const email = String(form.get('email') ?? '').trim();

    if (kind === 'family' && !child) {
      setError('Find the child this account is for. Their guardian’s details come from their record.');
      return;
    }

    setBusy(true);
    setError(null);

    try {
      /*
       * A family account goes through `ensureFamilyAccount`, not `createAccount`.
       *
       * That is the function admission already uses, and it is the one that
       * knows what to do when the email is not new: the second child under
       * mummy@example.com joins the account the first child made instead of
       * failing with "that email is already in use", which is what this screen
       * used to do and what forced offices into inventing a second address for
       * the same parent. It also writes `students.parentIds` — the record the
       * security rules actually read — rather than trusting the account's own
       * list, so nobody can grant themselves a child by editing their profile.
       */
      if (kind === 'family' && child) {
        const outcome = await ensureFamilyAccount(
          child,
          {
            guardianName: `${form.get('title') ? `${String(form.get('title')).trim()} ` : ''}${firstName} ${lastName}`.trim(),
            guardianPhone: String(form.get('phone') ?? '').trim() || undefined,
            guardianEmail: email,
            address: String(form.get('address') ?? '').trim() || undefined,
          },
          user,
        );

        if (outcome.status === 'skipped') {
          setError(outcome.reason ?? 'That account could not be created.');
          setBusy(false);
          return;
        }

        if (outcome.status === 'linked') {
          // Nothing to hand over: the password already exists and this office
          // is not being shown it again. Say plainly what happened instead of
          // presenting a slip with a password that will not work.
          toast.success(
            t('Joined an existing family account'),
            `${child.firstName} now appears on the sign-in already used by ${outcome.email}.`,
          );
          reset();
          return;
        }

        setMade({
          email: outcome.email ?? email.toLowerCase(),
          password: outcome.password ?? password,
          name: outcome.name ?? `${firstName} ${lastName}`.trim(),
        });
        toast.success(
          t('Family account created'),
          t('Hand over the password before you leave this screen. It is not kept anywhere.'),
        );
        setBusy(false);
        return;
      }

      // Staff only from here: the family branch returned above.
      await createAccount({
        email,
        password,
        role: current.role,
        firstName,
        lastName,
        title: String(form.get('title') ?? '').trim() || undefined,
        phone: String(form.get('phone') ?? '').trim() || undefined,
        ...(kind === 'teacher'
          ? {
              staffId: String(form.get('staffId') ?? '').trim() || undefined,
              qualification: String(form.get('qualification') ?? '').trim() || undefined,
              department: String(form.get('department') ?? '').trim() || undefined,
              subjectIds,
              levels,
              teachingClassIds,
            }
          : {}),
      });

      setMade({ email: email.toLowerCase(), password, name: `${firstName} ${lastName}`.trim() });
      toast.success(
        `${current.label} account created`,
        t('Hand over the password before you leave this screen. It is not kept anywhere.'),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create that account.');
    } finally {
      setBusy(false);
    }
  };

  /* ------------------------------------------------------------- render */

  if (made) {
    return (
      <>
        <PageHeader
          title={t('Onboarding')}

        />

        {/* The question this screen kept being asked. Admitting is one form, and
            it lives on the Students screen; this is the shortcut to it. */}
        <Alert tone="info" className="mb-4" title={t('Admitting a new child?')}>
          {t('Admit them on the')}{' '}
          <Link to="../students?admit=1" className="font-bold underline">
            {t('Students screen')}
          </Link>
          {t('. One form takes the child and the family together, and makes the family’s sign-in as it saves. This screen is for handing that sign-in over, and for teachers.')}
        </Alert>
        <div className="mx-auto max-w-xl">
          <Handover {...made} onDone={reset} />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t('Onboarding')}

      />

      {user && <ConvertOldAccounts actor={user} onDone={() => setStudentSearch((s) => s)} />}

      <div className="mb-6 -mx-1 overflow-x-auto px-1">
        <SegmentedControl
          options={KINDS.map((k) => ({ value: k.value, label: k.label, icon: <k.icon size={14} /> }))}
          value={kind}
          onChange={(next) => {
            setKind(next);
            setError(null);
          }}
        />
      </div>

      {/*
        `key` on the child, so choosing one re-mounts the fields and the
        prefilled guardian details below actually change. Without it React
        keeps the first child's values in the DOM and the office silently
        creates an account in the wrong parent's name.
      */}
      <form
        key={`${kind}:${child?.id ?? ''}:${contact?.id ?? ''}`}
        onSubmit={submit}
        className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start"
      >
        <div className="space-y-5">
          <Card>
            <CardHeader icon={<UserPlus size={17} />} title={t('Who they are')} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Title')}>
                <Input name="title" placeholder={t('Mrs.')} autoComplete="off" defaultValue={guardian.title} />
              </Field>
              <Field label={t('Phone number')}>
                <Input name="phone" type="tel" placeholder="0803 000 0000" autoComplete="off" defaultValue={guardian.phone} />
              </Field>
              <Field label={t('First name')} required>
                <Input name="firstName" required autoComplete="off" defaultValue={guardian.firstName} />
              </Field>
              <Field label={t('Surname')} required>
                <Input name="lastName" required autoComplete="off" defaultValue={guardian.lastName} />
              </Field>
              <Field
                label={t('Email address')}
                required
                className="sm:col-span-2"

              >
                <Input
                  name="email"
                  type="email"
                  required
                  autoComplete="off"
                  placeholder="name@example.com"
                  defaultValue={guardian.email}
                />
              </Field>
            </div>
          </Card>

          {kind === 'teacher' && (
            <Card>
              <CardHeader
                icon={<GraduationCap size={17} />}
                title={t('What they teach')}

              />
              <div className="space-y-5">
                <div>
                  <p className="mb-2 text-[11.5px] font-bold uppercase tracking-[0.1em] text-muted">{t('Subjects')}</p>
                  <ChipPicker
                    options={subjects.map((s) => ({ id: s.id, label: s.name }))}
                    value={subjectIds}
                    onChange={setSubjectIds}
                    emptyHint={loading ? 'Loading subjects…' : 'No subjects yet.'}
                  />
                </div>

                <div>
                  <p className="mb-2 text-[11.5px] font-bold uppercase tracking-[0.1em] text-muted">{t('Year groups')}</p>
                  {/*
                    The school's own levels, taken from its classes — not the
                    bundled fourteen from `CLASS_LEVELS`, which offered JSS and
                    SSS to a nursery-and-primary school and made this the
                    longest field on the form.
                  */}
                  <ChipPicker
                    options={schoolLevels}
                    value={levels}
                    onChange={setLevels}
                    emptyHint={loading ? 'Loading…' : 'No classes yet. Add them under Classes first.'}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label={t('Staff ID')}>
                    <Input name="staffId" placeholder="GS/TCH/014" autoComplete="off" />
                  </Field>
                  <Field label={t('Department')}>
                    <Input name="department" placeholder={t('Mathematics')} autoComplete="off" />
                  </Field>
                  <Field label={t('Qualification')}>
                    <Input name="qualification" placeholder={t('B.Ed Mathematics')} autoComplete="off" />
                  </Field>
                </div>
              </div>
            </Card>
          )}

          {kind === 'family' && (
            <Card>
              <CardHeader
                icon={<Users size={17} />}
                title={t('Which child is this for?')}
                subtitle={t('Find the child. Their guardian’s details come from the admission form, and a sibling on the same email joins the same sign-in automatically.')}
              />
              <div className="space-y-4">
                {child ? (
                  /*
                   * Chosen, and shown as one line rather than a ticked chip in
                   * a field of six hundred. The office can see exactly who this
                   * account will belong to before they create it.
                   */
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-brand-300 bg-brand-50 px-4 py-3 dark:bg-brand-900/30">
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-bold text-primary">
                        {child.lastName} {child.firstName}
                      </p>
                      <p className="text-[12px] text-muted">
                        {classLabelFor(child.className, classes)} · {child.admissionNo}
                      </p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setChild(null)}>
                      {t('Change')}
                    </Button>
                  </div>
                ) : (
                  <>
                    <Input
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder={t('Type a name or admission number')}
                      autoComplete="off"
                      autoFocus
                    />

                    {/*
                      Nothing is listed until something is typed. Showing an
                      arbitrary first twenty-five of the roll invited the office
                      to scroll for a child who was never going to be on that
                      page, and made a school of six hundred look like a school
                      of twenty-five.
                    */}
                    {!studentSearch.trim() ? (
                      <p className="rounded-xl border border-hairline bg-[var(--surface-sunken)] px-4 py-3 text-[12.5px] text-secondary">
                        {t('Start typing to find the child.')}
                      </p>
                    ) : loading ? (
                      <p className="px-1 py-3 text-[12.5px] text-muted">Searching…</p>
                    ) : students.length === 0 ? (
                      <p className="px-1 py-3 text-[12.5px] text-muted">
                        {t('No child matches “')}{studentSearch}”.
                      </p>
                    ) : (
                      <ul className="max-h-64 divide-y divide-[var(--border-hairline)] overflow-y-auto rounded-xl border border-hairline">
                        {students.map((s) => (
                          <li key={s.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setChild(s);
                                setStudentSearch('');
                              }}
                              className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--surface-sunken)]"
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-[13px] font-semibold text-primary">
                                  {s.lastName} {s.firstName}
                                </span>
                                <span className="text-[11.5px] text-muted">
                                  {classLabelFor(s.className, classes)} · {s.admissionNo}
                                </span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('Occupation')}>
                    <Input name="occupation" autoComplete="off" />
                  </Field>
                  <Field label={t('Home address')}>
                    <Input name="address" autoComplete="off" defaultValue={guardian.address} />
                  </Field>
                </div>

                <HintFooter label={t('Does my child need their own login?')}>
                  {t('A child does not need a login of their own. They sign in on this one, which is where a parent would rather they were: the same report card, the same photograph, one password to remember instead of two.')}
                </HintFooter>
              </div>
            </Card>
          )}

        </div>

        {/* ------------------------------------------------------ sidebar */}
        <div className="space-y-4 lg:sticky lg:top-20">
          <Card>
            <CardHeader icon={<KeyRound size={17} />} title={t('First password')} />
            <div className="flex items-stretch gap-2">
              <Input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="font-mono text-[15px] tracking-[0.05em]"
                aria-label={t('First password')}
                minLength={6}
                required
              />
              <Button
                type="button"
                variant="outline"
                icon={<RefreshCw size={15} />}
                onClick={() => setPassword(suggestPassword())}
                aria-label={t('Generate another password')}
              />
            </div>
          </Card>

          {error && (
            <Alert tone="critical" title={t('Could not create the account')}>
              {error}
            </Alert>
          )}

          {/* On a phone the same button lives in the sticky bar below. */}
          <Button
            type="submit"
            full
            size="lg"
            loading={busy}
            icon={<UserPlus size={17} />}
            className="max-lg:hidden"
          >
            {t('Create')} {current.label.toLowerCase()} {t('account')}
          </Button>
        </div>

        {/*
          The action bar, on a phone only.

          The Create button used to sit at the very end of the column — below
          every subject chip and every year group — so
          onboarding one teacher meant scrolling the length of the school to
          reach the only control that does anything, and finding it tucked
          under the navigation bar when you got there.

          Sticky rather than fixed, and a child of the form rather than of the
          page: it floats while there is form left to scroll, settles at the
          end, and cannot outlive the screen it belongs to. The offset clears
          the bottom bar and the home indicator beneath it.
        */}
        <div
          className="sticky z-20 -mx-3 mt-1 border-t border-hairline surface-card px-3 py-3 lg:hidden"
          style={{ bottom: 'calc(var(--bottom-bar-h) + var(--safe-bottom))' }}
        >
          <Button type="submit" full size="lg" loading={busy} icon={<UserPlus size={17} />}>
            {t('Create')} {current.label.toLowerCase()} {t('account')}
          </Button>
        </div>
      </form>
    </>
  );
}
