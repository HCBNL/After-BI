/**
 * The schools on the platform.
 *
 * This screen replaced a bare list of school names with an "Add a super
 * administrator" button under each one. That list could not answer a single
 * question the person who owns the platform actually has — how big is that
 * school, is it paying, how much of its AI allowance is left, what is it
 * worth — so those questions were answered by opening the Firebase console,
 * which is not a product.
 *
 * WHAT IT CAN SEE, AND WHY THAT LINE IS WHERE IT IS
 *
 * Counts, structure and money. Pupils and staff come from `stats/school`, two
 * integers a Cloud Function keeps true. Class rows carry a name, a capacity
 * and a headcount. Subscription, credits and fee live on the tenant record,
 * which is the platform's own document about the school.
 *
 * What it cannot see is any of it attached to a person: no child, no mark, no
 * register, no fee record, no audit line, no staff name. That is enforced in
 * `firestore.rules` rather than by this file being careful — the owner's
 * account is refused those collections outright, so a future screen cannot
 * quietly widen it. If you need to work *inside* a school to help them, the
 * honest way is a super administrator account in that school, which the school
 * can see and revoke, and which is what the button on each card creates.
 *
 * Suspending is real. `schoolOpen()` in the rules reads `status` on every
 * school-scoped request, so a suspended school stops working rather than
 * merely wearing a badge — and `past-due` deliberately does not, because
 * cutting a school off mid-term over an invoice is how you lose the school.
 */

import { useLang, useT } from '@/lib/i18n';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Ban,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Select,
  Skeleton,
  StatTile,
  useToast,
  HintFooter,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { createAccount } from '@/lib/accounts';
import {
  getActiveStudentCount,
  getSchoolOverview,
  listSchools,
  updateSchoolTenant,
  type SchoolOverview,
} from '@/lib/db';
import { deleteSchool } from '@/lib/platform';
import {
  ALL_SECTIONS,
  SECTION_NAME,
  addSections,
  countSchoolDocuments,
  createSchool,
  planSections,
  slugify,
  type NewSchool,
} from '@/lib/seedSchool';
import { SECTIONS } from '@/lib/constants';
import { countryName, divisionsOf, placeLabel } from '@/lib/places';
import { naira } from '@/lib/format';
import { DEFAULT_PRICING, feeFor, getPricing, type Pricing } from '@/lib/pricing';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import type { SchoolTenant, SubscriptionStatus } from '@/lib/tenant';
import type { SchoolSection } from '@/types';
import {
  DEFAULT_COUNTRY,
  countryOptions,
  curriculaFor,
  curriculumFor,
} from '@/lib/curricula';

const STATUS: { value: SubscriptionStatus; label: string; tone: 'good' | 'info' | 'warning' | 'critical'; help: string }[] = [
  { value: 'trial', label: 'Trial', tone: 'info', help: 'Working, not yet paying.' },
  { value: 'active', label: 'Active', tone: 'good', help: 'Paid up.' },
  { value: 'past-due', label: 'Past due', tone: 'warning', help: 'Owes money. Everything still works. This is a conversation, not a lockout.' },
  { value: 'suspended', label: 'Suspended', tone: 'critical', help: 'Locked out. Nobody at this school can read or write anything until you lift it.' },
];

function statusMeta(status?: SubscriptionStatus) {
  return STATUS.find((s) => s.value === status) ?? STATUS[0];
}

/** A first password somebody has to read down a phone line. No l, 1, O or 0. */
function firstPassword(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  for (const byte of bytes) out += alphabet[byte % alphabet.length];
  return out;
}

type Mode = 'list' | 'school' | 'admin' | 'detail';

