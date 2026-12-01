/**
 * Families — a household, rather than a child at a time.
 *
 * WHY THIS SCREEN EXISTS
 *
 * Everything else in the office is organised around one child. Students lists
 * children, Onboarding makes one child a sign-in, a student record shows one
 * child's guardian. That is the right shape for almost everything a school
 * does, and the wrong shape for the three questions an office actually asks
 * about a parent:
 *
 *   Which children does this mother have here?
 *   Has she got a sign-in, and what address is it under?
 *   Her number has changed — where do I correct it?
 *
 * The last one is the reason this is not merely a convenience. Contact details
 * are stored as `guardians/{studentId}` — keyed by CHILD, not by parent — so a
 * mother with three children here has three contact records. Correcting her
 * phone number on one child leaves the other two wrong, and nothing on any
 * screen says so. This is where that is put right: an edit here writes every
 * child in the household in one batch. See `updateHouseholdContact`.
 *
 * WHAT A HOUSEHOLD IS
 *
 * A family sign-in, and the children whose `students.parentIds` names it. That
 * list is what `firestore.rules` tests, so it is the only one worth believing;
 * `users.childIds` is a convenience the triggers keep in step with it.
 *
 * A child admitted without an email has no sign-in and therefore appears in no
 * household. That is not a gap this screen papers over: such a child's
 * guardian details live on their own record under Students, which is where
 * they belong until somebody gives the family a way in.
 */

import { useT } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Phone, Search, UserPlus, Users } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Field,
  HintFooter,
  Input,
  Modal,
  useToast,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { invalidateQuery } from '@/lib/queryCache';
import { listChildrenOf, listFamiliesPage, prepareFamilySearch, updateHouseholdContact } from '@/lib/db';
import { FAMILY_READY_KEY, useFamilySearch } from '@/components/admin/useFamilySearch';
import type { UserProfile } from '@/types';

/** The parent's name as the office would write it on a form. */
function fullName(parent: UserProfile): string {
  return [parent.title?.trim(), parent.firstName, parent.lastName].filter(Boolean).join(' ').trim();
}

