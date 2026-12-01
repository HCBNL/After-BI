/**
 * One school, as a page of its own.
 *
 * WHY A PAGE AND NOT THE DIALOG IT REPLACED
 *
 * This is where the trail lives — every visit, every call, every note anybody
 * has written about this school, going back as far as it goes. A dialog was
 * the wrong container for that from the start:
 *
 *   · It has no address. You cannot send somebody "look at Miraben", cannot
 *     keep it open in a tab beside the thing you are writing, cannot come
 *     back to it with the back button.
 *   · It is short. A year of visits in a box with its own scrollbar, inside a
 *     page with another one, is a worse reading experience than any page.
 *   · It loses your place. Close it and you are back at a list that has been
 *     reloaded and re-sorted under you.
 *
 * A page fixes all three for nothing: `/…/crm/:id` is a real address, the
 * browser's own back button goes back to the list, and the history is just
 * the rest of the page.
 *
 * ONE PAGE FOR BOTH SIDES
 *
 * Field staff reach it under `/portal/field/crm/:id` and the owner under
 * `/portal/owner/crm/:id`. The difference is not the screen, it is what each
 * person may do on it: a field staff member adds visits to their own schools,
 * the owner adds notes to anybody's and is the only one who can set what a
 * trip is paid or delete a school. That is decided here AND in
 * `firestore.rules`, because a rule that only exists in the interface is not
 * a rule.
 */

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { useT } from '@/lib/i18n';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Badge, Button, Card, ConfirmDialog, EmptyState, useToast } from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { PORTAL_ROOT } from '@/lib/tiles';
import { placeLabel } from '@/lib/places';
import { whatsappLink, whatsappNumber } from '@/lib/whatsapp';
import {
  LIMITS,
  addVisit,
  deleteProspect,
  getProspect,
  listTimeline,
  prettyDay,
  setApprovedExpense,
  tripCost,
  updateProspect,
  type Me,
  type Prospect,
  type ProspectInput,
  type Visit,
  type VisitInput,
} from '@/lib/crm';
import {
  InfoLine,
  InterestDot,
  SchoolFields,
  StageBadge,
  VisitFields,
  VisitRow,
  dueTone,
  freshVisit,
  isOpen,
} from './CrmParts';