export default function OwnerDashboard() {
  const t = useT();
  const { user } = useAuth();
  const toast = useToast();

  const [schools, setSchools] = useState<SchoolTenant[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [mode, setMode] = useState<Mode>('list');
  const [target, setTarget] = useState<SchoolTenant | null>(null);
  const [overview, setOverview] = useState<SchoolOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ email: string; password: string; school: string } | null>(null);

  /* removing a school: the typed-back address, and how far it has got */
  const [confirmId, setConfirmId] = useState('');
  const [deleting, setDeleting] = useState(false);

  /* adding a section to a school that is already running */
  const [adding, setAdding] = useState<SchoolSection | null>(null);
  const [addingBusy, setAddingBusy] = useState(false);

  /* new-school form */
  const [name, setName] = useState('');
  const [id, setId] = useState('');
  const [idTouched, setIdTouched] = useState(false);
  const [sections, setSections] = useState<SchoolSection[]>(['Nursery', 'Grade']);

  /*
   * Where the school is, and which curriculum that implies.
   *
   * The country is the only thing asked for. The curriculum follows from it
   * and is shown rather than chosen, except where a country genuinely runs
   * more than one system — Cameroon's two subsystems — in which case the
   * second picker appears and nowhere else.
   */
  const [country, setCountry] = useState<string>(DEFAULT_COUNTRY);
  const [curriculumId, setCurriculumId] = useState<string>('');
  /* What the list is narrowed to. Empty means everything. */
  const { lang } = useLang();
  const [countryFilter, setCountryFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  /* Where the school is, for the owner's own reporting — see `lib/places.ts`. */
  const [division, setDivision] = useState<string>('');
  const divisions = useMemo(() => divisionsOf(country), [country]);
  const choices = useMemo(() => curriculaFor(country), [country]);
  const curriculum = useMemo(
    () => curriculumFor(country, curriculumId || undefined),
    [country, curriculumId],
  );
  const countries = useMemo(() => countryOptions('en'), []);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setSchools(await listSchools());
    } catch (err) {
      setSchools([]);
      setLoadError(
        err instanceof Error && /permission/i.test(err.message)
          ? 'Firestore refused to list schools. The rules in the console are older than this build. Publish the current firestore.rules.'
          : 'Could not read the school list. Check the connection and reload.',
      );
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /*
   * Active students per school, for the cards and the price guide.
   *
   * One small read per school (`stats/school`), fetched after the list draws so
   * the list never waits on them. A school whose counter is missing shows
   * "not counted yet" rather than zero.
   */
  const [active, setActive] = useState<Record<string, number | null>>({});
  useEffect(() => {
    if (!schools?.length) return;
    let live = true;
    void Promise.all(
      schools.map(async (school) => [school.id, await getActiveStudentCount(school.id).catch(() => null)] as const),
    ).then((pairs) => {
      if (live) setActive(Object.fromEntries(pairs));
    });
    return () => {
      live = false;
    };
  }, [schools]);

  /* The plans and prices from Owner → Pricing, for the price guide. */
  const [pricing, setPricing] = useState<Pricing>(DEFAULT_PRICING);
  useEffect(() => {
    void getPricing().then(setPricing).catch(() => undefined);
  }, []);

  /*
   * `?new=1` opens the create form straight away.
   *
   * The home screen's tile and its empty state both want "make a school", and
   * neither should have to land you on a list and ask you to find the button
   * again. The parameter is cleared the moment it is read, so the browser's
   * back button and a refresh do not reopen a form you have already left.
   */
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.get('new') === null) return;
    setMode('school');
    setError(null);
    setParams({}, { replace: true });
  }, [params, setParams]);

  /* --------------------------------------------------------- the numbers */

  const totals = useMemo(() => {
    const rows = schools ?? [];
    return {
      schools: rows.length,
      active: rows.filter((s) => s.status === 'active').length,
      suspended: rows.filter((s) => s.status === 'suspended').length,
      /*
       * Recurring revenue, from figures you typed yourself.
       *
       * Only schools marked `active` count. A trial pays nothing by
       * definition, and counting a past-due school's fee as income is how a
       * dashboard starts lying to the person reading it.
       */
      revenue: rows
        .filter((s) => s.status === 'active')
        .reduce((sum, s) => sum + (s.subscriptionFee ?? 0), 0),
      credits: rows.reduce((sum, s) => sum + (s.aiCredits ?? 0), 0),
      students: rows.reduce((sum, s) => sum + (active[s.id] ?? 0), 0),
    };
  }, [schools, active]);

  /* ------------------------------------------------------------- filters */

  /*
   * Only the countries that have a school in them.
   *
   * The catalogue holds fifty-four; offering all of them in a filter when six
   * are in use makes the control worse than useless — every choice but six
   * empties the list, and the reader has to find the six by trying. Built
   * from the rows, so it is right by construction and grows on its own.
   */
  const countriesInUse = useMemo(() => {
    const codes = new Set<string>();
    for (const s of schools ?? []) if (s.countryCode) codes.add(s.countryCode);
    return [...codes].sort((a, b) => countryName(a).localeCompare(countryName(b)));
  }, [schools]);

  const shownSchools = useMemo(
    () =>
      (schools ?? []).filter(
        (s) =>
          (!countryFilter || s.countryCode === countryFilter) && (!statusFilter || s.status === statusFilter),
      ),
    [schools, countryFilter, statusFilter],
  );

  /* ------------------------------------------------------- open a school */

  const refreshOverview = useCallback(async (schoolId: string) => {
    setOverviewLoading(true);
    try {
      setOverview(await getSchoolOverview(schoolId));
    } catch {
      // Counts are a nicety; the controls below still work without them.
      setOverview(null);
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const openSchool = async (school: SchoolTenant) => {
    setTarget(school);
    setConfirmId('');
    setMode('detail');
    setOverview(null);
    setError(null);
    await refreshOverview(school.id);
  };

  /* ---------------------------------------------- growing a school */

  /**
   * Which sections this school runs, and which it does not.
   *
   * Read off its classes rather than stored anywhere, because the classes are
   * the thing that is true: a school whose office added a JSS 1 by hand is
   * running a junior section whatever any flag says.
   */
  const running = useMemo(
    () => new Set((overview?.classes ?? []).map((c) => c.section)),
    [overview],
  );
  const missing = useMemo(
    () => ALL_SECTIONS.filter((section) => !running.has(section)),
    [running],
  );

  /** What adding the chosen section would create, for the confirmation. */
  const addPlan = useMemo(() => {
    if (!adding || !overview) return null;
    return planSections(
      [adding],
      {
      classes: overview.classes.map((c) => ({ id: c.id, section: c.section })),
      /*
        The overview does not carry subjects, so every template subject for
        this section is counted as new. The write itself reads the school's
        real subject list and widens rather than duplicates — see
        `addSections` — so this number is the ceiling, and the dialog says so.
      */
      subjects: [],
      },
      /* The school's own curriculum, so a Ghanaian school grows on Basic
         7-9 rather than on JSS 1-3 from the Nigerian template. */
      overview.curriculumId,
    );
  }, [adding, overview]);

  const doAddSection = async () => {
    if (!target || !adding) return;
    setAddingBusy(true);
    setError(null);
    try {
      const result = await addSections(target.id, [adding], overview?.curriculumId);
      toast.success(
        `${SECTION_NAME[adding]} added`,
        `${result.classesAdded} year ${result.classesAdded === 1 ? 'group' : 'groups'}` +
          `${result.subjectsAdded ? `, ${result.subjectsAdded} new subjects` : ''}` +
          `${result.subjectsWidened ? `, ${result.subjectsWidened} widened` : ''}.`,
      );
      setAdding(null);
      await refreshOverview(target.id);
    } catch (err) {
      /*
       * Say what Firestore said, and only then guess at why.
       *
       * This used to translate every permission error into "the rules in
       * the console are older than this build; publish the current
       * firestore.rules" — which reads as a diagnosis and is only sometimes
       * one. The first real failure here was a rule that had never allowed
       * the read at all, so the message sent the reader to republish rules
       * that were already current and could not have helped. A guess
       * dressed as a finding costs more than no guess.
       */
      setError(
        err instanceof Error && /permission/i.test(err.message)
          ? `Firestore refused it: ${err.message} — if firestore.rules in this build is newer than what is published, publish it; otherwise this is a rule that does not allow the write.`
          : err instanceof Error
            ? err.message
            : 'Could not add the section.',
      );
    } finally {
      setAddingBusy(false);
    }
  };

  /* --------------------------------------------------------------- locking */

  /**
   * Lock or unlock, in one press.
   *
   * The status dropdown further down can already do this, and that is exactly
   * the problem: locking a school out is the one thing on this screen anybody
   * ever needs to do in a hurry — a cheque bounced, a school is disputing a
   * bill, an account is being abused — and a hurry is not the moment to open a
   * form, find a value in a list and remember to press Save.
   *
   * Unlocking restores `active` rather than whatever it was before. A school
   * being unlocked has almost always just paid, and putting it back on `trial`
   * would quietly drop it out of the revenue figure.
   */
  const toggleLock = async () => {
    if (!user || !target) return;
    const next: SubscriptionStatus = target.status === 'suspended' ? 'active' : 'suspended';

    setBusy(true);
    setError(null);
    try {
      await updateSchoolTenant(target.id, { status: next }, user);
      setTarget({ ...target, status: next });
      await load();
      toast.success(
        next === 'suspended' ? `${target.name} is locked` : `${target.name} is open again`,
        next === 'suspended'
          ? 'Nobody there can read or write anything until you lift it.'
          : 'Everyone can sign in and work as before.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change that.');
    } finally {
      setBusy(false);
    }
  };

  /* -------------------------------------------------------------- deleting */

  const removeSchool = async () => {
    if (!target) return;
    setDeleting(true);
    setProgress(null);
    setError(null);
    try {
      const done = await deleteSchool(target.id, confirmId, (p) =>
        setProgress(`Removed ${p.deleted.toLocaleString()} records…`),
      );
      toast.success(
        `${target.name} is gone`,
        `${done.deleted.toLocaleString()} records and ${done.people.toLocaleString()} sign-in accounts removed.`,
      );
      setTarget(null);
      setConfirmId('');
      setMode('list');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove that school.');
    } finally {
      setDeleting(false);
      setProgress(null);
    }
  };

  const saveTenant = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !target) return;
    const form = new FormData(event.currentTarget);

    setBusy(true);
    setError(null);
    try {
      const patch = {
        status: String(form.get('status') ?? 'trial') as SubscriptionStatus,
        subscriptionFee: Number(form.get('subscriptionFee')) || 0,
        aiCreditsPerPeriod: Number(form.get('aiCreditsPerPeriod')) || 0,
        aiCredits: Number(form.get('aiCredits')) || 0,
        renewsAt: String(form.get('renewsAt') ?? '') || undefined,
        note: String(form.get('note') ?? '').trim() || undefined,
      };
      await updateSchoolTenant(target.id, patch, user);
      toast.success(
        `${target.name} saved`,
        patch.status === 'suspended'
          ? 'Everybody at this school is locked out until you lift it.'
          : statusMeta(patch.status).help,
      );
      await load();
      setTarget({ ...target, ...patch });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that.');
    } finally {
      setBusy(false);
    }
  };

  /* ------------------------------------------------------- create school */

  const submitSchool = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const schoolName = String(form.get('name') ?? '').trim();
    const schoolId = slugify(String(form.get('id') ?? ''));

    if (!schoolId) {
      setError('The address needs at least one letter or number.');
      return;
    }
    if (schools?.some((s) => s.id === schoolId)) {
      setError(`A school already uses the address "${schoolId}". Pick another.`);
      return;
    }
    if (!sections.length) {
      setError('Tick at least one section. A school with no year groups has nothing to put a child in.');
      return;
    }

    const input: NewSchool = {
      id: schoolId,
      name: schoolName,
      shortName: String(form.get('shortName') ?? '').trim() || undefined,
      address: String(form.get('address') ?? '').trim() || undefined,
      phone: String(form.get('phone') ?? '').trim() || undefined,
      email: String(form.get('email') ?? '').trim() || undefined,
      motto: String(form.get('motto') ?? '').trim() || undefined,
      sections,
      countryCode: country,
      division: division || undefined,
      curriculumId: curriculum.id,
    };

    setError(null);
    setBusy(true);
    try {
      await createSchool(input, (written, total) => setProgress(`Writing ${written} of ${total} documents…`));
      await load();
      setMode('list');
      setName('');
      setId('');
      setIdTouched(false);
      setDivision('');
    } catch (err) {
      setError(
        err instanceof Error && /permission/i.test(err.message)
          ? 'Firestore refused the write, so nothing was created. The batch is all or nothing, so you can try again once the rules are right. Publish the current firestore.rules.'
          : err instanceof Error
            ? err.message
            : 'Could not create that school.',
      );
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const submitAdmin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!target) return;
    const form = new FormData(event.currentTarget);
    const password = firstPassword();
    const email = String(form.get('email') ?? '').trim().toLowerCase();

    setError(null);
    setBusy(true);
    try {
      await createAccount({
        email,
        password,
        role: 'superadmin',
        schoolId: target.id,
        firstName: String(form.get('firstName') ?? '').trim(),
        lastName: String(form.get('lastName') ?? '').trim(),
        title: String(form.get('title') ?? '').trim() || undefined,
        phone: String(form.get('phone') ?? '').trim() || undefined,
      });
      setMade({ email, password, school: target.name });
      setMode('list');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create that account.');
    } finally {
      setBusy(false);
    }
  };

  /* ------------------------------------------------------------- render */

  return (
    <>
      <PageHeader
        title={t('Schools')}
      />

      {loadError && (
        <Alert tone="critical" title={t('Could not load')} icon={<ShieldAlert size={16} />} className="mb-5">
          {loadError}
        </Alert>
      )}

      {/* the password, shown exactly once */}
      {made && (
        <Card className="mb-6 border-brand-700/40 p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-brand-700 dark:text-brand-400" />
            <div className="min-w-0 flex-1">
              <h3 className="text-[16px] font-bold text-primary">{made.school} has a super administrator</h3>
              <p className="mt-1 text-[13.5px] text-secondary">
                {t('This password is shown')} <strong>{t('once')}</strong> {t('and is not stored anywhere in readable form. Write it down now and have them change it after their first sign-in.')}
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-hairline bg-[var(--surface-sunken)] p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t('Email')}</p>
                  <p className="mt-1 break-all font-mono text-[13.5px] text-primary">{made.email}</p>
                </div>
                <div className="rounded-xl border border-hairline bg-[var(--surface-sunken)] p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t('First password')}</p>
                  <p className="mt-1 break-all font-mono text-[13.5px] font-bold text-primary">{made.password}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Copy size={14} />}
                  onClick={() => void navigator.clipboard.writeText(`${made.email}\n${made.password}`)}
                >
                  {t('Copy both')}
                </Button>
                <button
                  type="button"
                  onClick={() => setMade(null)}
                  className="text-[13px] font-semibold text-secondary hover:text-primary"
                >
                  {t('I have written it down')}
                </button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* ================================================================ list */}
      {mode === 'list' && (
        <>
          {/*
            FOUR CARDS, NOT FIVE — AND NO "SCHOOLS" CARD.

            A tile whose whole content is the length of the list underneath it
            is a tile saying something the reader can already see. The count
            moved to the one place it is genuinely useful: beside the button
            that adds another, where it answers "how many are there" at the
            moment somebody is about to change the number.

            That leaves four figures nothing else on the screen shows, and
            four is also what lays out evenly at every width this console is
            used at — two by two on a tablet, four across on a laptop, with no
            orphan tile on the second row.

            They are washed in the interface accent rather than outlined,
            four strengths across the row — see `.gs-tiles` in index.css. The
            wash is the colour the person chose, so this screen belongs to
            them, and it is mixed against the card rather than laid over it,
            so it is a pale tint in light mode and a deep one in dark.
          */}
          <div className="gs-tiles mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatTile
              label={t('Active students')}
              value={totals.students.toLocaleString('en-NG')}
              hint={t('Across all schools')}
              icon={<Users size={17} />}
            />
            <StatTile
              label={t('Paying')}
              value={totals.active}
              hint={totals.suspended ? t('{n} suspended', { n: totals.suspended }) : t('Of all schools')}
              icon={<CheckCircle2 size={17} />}
            />
            <StatTile
              label={t('Every month')}
              value={naira(totals.revenue)}
              hint={t('From active schools only')}
              icon={<Wallet size={17} />}
            />
            <StatTile
              label={t('GetSchool AI credits out')}
              value={totals.credits}
              hint={t('Across all schools')}
              icon={<Sparkles size={17} />}
            />
          </div>

          {/* ------------------------------------------------------ filters */}
          {/*
            Country and status, because those are the two questions the list
            is asked: "who have we got in Ghana" and "who is still on trial".
            Both only appear once there is something to filter — a pair of
            dropdowns over two schools is furniture.

            The country list is built from the schools themselves rather than
            from the catalogue: offering all fifty-four when six are in use
            makes the control useless for the only job it has.
          */}
          <div className="mb-4 flex flex-wrap items-center gap-2.5">
            {countriesInUse.length > 1 && (
              <div className="w-full sm:w-52">
                <Select value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)} aria-label={t('Country')}>
                  <option value="">{t('Every country')}</option>
                  {countriesInUse.map((code) => (
                    <option key={code} value={code}>
                      {countryName(code)}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {(schools?.length ?? 0) > 1 && (
              <div className="w-full sm:w-44">
                <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label={t('Status')}>
                  <option value="">{t('Every status')}</option>
                  {(['trial', 'active', 'past-due', 'suspended'] as SubscriptionStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {statusMeta(s).label}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {/* The count sits with the button, as the note above explains. */}
            <div className="ml-auto flex items-center gap-3">
              <span className="text-[13px] font-semibold text-secondary">
                {schools === null
                  ? '…'
                  : shownSchools.length === totals.schools
                    ? t('{n} schools', { n: totals.schools })
                    : t('{shown} of {total}', { shown: shownSchools.length, total: totals.schools })}
              </span>
              <Button icon={<Plus size={16} />} onClick={() => { setError(null); setMode('school'); }}>
                {t('New school')}
              </Button>
            </div>
          </div>

          {/* --------------------------------------------------------- list */}
          {schools === null ? (
            <Loading label={t('Fetching your schools')} variant="rows" rows={4} />
          ) : schools.length === 0 ? (
            <EmptyState
              icon={<Building2 size={22} />}
              title={t('No schools yet')}
              description={t('Create the first one. You pick which sections it runs and only those are created, so a nursery does not get SSS 3.')}
            />
          ) : shownSchools.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Building2 size={22} />}
                title={t('No schools match')}
                description={t('Clear a filter to see the rest.')}
              />
            </Card>
          ) : (
            /*
              A LIST, NOT CARDS.

              Cards are for things you choose between on their own merits.
              These are tenants: the same four facts about each, read down a
              column and compared — how many pupils, where, paying or not.
              That is a register, and a register is a list.
            */
            <div className="overflow-hidden rounded-2xl border border-hairline surface-card shadow-card">
              <div className="hidden grid-cols-[2.2fr_1.3fr_1fr_1fr] gap-3 border-b border-hairline surface-sunken px-4 py-2.5 text-[11.5px] font-bold uppercase tracking-wide text-muted md:grid">
                <span>{t('School')}</span>
                <span>{t('Where')}</span>
                <span>{t('Status')}</span>
                <span>{t('Students')}</span>
              </div>
              <ul className="divide-y divide-[var(--border-hairline)]">
                {shownSchools.map((school) => {
                  const meta = statusMeta(school.status);
                  const counted = school.id in active ? active[school.id] : undefined;
                  const where = placeLabel(school.countryCode, school.division);
                  return (
                    <li key={school.id}>
                      <button
                        type="button"
                        onClick={() => void openSchool(school)}
                        className="group grid w-full grid-cols-1 items-center gap-x-3 gap-y-1.5 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-sunken)] md:grid-cols-[2.2fr_1.3fr_1fr_1fr]"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[14.5px] font-bold text-primary">{school.name}</span>
                          <span className="mt-0.5 block truncate font-mono text-[11.5px] text-muted">{school.id}</span>
                        </span>

                        <span className="truncate text-[13px] text-secondary">
                          <span className="md:hidden">{t('Where')}: </span>
                          {where || <span className="text-muted">{t('not set')}</span>}
                        </span>

                        <span className="flex items-center gap-2">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </span>

                        <span className="flex items-center justify-between gap-2 text-[13px] text-secondary">
                          <span className="truncate">
                            <span className="md:hidden">{t('Students')}: </span>
                            {counted === undefined ? '…' : counted === null ? t('not counted') : counted.toLocaleString('en-NG')}
                          </span>
                          <ChevronRight
                            size={15}
                            aria-hidden
                            className="hidden shrink-0 text-muted transition-transform group-hover:translate-x-0.5 md:block"
                          />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}

      {/* ============================================================== detail */}
      {mode === 'detail' && target && (
        <>
          <Button variant="ghost" size="sm" icon={<ChevronLeft size={15} />} onClick={() => setMode('list')} className="mb-4">
            {t('All schools')}
          </Button>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
            {/* ------------------------------------------------ the school */}
            <div className="space-y-5">
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-[18px] font-bold text-primary">{target.name}</h2>
                    <p className="mt-0.5 font-mono text-[12px] text-muted">{target.id}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={statusMeta(target.status).tone}>{statusMeta(target.status).label}</Badge>
                    {/* One press. See `toggleLock` for why this is not just the dropdown. */}
                    <Button
                      variant={target.status === 'suspended' ? 'primary' : 'outline'}
                      size="sm"
                      loading={busy}
                      icon={target.status === 'suspended' ? <Unlock size={14} /> : <Lock size={14} />}
                      onClick={() => void toggleLock()}
                    >
                      {target.status === 'suspended' ? 'Unlock' : 'Lock'}
                    </Button>
                  </div>
                </div>

                <div className="gs-tiles mt-5 grid gap-4 sm:grid-cols-3">
                  <StatTile
                    label={t('Active students')}
                    value={overviewLoading ? '-' : (overview?.students ?? 0)}
                    hint={t('Enrolled now. Graduated and withdrawn not counted.')}
                    icon={<Users size={17} />}
                        />
                  <StatTile
                    label={t('Staff')}
                    value={overviewLoading ? '-' : (overview?.teachers ?? 0)}
                    icon={<UserPlus size={17} />}
                        />
                  <StatTile
                    label={t('Classes')}
                    value={overviewLoading ? '-' : (overview?.classes.length ?? 0)}
                    icon={<Building2 size={17} />}
                        />
                </div>

              </Card>

              {/* ------------------------------------------- the price guide */}
              <PriceGuide
                students={overviewLoading ? null : (overview?.students ?? 0)}
                pricing={pricing}
                currentPlan={target.planId}
              />

              {/* ------------------------------------------ per-class rows */}
              <Card>
                <h3 className="text-[15px] font-bold text-primary">{t('How the school is laid out')}</h3>
                {overviewLoading ? (
                  <div className="mt-4 space-y-2">
                    {[0, 1, 2].map((i) => <Skeleton key={i} className="h-9 rounded-lg" />)}
                  </div>
                ) : !overview?.classes.length ? (
                  <HintFooter>
                    {t('No classes yet, or the rules have not been republished since this build.')}
                  </HintFooter>
                ) : (
                  <div className="mt-4 space-y-4">
                    {[...new Set(overview.classes.map((c) => c.section))].map((section) => (
                      <div key={section}>
                        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.1em] text-muted">
                          {section}
                        </p>
                        <div className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
                          {overview.classes
                            .filter((c) => c.section === section)
                            .map((cls) => (
                              <div
                                key={cls.id}
                                className="flex items-center justify-between gap-2 rounded-xl border border-hairline px-3 py-2"
                              >
                                <span className="truncate text-[13px] font-semibold text-primary">{cls.name}</span>
                                <span className="tabular shrink-0 text-[12.5px] text-muted">
                                  {cls.studentCount ?? 0}
                                  <span className="opacity-60">/{cls.capacity}</span>
                                </span>
                              </div>
                            ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/*
                  WHAT THIS SCHOOL IS NOT RUNNING YET.

                  A school signs up as a nursery and primary and opens a JSS 1
                  two years later. Until now nobody could do anything about
                  that from here: sections are chosen once, when the school is
                  created, and everything that follows from them — the year
                  groups, the subjects that go with them, the grading scale —
                  was fixed at that moment. The proprietor rings up and asks;
                  this is where that request is answered.

                  Offered only once the layout has loaded, because a list of
                  "missing" sections built from no classes at all would offer
                  to add every section to every school.
                */}
                {!overviewLoading && overview?.classes.length ? (
                  missing.length ? (
                    <div className="mt-5 border-t border-hairline pt-4">
                      <p className="text-[12.5px] text-muted">
                        {t('Not running yet. Adding one creates its year groups and the subjects that go with them; nothing already here is changed.')}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {missing.map((section) => (
                          <Button
                            key={section}
                            size="sm"
                            variant="outline"
                            icon={<Plus size={14} />}
                            onClick={() => setAdding(section)}
                          >
                            {t('Add')} {SECTION_NAME[section].toLowerCase()}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <HintFooter>
                      {t('This school runs every section GetSchool knows about.')}
                    </HintFooter>
                  )
                ) : null}
              </Card>

            </div>

            {/* ------------------------------------------------- controls */}
            <form onSubmit={saveTenant} className="space-y-4 lg:sticky lg:top-20">
              <Card>
                <h3 className="text-[15px] font-bold text-primary">{t('Subscription')}</h3>

                <div className="mt-4 space-y-4">
                  <Field label={t('Status')} hint={statusMeta(target.status).help}>
                    <Select name="status" defaultValue={target.status ?? 'trial'}>
                      {STATUS.map((s) => (
                        <option key={s.value} value={s.value}>{s.label}</option>
                      ))}
                    </Select>
                  </Field>

                  <Field label={t('Fee (₦ per month)')} hint={t('What this school pays you. Only \'active\' schools count towards the total.')}>
                    <Input
                      name="subscriptionFee"
                      type="number"
                      min={0}
                      defaultValue={target.subscriptionFee ?? 0}
                      inputMode="numeric"
                    />
                  </Field>

                  <Field label={t('Renews on')}>
                    <Input name="renewsAt" type="date" defaultValue={target.renewsAt ?? ''} />
                  </Field>
                </div>
              </Card>

              <Card>
                <h3 className="flex items-center gap-2 text-[15px] font-bold text-primary">
                  <Sparkles size={16} className="text-brand-700 dark:text-brand-400" aria-hidden />
                  {t('AI credits')}
                </h3>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label={t('Left now')}>
                    <Input name="aiCredits" type="number" min={0} defaultValue={target.aiCredits ?? 0} inputMode="numeric" />
                  </Field>
                  <Field label={t('Per period')}>
                    <Input
                      name="aiCreditsPerPeriod"
                      type="number"
                      min={0}
                      defaultValue={target.aiCreditsPerPeriod ?? 0}
                      inputMode="numeric"
                    />
                  </Field>
                </div>
              </Card>

              <Card>
                <Field label={t('Your note')} hint={t('Only you see this. It is never shown inside the school.')}>
                  <Input name="note" defaultValue={target.note ?? ''} placeholder={t('Proprietor prefers WhatsApp')} />
                </Field>
              </Card>

              {error && <Alert tone="critical" title={t('Could not save')}>{error}</Alert>}

              {target.status === 'suspended' && (
                <Alert tone="warning" title={t('This school is locked out')} icon={<Ban size={16} />}>
                  {t('Nobody there can read or write anything. That includes teachers, parents and pupils.')}
                </Alert>
              )}

              <Button type="submit" full loading={busy} icon={<Save size={16} />}>
                {t('Save')}
              </Button>

              <Button
                type="button"
                variant="outline"
                full
                icon={<UserPlus size={15} />}
                onClick={() => { setError(null); setMode('admin'); }}
              >
                {t('Add a super administrator')}
              </Button>
            </form>
          </div>

          {/* ===================================================== removal */}
          {/*
            Outside the form above, deliberately. A delete button inside a form
            is one stray Enter key away from being pressed by somebody who was
            editing a fee.
          */}
          <Card className="mt-6 border-[#b3261e]/35">
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#b3261e] dark:text-[#f2b8b5]">
              <Trash2 size={16} aria-hidden />
              {t('Remove this school')}
            </h3>

            <p className="mt-2 text-[13.5px] leading-relaxed text-secondary">
              {t('Every record under')} <strong>{target.name}</strong> {t('goes: pupils, staff, marks, report cards, lesson notes, attendance, fees and settings. So does the Firebase sign-in of every teacher, parent and pupil in it, which frees their email addresses to be used again.')} <strong>{t('There is no undo and there is no backup.')}</strong>
            </p>

            <HintFooter>
              {t('If this is about money, lock it instead. A locked school keeps everything and stops working until you unlock it, which is what almost every one of these is really for.')}
            </HintFooter>

            <div className="mt-5 max-w-sm">
              <Field
                label={`Type ${target.id} to confirm`}
                hint={t('The pause is the point. Nothing below is enabled until this matches.')}
              >
                <Input
                  value={confirmId}
                  onChange={(event) => setConfirmId(event.target.value)}
                  placeholder={target.id}
                  className="font-mono"
                  autoComplete="off"
                  disabled={deleting}
                />
              </Field>
            </div>

            {progress && deleting && (
              <Alert tone="info" icon={<Loader2 size={15} className="animate-spin" />} className="mt-4">
                {progress} {t('Leave this page open until it finishes.')}
              </Alert>
            )}

            <Button
              variant="danger"
              className="mt-4"
              icon={<Trash2 size={15} />}
              loading={deleting}
              disabled={confirmId.trim() !== target.id}
              onClick={() => void removeSchool()}
            >
              {t('Delete')} {target.name} for good
            </Button>
          </Card>
        </>
      )}

      {/* ========================================================= new school */}
      {mode === 'school' && (
        <Card className="max-w-2xl p-6 sm:p-8">
          <h2 className="text-[18px] font-bold text-primary">{t('A new school')}</h2>
          <HintFooter>
            {t('Only the name and the address are required. Everything else is editable from inside the school, in Settings.')}
          </HintFooter>

          <form onSubmit={submitSchool} className="mt-6 space-y-4">
            <Field label={t('School name')} required>
              <Input
                name="name"
                required
                maxLength={120}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!idTouched) setId(slugify(e.target.value));
                }}
                placeholder={t('Ifunanya Memorial College')}
              />
            </Field>

            <Field
              label={t('Address on the platform')}
              required
              hint={t('Lowercase letters, digits and hyphens. This becomes the folder every one of the school\'s records lives in, and it cannot be changed later.')}
            >
              <Input
                name="id"
                required
                maxLength={60}
                value={id}
                onChange={(e) => { setIdTouched(true); setId(slugify(e.target.value)); }}
                placeholder={t('roclin-nursery-and-primary')}
                className="font-mono"
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Short name')} hint={t('For report cards')}>
                <Input name="shortName" maxLength={60} placeholder={t('Ifunanya College')} />
              </Field>
              <Field label={t('Motto')}>
                <Input name="motto" maxLength={80} placeholder={t('Knowledge and Character')} />
              </Field>
            </div>

            <Field label={t('Address')}>
              <Input name="address" maxLength={200} placeholder={t('14 Adeniyi Jones Avenue, Ikeja, Lagos')} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Phone')}>
                <Input name="phone" type="tel" maxLength={40} placeholder="0803 000 0000" />
              </Field>
              <Field label={t('Email')}>
                <Input name="email" type="email" maxLength={120} placeholder="office@school.ng" />
              </Field>
            </div>

            {/*
              THE ACADEMIC SESSION IS NOT ASKED FOR HERE.

              It used to be a dropdown, and the term dates that came with it
              were not: those were read from `school-setup.json` and were the
              same three 2025 dates for every school ever created. The session
              the owner picked and the terms the school got were unrelated, so
              a school stood up for 2026/2027 opened on a First Term that ran
              from September 2025 — and that term wore the CURRENT badge.

              The school sets its own calendar, once, in Settings → Term. See
              `seedSchool.ts`.
            */}

            {/*
              THE COUNTRY, WHICH DECIDES THE WHOLE SHAPE OF THE SCHOOL.

              Every school used to be created on the Nigerian NERDC ladder,
              because that is what `school-setup.json` holds — so a school in
              Accra opened on JSS 1 and Yoruba Language and the proprietor's
              first job was deleting seventeen classes.

              One question, asked once, and the year groups and subjects
              follow from it. What follows is shown rather than hidden, so
              nobody discovers it after the school exists.
            */}
            <Field
              label={t('Country')}
              required
              hint={t('It sets the year groups and the subjects this school starts with. Everything stays editable afterwards.')}
            >
              <Select
                name="country"
                value={country}
                onChange={(event) => {
                  setCountry(event.target.value);
                  /* A curriculum chosen for the old country means nothing
                     under the new one, so the choice is dropped rather than
                     carried across — and neither does a state: Ogun is not
                     in Ghana. */
                  setCurriculumId('');
                  setDivision('');
                }}
              >
                {countries.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>

            {/*
              The state, region or county — from the list, never typed.

              The country above already decides the curriculum; this decides
              nothing, and that is exactly why it has to be a list. It is
              reporting data: the owner's Schools screen filters on it, so a
              school filed as "lagos" is a school that falls out of every
              count of Lagos. See the note at the top of `lib/places.ts`.
            */}
            {divisions ? (
              /* The country's own noun, from the catalogue — see `lib/places.ts`. */
              <Field label={lang === 'fr' ? divisions.frenchNoun : divisions.noun} required>
                <Select name="division" value={division} onChange={(event) => setDivision(event.target.value)} required>
                  <option value="">{t('Choose…')}</option>
                  {divisions.list.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <Field
                label={t('State or region')}
                hint={t('We do not have a list for this country yet — type it as it is written officially.')}
              >
                <Input name="division" value={division} onChange={(event) => setDivision(event.target.value)} maxLength={40} />
              </Field>
            )}

            {/* Only where a country really runs two systems. Cameroon. */}
            {choices.length > 1 && (
              <Field label={t('Which system does it teach?')} required>
                <Select
                  name="curriculum"
                  value={curriculumId || choices[0].id}
                  onChange={(event) => setCurriculumId(event.target.value)}
                >
                  {choices.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}

            {/*
              What that choice actually means, before anybody presses create.

              A `regional` curriculum is a template rather than the national
              one, and saying so here is the difference between a starting
              point and a wrong answer the school has to discover for itself.
            */}
            <div className="rounded-xl border border-hairline bg-[var(--surface-sunken)] p-3.5">
              <p className="text-[13.5px] font-semibold text-primary">{curriculum.name}</p>
              {curriculum.note && (
                <p className="mt-1 text-[12.5px] leading-relaxed text-secondary">{curriculum.note}</p>
              )}
              <p className="mt-2 text-[12.5px] text-muted">
                {curriculum.classes.filter((c) => sections.includes(c.section)).length} year groups
                {' · '}
                {curriculum.subjects.filter((s) => s.sections.some((x) => sections.includes(x))).length} {t('subjects')}
                {curriculum.examBoard ? ` · ${curriculum.examBoard}` : ''}
              </p>
              {curriculum.basis === 'regional' && (
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#8a6d1f] dark:text-gold-300">
                  {t('This is a regional starting point, not')} {countries.find((c) => c.code === country)?.label ?? 'that country'}{t('\'s published curriculum. The school should check the year groups and subjects and edit them.')}
                </p>
              )}
            </div>

            <Field
              label={t('Sections this school runs')}
              required
              hint={t('Only what you tick is created. The school can add or retire a year group later, from Classes.')}
            >
              <div className="grid gap-2 sm:grid-cols-2">
                {SECTIONS.map((section) => {
                  const on = sections.includes(section);
                  return (
                    <button
                      key={section}
                      type="button"
                      onClick={() =>
                        setSections((current) =>
                          current.includes(section) ? current.filter((s) => s !== section) : [...current, section],
                        )
                      }
                      aria-pressed={on}
                      className={cn(
                        'tap flex items-center gap-2 rounded-xl border px-3.5 text-left text-[14px] font-semibold transition-colors',
                        on
                          ? 'border-brand-700 bg-brand-50 text-brand-900 dark:border-brand-500 dark:bg-brand-500/15 dark:text-brand-200'
                          : 'border-hairline text-secondary hover:bg-[var(--surface-sunken)] hover:text-primary',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                          on
                            ? 'border-brand-700 bg-brand-700 text-white dark:border-brand-500 dark:bg-brand-500'
                            : 'border-[var(--border-strong)]',
                        )}
                        aria-hidden
                      >
                        {on && <CheckCircle2 size={11} strokeWidth={3.5} />}
                      </span>
                      {section}
                    </button>
                  );
                })}
              </div>
            </Field>

            {progress && (
              <Alert tone="info" icon={<Loader2 size={15} className="animate-spin" />}>{progress}</Alert>
            )}
            {error && <Alert tone="critical" title={t('Could not create it')}>{error}</Alert>}

            <div className="flex gap-3 pt-2">
              <Button type="submit" loading={busy}>
                {t('Create')} {id ? `“${id}”` : 'the school'}
                {id && sections.length
                  ? ` · ${countSchoolDocuments({
                      id,
                      name: name || 'x',
                      sections,
                    })} documents`
                  : ''}
              </Button>
              <Button type="button" variant="ghost" onClick={() => { setMode('list'); setError(null); }} disabled={busy}>
                {t('Cancel')}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* ====================================================== new super admin */}
      {mode === 'admin' && target && (
        <Card className="max-w-xl p-6 sm:p-8">
          <h2 className="text-[18px] font-bold text-primary">{t('A super administrator for')} {target.name}</h2>
          <HintFooter>
            {t('The school\'s own top account, held by the proprietor or head teacher. They create every teacher, parent and pupil themselves, from inside the school.')}
          </HintFooter>

          <form onSubmit={submitAdmin} className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-[6rem_1fr]">
              <Field label={t('Title')}><Input name="title" placeholder={t('Mrs.')} /></Field>
              <Field label={t('First name')} required><Input name="firstName" required /></Field>
            </div>
            <Field label={t('Surname')} required><Input name="lastName" required /></Field>
            <Field label={t('Email address')} required hint={t('This is what they sign in with.')}>
              <Input name="email" type="email" required placeholder="head@school.ng" />
            </Field>
            <Field label={t('Phone')}><Input name="phone" type="tel" placeholder="0803 000 0000" /></Field>

            {error && <Alert tone="critical" title={t('Could not create the account')}>{error}</Alert>}

            <div className="flex gap-3 pt-2">
              <Button type="submit" loading={busy} icon={<KeyRound size={16} />}>
                {t('Create the account')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => { setMode(target ? 'detail' : 'list'); setError(null); }}
                disabled={busy}
              >
                {t('Cancel')}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/*
        ADDING A SECTION, SPELLED OUT BEFORE IT HAPPENS.

        It writes into a live school's own subtree, so the owner should see
        the year groups by name and be told plainly what is NOT touched. The
        subject figure is an upper bound and says so: the write widens a
        subject the school already has rather than creating a second one, and
        how many that will be is only known once its real subject list has
        been read.
      */}
      <ConfirmDialog
        open={adding !== null}
        onClose={() => setAdding(null)}
        onConfirm={() => void doAddSection()}
        loading={addingBusy}
        title={adding ? `Add ${SECTION_NAME[adding].toLowerCase()} to ${target?.name ?? 'this school'}?` : ''}
        confirmLabel={t('Add it')}
        message={
          <>
            <span className="block">
              {t('This creates')}{' '}
              <strong className="text-primary">
                {addPlan?.classes.length ?? 0} {t('year')} {addPlan?.classes.length === 1 ? 'group' : 'groups'}
              </strong>
              {addPlan?.classes.length ? ` — ${addPlan.classes.join(', ')} — ` : ' '}
              and makes up to {addPlan?.newSubjects.length ?? 0} subjects available to them.
            </span>
            <span className="mt-3 block text-[12.5px] leading-relaxed text-muted">
              {t('A subject the school already teaches is widened to cover the new section rather than duplicated, and one the school has renamed keeps its name. Pupils, marks, staff, terms and settings are untouched, and a class that already exists is left alone — so this is safe to run again.')}
            </span>
          </>
        }
      />
    </>
  );
}

/**
 * What this school would pay on each plan, from its active students.
 *
 * Uses the same `feeFor` and the same plans as the public Pricing page, so a
 * figure quoted from here is the figure the school would see there: per pupil
 * per term, or the plan's minimum when the per-pupil sum comes to less.
 */
function PriceGuide({
  students,
  pricing,
  currentPlan,
}: {
  students: number | null;
  pricing: Pricing;
  currentPlan?: string;
}) {
  const t = useT();
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-bold text-primary">{t('Price guide')}</h3>
        <p className="text-[12.5px] text-muted">
          {students === null ? 'Counting…' : `${students.toLocaleString('en-NG')} active students × your plan prices, per term`}
        </p>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {pricing.plans.map((plan) => {
          const fee = feeFor(plan, students ?? 0);
          const current = plan.id === currentPlan;
          return (
            <div
              key={plan.id}
              className={cn(
                'rounded-2xl border p-4',
                current ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-500/10' : 'border-hairline',
              )}
            >
              <p className="flex items-center justify-between gap-2 text-[13px] font-bold text-primary">
                {plan.name}
                {current && <Badge tone="info">{t('This school')}</Badge>}
              </p>
              <p className="tabular mt-2 font-display text-[22px] font-bold leading-none text-primary">
                {students === null ? '–' : naira(fee.amount)}
              </p>
              <p className="mt-1.5 text-[12px] leading-snug text-muted">
                {fee.basis === 'minimum'
                  ? `Plan minimum (${naira(plan.perStudentPerTerm)} × pupils is less)`
                  : `${naira(plan.perStudentPerTerm)} per pupil, per term`}
              </p>
            </div>
          );
        })}
      </div>
      <HintFooter label={t('Where does the number come from?')}>
        {t('Only students marked active: graduated and withdrawn students are not counted. The count updates by itself whenever a student is added, graduates or leaves. Prices come from Owner → Pricing. The Fee field on the right is per month, so divide a term price by the months in your term before entering it there.')}
      </HintFooter>
    </Card>
  );
}