export default function AdminFamilies() {
  const t = useT();
  const toast = useToast();
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState<UserProfile | null>(null);
  const [preparing, setPreparing] = useState(false);

  /*
   * NOT THE WHOLE SCHOOL ANY MORE.
   *
   * This screen used to read every family account on arrival and filter in
   * the browser. At 20,000 pupils that is some fifteen thousand documents
   * every time the office opens it. It now searches on the server (a dozen
   * rows per query) and, with nothing typed, pages through the families
   * twenty-five at a time. A school that has not prepared its family search
   * yet keeps the old behaviour until somebody presses the button below.
   */
  const search = useFamilySearch(term, 25);
  const typing = term.trim().length >= 2;

  const [pages, setPages] = useState<{ items: UserProfile[]; cursor?: string; hasMore: boolean }[]>([]);
  const [paging, setPaging] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const loadPage = async (fresh = false) => {
    setPaging(true);
    setPageError(null);
    try {
      const cursor = fresh ? undefined : pages.at(-1)?.cursor;
      const page = await listFamiliesPage(cursor);
      setPages((current) => (fresh ? [page] : [...current, page]));
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Could not fetch the families.');
    } finally {
      setPaging(false);
    }
  };

  useEffect(() => {
    if (search.prepared === true && !pages.length) void loadPage(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.prepared]);

  const prepare = async () => {
    setPreparing(true);
    try {
      const { families, updated } = await prepareFamilySearch();
      toast.success(t('Family search is ready'), `${families} famil${families === 1 ? 'y' : 'ies'} indexed, ${updated} updated.`);
      invalidateQuery(FAMILY_READY_KEY);
      search.reloadReady();
    } catch (error) {
      toast.error(t('Could not prepare it'), error instanceof Error ? error.message : 'Try again in a minute.');
    } finally {
      setPreparing(false);
    }
  };

  const families: UserProfile[] = typing
    ? search.results
    : search.prepared
      ? pages.flatMap((p) => p.items)
      : (search.everyone ?? []);
  const loading = typing ? search.loading : search.prepared ? paging && !pages.length : search.loading || (search.prepared === false && !search.everyone);
  const hasMore = !typing && search.prepared === true && Boolean(pages.at(-1)?.hasMore);
  const error = pageError ?? (search.error ? search.error.message : null);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('Families')}
        description={t('Every household with a sign-in, and the children on it.')}
      />

      {search.prepared === false && (
        <Alert tone="warning" title={t('Family search needs a one-time setup')} defaultOpen>
          <p>
            {t('Until then this screen loads every family at once, which gets slow as the school grows. It takes a minute and only needs doing once.')}
          </p>
          <Button className="mt-2.5" size="sm" loading={preparing} onClick={() => void prepare()}>
            {t('Prepare family search')}
          </Button>
        </Alert>
      )}

      {error && (
        <Alert tone="critical" title={t('Could not fetch the families')}>
          {error}
          <Button className="mt-2" variant="secondary" size="sm" onClick={() => void loadPage(true)}>
            {t('Try again')}
          </Button>
        </Alert>
      )}

      <Card>
        <Input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder={t('Search by surname, first name, phone or email')}
          leading={<Search size={16} aria-hidden />}
          aria-label={t('Search families')}
        />
        <HintFooter label={t('Why is a child missing from here?')}>
          {t('A household appears once the family has a sign-in. A child admitted without an email address has no sign-in yet, so they are on the roll under Students but in no household. Give the family an address on the child&rsquo;s record, or from Sign-ins, and they appear here.')}
        </HintFooter>

        <div className="mt-4">
          {loading ? (
            <Loading label={typing ? 'Searching' : 'Fetching the families'} rows={3} />
          ) : families.length === 0 ? (
            <p className="py-8 text-center text-[13.5px] text-muted">
              {typing ? 'No household matches that.' : 'No family has a sign-in yet.'}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {families.map((parent) => (
                <li key={parent.id}>
                  <button
                    type="button"
                    onClick={() => setOpen(parent)}
                    className="flex w-full items-center gap-3 py-3 text-left transition-colors hover:bg-[var(--surface-sunken)]"
                  >
                    <Avatar name={fullName(parent)} src={parent.photoURL} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-primary">
                        {fullName(parent)}
                      </span>
                      <span className="block truncate text-[12.5px] text-secondary">
                        {parent.email}
                        {parent.phone ? ` · ${parent.phone}` : ''}
                      </span>
                    </span>
                    <ChildCount parent={parent} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {hasMore && (
            <div className="mt-3 flex justify-center">
              <Button variant="outline" size="sm" loading={paging} onClick={() => void loadPage()}>
                {t('Show more families')}
              </Button>
            </div>
          )}
        </div>
      </Card>

      {open && (
        <HouseholdSheet
          parent={open}
          onClose={() => setOpen(null)}
          onChanged={() => {
            invalidateQuery('families|');
            invalidateQuery('students|');
            setOpen(null);
            // The row's phone may have changed; fetch the list again.
            if (search.prepared) void loadPage(true);
          }}
        />
      )}
    </div>
  );
}

/**
 * How many children, from the account's own list.
 *
 * Deliberately not a query. This renders once per row and the real list is a
 * read per household; the account's `childIds` is within one trigger of the
 * truth and is right for a count on a list somebody is scanning. The sheet
 * fetches the actual children when a household is opened.
 */
function ChildCount({ parent }: { parent: UserProfile }) {
  const n = (parent.childIds ?? []).length || (parent.studentId ? 1 : 0);
  return (
    <span className="shrink-0 text-[12.5px] font-semibold text-muted">
      {n === 1 ? '1 child' : `${n} children`}
    </span>
  );
}

/* ------------------------------------------------------------ one household */

function HouseholdSheet({
  parent,
  onClose,
  onChanged,
}: {
  parent: UserProfile;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [saving, setSaving] = useState(false);

  const { data: children, loading } = useAsync(() => listChildrenOf(parent.id), [parent.id], {
    handleError: true,
  });

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? '').trim();

    setSaving(true);
    try {
      const written = await updateHouseholdContact(
        parent.id,
        {
          guardianName: text('guardianName'),
          guardianPhone: text('guardianPhone'),
          address: text('address') || undefined,
        },
        user,
      );

      if (written.children === 0) {
        toast.success(t('Saved'), t('No child names this household yet, so there was nothing to write.'));
      } else {
        const where =
          written.children === 1
            ? "Written to their child's record."
            : `Written to all ${written.children} of their children's records.`;
        toast.success(
          t('The family is updated'),
          written.lockedNames === 0
            ? where
            : `${where} ${written.lockedNames} of them has a locked record, so the name on the register there is unchanged.`,
        );
      }
      onChanged();
      onClose();
    } catch (error) {
      toast.error(
        t('Could not save that'),
        error instanceof Error ? error.message : 'Check the connection and try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={fullName(parent)}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('Close')}
          </Button>
          <Button form="household-form" type="submit" loading={saving}>
            {t('Save details')}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* ------------------------------------------------- the sign-in */}
        <div className="rounded-xl border border-hairline p-3.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px]">
            <span className="inline-flex items-center gap-1.5 text-secondary">
              <Mail size={14} aria-hidden />
              {parent.email}
            </span>
            {parent.phone && (
              <span className="inline-flex items-center gap-1.5 text-secondary">
                <Phone size={14} aria-hidden />
                {parent.phone}
              </span>
            )}
            <Badge tone={parent.status === 'suspended' ? 'critical' : 'good'}>
              {parent.status === 'suspended' ? 'Suspended' : 'Can sign in'}
            </Badge>
          </div>
        </div>

        {/* -------------------------------------------------- the children */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <h3 className="inline-flex items-center gap-1.5 text-[13px] font-bold text-primary">
              <Users size={15} aria-hidden />
              {t('Children')}
            </h3>
            <Button
              variant="secondary"
              size="sm"
              icon={<UserPlus size={14} />}
              /*
               * Straight into the admit form with this household already
               * chosen — the whole point of the screen. `AdminStudents` reads
               * both parameters and preselects the family, so the sibling
               * joins this sign-in rather than starting another.
               */
              onClick={() => navigate(`/portal/admin/students?admit=1&family=${parent.id}`)}
            >
              {t('Admit a sibling')}
            </Button>
          </div>

          {loading && !children ? (
            <Loading label={t('Fetching the children')} rows={2} />
          ) : !children?.length ? (
            <p className="rounded-xl border border-dashed border-[var(--border-strong)] px-3 py-4 text-center text-[12.5px] text-muted">
              {t('No child names this account yet. Admit one above, or tick this family against a child on Sign-ins.')}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)] rounded-xl border border-hairline">
              {children.map((child) => (
                <li key={child.id}>
                  <Link
                    to={`/portal/admin/students/${child.id}`}
                    className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-[var(--surface-sunken)]"
                  >
                    <Avatar name={`${child.firstName} ${child.lastName}`} src={child.photoURL} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold text-primary">
                        {child.lastName} {child.firstName}
                      </span>
                      <span className="block truncate text-[12px] text-muted">
                        {child.className} · {child.admissionNo}
                      </span>
                    </span>
                    {child.status !== 'active' && (
                      <Badge tone="neutral">{child.status === 'graduated' ? 'Graduated' : 'Withdrawn'}</Badge>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* -------------------------------------------------- the details */}
        <form id="household-form" onSubmit={save}>
          <h3 className="mb-1 text-[13px] font-bold text-primary">{t('Contact details')}</h3>
          <HintFooter label={t('Where does this go?')}>
            {t('Contact details are kept against each child, so a parent with three children here has three copies. Saving writes all of them at once, which is what stops one child&rsquo;s record going stale when a number changes.')}
          </HintFooter>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label={t('Full name')} required>
              <Input name="guardianName" required defaultValue={fullName(parent)} />
            </Field>
            <Field label={t('Phone number')} required>
              <Input name="guardianPhone" type="tel" required defaultValue={parent.phone ?? ''} />
            </Field>
            <div className="sm:col-span-2">
              <Field label={t('Home address')}>
                <Input name="address" defaultValue={parent.address ?? ''} />
              </Field>
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
}