export default function CrmSchool() {
  const t = useT();
  const { prospectId = '' } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const me: Me = useMemo(
    () => ({
      uid: user?.id ?? '',
      name: user ? `${user.firstName} ${user.lastName}`.trim() : '',
      isOwner: user?.role === 'owner',
    }),
    [user],
  );
  const back = `${PORTAL_ROOT[user?.role ?? 'owner']}/crm`;

  /*
   * The school is fetched by id rather than passed in through navigation
   * state. State would be faster on the hop from the list and empty on a
   * reload, a shared link or a back-forward, and a page whose content depends
   * on how you arrived at it is not a page.
   */
  const school = useAsync(() => (prospectId ? getProspect(prospectId) : Promise.resolve(null)), [prospectId], {
    handleError: true,
    label: t('This school'),
  });

  const [current, setCurrent] = useState<Prospect | null>(null);
  useEffect(() => {
    if (school.data) setCurrent(school.data);
  }, [school.data]);

  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [visit, setVisit] = useState<VisitInput>(() => freshVisit());
  const [form, setForm] = useState<ProspectInput>({ name: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const timeline = useAsync(
    () => (current ? listTimeline(current, me) : Promise.resolve([] as Visit[])),
    [current?.id, current?.updatedAt],
    { handleError: true, label: t('The history') },
  );

  /* ------------------------------------------------------------- writing */

  const saveVisit = async (event: FormEvent) => {
    event.preventDefault();
    if (!current) return;
    setBusy(true);
    setError('');
    try {
      await addVisit(me, current, visit);
      toast.success(t('Saved'), t('Added to {name}.', { name: current.name }));
      /*
       * The newest entry is what the school's own stage and revisit date mean,
       * so a note back-dated to last month must not overwrite them. Same test
       * the dialog used, kept because it is the one that is right.
       */
      const newer = !current.lastVisitDate || visit.date >= current.lastVisitDate;
      setCurrent({
        ...current,
        updatedAt: new Date().toISOString(),
        visitCount: current.visitCount + 1,
        ...(newer
          ? {
              stage: visit.stage,
              interest: visit.interest,
              nextDate: visit.nextDate,
              lastVisitDate: visit.date,
              lastNote: visit.feedback.slice(0, LIMITS.lastNote),
            }
          : {}),
      });
      setAdding(false);
      setVisit(freshVisit({ ...current, stage: visit.stage, interest: visit.interest }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const saveSchool = async (event: FormEvent) => {
    event.preventDefault();
    if (!current) return;
    setBusy(true);
    setError('');
    try {
      await updateProspect(current, form);
      const name = form.name.trim();
      setCurrent({ ...current, ...form, name, nameLower: name.toLowerCase(), updatedAt: new Date().toISOString() });
      setEditing(false);
      toast.success(t('School updated'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!current) return;
    try {
      await deleteProspect(current);
      toast.success(t('Deleted'), t('{name} and its entries are gone.', { name: current.name }));
      navigate(back, { replace: true });
    } catch (err) {
      toast.error(t('Could not delete it'), err instanceof Error ? err.message : 'Try again.');
    }
  };

  const setExpense = async (v: Visit, amount: number | null) => {
    try {
      await setApprovedExpense(v.id, amount);
      toast.success(t('Trip amount saved'));
      timeline.reload();
    } catch (err) {
      toast.error(t('Could not save it'), err instanceof Error ? err.message : 'Try again.');
    }
  };

  /* ------------------------------------------------------------ the page */

  const backLink = (
    <Link
      to={back}
      className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-secondary transition-colors hover:text-primary"
    >
      <ArrowLeft size={15} aria-hidden /> {t('Back to the CRM')}
    </Link>
  );

  if (school.error) {
    return (
      <>
        {backLink}
        <PageHeader title={t('School')} />
        <Alert tone="critical" title={t('Could not open this school')}>
          {school.error.message}
        </Alert>
      </>
    );
  }

  if (!current) {
    return (
      <>
        {backLink}
        <PageHeader title={t('School')} />
        {school.loading ? (
          <Loading label={t('Fetching the school')} />
        ) : (
          <Card>
            <EmptyState
              icon={<MapPin size={22} />}
              title={t('That school is not here')}
              description={t('It may have been deleted, or it belongs to someone else.')}
            />
          </Card>
        )}
      </>
    );
  }

  const p = current;
  const mine = p.agentUid === me.uid;
  const canEdit = mine || me.isOwner;
  const wa = whatsappNumber(p.contactPhone);
  const spend = (timeline.data ?? []).reduce((sum, v) => sum + tripCost(v), 0);

  return (
    <>
      {backLink}

      <PageHeader
        title={p.name}
        description={
          me.isOwner
            ? t('Field staff: {name}', { name: p.agentName })
            : [p.area, placeLabel(p.countryCode, p.state)].filter(Boolean).join(', ') || undefined
        }
        actions={
          canEdit && !adding && !editing ? (
            <>
              <Button icon={<Plus size={16} />} onClick={() => setAdding(true)}>
                {mine ? t('Add visit or note') : t('Add a note')}
              </Button>
              <Button
                variant="outline"
                icon={<Pencil size={15} />}
                onClick={() => {
                  setForm({
                    name: p.name,
                    address: p.address,
                    area: p.area,
                    state: p.state,
                    category: p.category,
                    pupils: p.pupils,
                    contactName: p.contactName,
                    contactRole: p.contactRole,
                    contactPhone: p.contactPhone,
                  });
                  setEditing(true);
                }}
              >
                <span className="hidden sm:inline">{t('Edit details')}</span>
              </Button>
            </>
          ) : undefined
        }
      />

      {/* ------------------------------------------------------ where it is */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StageBadge stage={p.stage} />
        <InterestDot interest={p.interest} withLabel />
        {p.nextDate && isOpen(p) && (
          <Badge tone={dueTone(p.nextDate)} icon={<CalendarClock size={11} aria-hidden />}>
            {t('Revisit')} {prettyDay(p.nextDate)}
          </Badge>
        )}
        <span className="text-[12.5px] text-muted">
          {t('{n} entries · added {day}', { n: p.visitCount, day: prettyDay(p.createdAt.slice(0, 10)) })}
        </span>
      </div>

      {/* --------------------------------------------------------- details */}
      {editing ? (
        <Card className="mb-5">
          <form onSubmit={(e) => void saveSchool(e)} className="space-y-4">
            <SchoolFields value={form} onChange={setForm} />
            {error && <Alert tone="critical">{error}</Alert>}
            <div className="flex flex-wrap justify-end gap-2">
              {me.isOwner && (
                <Button type="button" variant="ghost" icon={<Trash2 size={15} />} onClick={() => setConfirmDelete(true)}>
                  {t('Delete this school')}
                </Button>
              )}
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                {t('Cancel')}
              </Button>
              <Button type="submit" loading={busy}>
                {t('Save details')}
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <div className="mb-5 grid gap-2 rounded-2xl border border-hairline surface-card p-4 shadow-card sm:grid-cols-2">
          {(p.address || p.area || p.state || p.countryCode) && (
            <InfoLine icon={<MapPin size={14} />}>
              {[p.address, p.area, placeLabel(p.countryCode, p.state)].filter(Boolean).join(', ')}
            </InfoLine>
          )}
          {(p.category || p.pupils) && (
            <InfoLine icon={<Users size={14} />}>
              {[p.category, p.pupils ? t('about {n} pupils', { n: p.pupils }) : ''].filter(Boolean).join(' · ')}
            </InfoLine>
          )}
          {(p.contactName || p.contactRole) && (
            <InfoLine icon={<Users size={14} />}>{[p.contactName, p.contactRole].filter(Boolean).join(', ')}</InfoLine>
          )}
          {p.contactPhone && (
            <InfoLine icon={<Phone size={14} />}>
              <a
                href={`tel:${p.contactPhone.replace(/\s/g, '')}`}
                className="font-semibold text-brand-700 hover:underline dark:text-brand-300"
              >
                {p.contactPhone}
              </a>
              {wa && (
                <a
                  href={whatsappLink(wa, `Hello${p.contactName ? ` ${p.contactName}` : ''}, this is ${me.name} from GetSchool.`)}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-2 inline-flex items-center gap-1 font-semibold text-[#128C7E] hover:underline"
                >
                  <MessageCircle size={13} aria-hidden /> {t('WhatsApp')}
                </a>
              )}
            </InfoLine>
          )}
          {me.isOwner && spend > 0 && (
            <p className="text-[12.5px] text-muted sm:col-span-2">
              {t('Trips on this school so far: ₦{amount}', { amount: spend.toLocaleString('en-NG') })}
            </p>
          )}
        </div>
      )}

      {/* ------------------------------------------------------ a new entry */}
      {adding && (
        <Card className="mb-5">
          <form onSubmit={(e) => void saveVisit(e)} className="space-y-4">
            <p className="text-[14px] font-bold text-primary">{mine ? t('New visit or note') : t('Your note')}</p>
            <VisitFields value={visit} onChange={setVisit} noteOnly={!mine} />
            {error && <Alert tone="critical">{error}</Alert>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
                {t('Cancel')}
              </Button>
              <Button type="submit" loading={busy}>
                {t('Save')}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* --------------------------------------------------------- the trail */}
      <section>
        <h2 className="mb-2.5 text-[12px] font-bold uppercase tracking-[0.08em] text-muted">{t('History')}</h2>
        {timeline.error ? (
          <Alert tone="critical">{timeline.error.message}</Alert>
        ) : !timeline.data ? (
          <Loading label={t('Fetching the history')} compact />
        ) : timeline.data.length === 0 ? (
          <Card>
            <EmptyState
              icon={<CalendarClock size={22} />}
              title={t('Nothing logged yet')}
              description={
                mine ? t('Add the first visit and it appears here.') : t('Entries appear here as they are logged.')
              }
            />
          </Card>
        ) : (
          <ul className="space-y-2.5">
            {timeline.data.map((v) => (
              <VisitRow key={v.id} v={v} onSetExpense={me.isOwner ? setExpense : undefined} />
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
        title={t('Delete {name}?', { name: p.name })}
        message={t('The school and every visit and note on it are removed for good.')}
        confirmLabel={t('Delete')}
        tone="danger"
      />
    </>
  );
}
