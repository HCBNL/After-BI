/**
 * `/portal/owner/enquiries` — every school that has asked about GetSchool.
 *
 * WHY THIS SCREEN EXISTS
 *
 * Because the front door's postbox was an email address and nothing else, and
 * an email address is a single point of failure that fails quietly. A
 * proprietor answered eleven questions of the create-school wizard on a phone,
 * pressed Send, and got "we could not send that just now, please write to
 * info@". Resend was refusing; nothing anywhere recorded that they had been on
 * the site; and the only person who could have known was the one who never
 * got the email.
 *
 * `api/enquiry.ts` now files every submission to `productEnquiries` BEFORE it
 * tries to email anybody, so a mail outage costs a confirmation message rather
 * than a lead. This is the screen that makes that worth doing. Without
 * somewhere to read them, filing them was a write nobody looked at.
 *
 * WHAT IT IS NOT
 *
 * Not a CRM. There are no notes, no owners, no reminders and no pipeline
 * value, because every one of those is a field somebody has to keep up to date
 * and none of them survives contact with a business this size. It is a list, a
 * way to call or write to the person, and four words for where the
 * conversation has got to. That is the whole of it.
 *
 * WHO CAN SEE IT
 *
 * The platform owner, and nobody else, ever. `firestore.rules` refuses the
 * collection to every school's staff: these are GetSchool's leads and a
 * competitor's prospect list, not any tenant's data.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Handshake,
  MessageCircle,
  Inbox,
  Mail,
  Phone,
  RefreshCw,
  Users,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  SegmentedControl,
  useToast,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { listProductEnquiries, listSubscribers, removeSubscriber } from '@/lib/db';
import { setEnquiryStatus } from '@/lib/db';
import { formatLongDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { ProductEnquiry } from '@/types';
import { isPartnerEnquiry, partnerNote, partnerTitle } from '@/lib/partners';

type Status = ProductEnquiry['status'];

/**
 * The four words for where a conversation has got to.
 *
 * Deliberately few. Every extra stage is a decision somebody has to make about
 * a lead before they can file it, and a stage nobody can tell apart from its
 * neighbour is a stage that never gets used.
 */
const STATUS: Record<Status, { label: string; tone: 'neutral' | 'info' | 'good' | 'warning' | 'critical' }> = {
  new: { label: 'New', tone: 'info' },
  contacted: { label: 'Contacted', tone: 'neutral' },
  trialling: { label: 'Trialling', tone: 'warning' },
  won: { label: 'Signed up', tone: 'good' },
  closed: { label: 'Closed', tone: 'critical' },
};

const ORDER: Status[] = ['new', 'contacted', 'trialling', 'won', 'closed'];

/**
 * A walkthrough booking, told apart from a sign up.
 *
 * The wizard and the calendar both write to one collection, on purpose: they
 * are the same lead arriving by two doors and a single list is the only way to
 * see all of them. The booking's requested hour is folded into the note by
 * `api/enquiry.ts`, and that first line is what tells the two apart here.
 */
function bookingLine(note: string | undefined): string | null {
  const first = (note ?? '').split('\n')[0]?.trim() ?? '';
  return /^walkthrough requested/i.test(first) ? first : null;
}

/** The note without the booking line, which is shown separately above it. */
function restOfNote(note: string | undefined): string {
  const text = (note ?? '').trim();
  if (!bookingLine(text)) return text;
  return text.split('\n').slice(1).join('\n').trim();
}

export default function OwnerEnquiries() {
  const t = useT();
  const toast = useToast();
  const [filter, setFilter] = useState<Status | 'all'>('new');
  const [busy, setBusy] = useState<string | null>(null);
  /*
   * Applied on top of what was loaded, so moving a lead along is instant.
   *
   * Reloading the whole list after every chip tap is a second of a spinner for
   * a one-field write, and on the owner's own connection it reads as the tap
   * not having registered.
   */
  const [moved, setMoved] = useState<Record<string, Status>>({});

  const { data, loading, error, reload } = useAsync(listProductEnquiries, [], {
    handleError: true,
  });

  const rows = useMemo(
    () => (data ?? []).map((row) => ({ ...row, status: moved[row.id] ?? row.status ?? 'new' })),
    [data, moved],
  );

  const counts = useMemo(() => {
    const tally: Partial<Record<Status, number>> = {};
    for (const row of rows) tally[row.status] = (tally[row.status] ?? 0) + 1;
    return tally;
  }, [rows]);

  /* Schools and Partner Programme applications arrive in the same list. */
  const [source, setSource] = useState<'all' | 'schools' | 'partners'>('all');
  const partnerCount = useMemo(() => rows.filter((row) => isPartnerEnquiry(row)).length, [rows]);
  const newPartners = useMemo(
    () => rows.filter((row) => isPartnerEnquiry(row) && row.status === 'new').length,
    [rows],
  );

  const shown = useMemo(
    () =>
      rows
        .filter((row) => filter === 'all' || row.status === filter)
        .filter((row) =>
          source === 'all' ? true : source === 'partners' ? isPartnerEnquiry(row) : !isPartnerEnquiry(row),
        ),
    [rows, filter, source],
  );

  const move = async (row: ProductEnquiry, status: Status) => {
    setBusy(row.id);
    /* Optimistic, and reverted by the catch. A chip that does nothing for a
       second is a chip somebody taps twice. */
    setMoved((current) => ({ ...current, [row.id]: status }));
    try {
      await setEnquiryStatus(row, status);
    } catch (caught) {
      setMoved((current) => {
        const next = { ...current };
        delete next[row.id];
        return next;
      });
      toast.error(
        t('Could not save that'),
        caught instanceof Error ? caught.message : 'Check the connection and try again.',
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        title={t('Enquiries')}
        description={t('Every school that has asked about GetSchool, from the wizard and the calendar, and every Partner Programme application.')}
        actions={
          <Button variant="outline" icon={<RefreshCw size={16} />} loading={loading} onClick={reload}>
            {t('Refresh')}
          </Button>
        }
      />

      <Subscribers />

      {error && (
        <Alert tone="critical" className="mb-4" title={t('Could not read the enquiries')}>
          {/permission/i.test(error.message)
            ? 'Firestore refused it. Publish the current firestore.rules and reload: only the platform owner may read this collection, and the rule that says so may be older than this build.'
            : 'Check the connection and reload.'}
        </Alert>
      )}

      {/* ------------------------------------------ new partner applications */}
      {newPartners > 0 && source !== 'partners' && (
        <Alert tone="warning" className="mb-4" title={`${newPartners} new partner ${newPartners === 1 ? 'application' : 'applications'}`}>
          <span>
            {t('From the Partners page. Call them, then mark them Contacted.')}{' '}
            <button
              type="button"
              onClick={() => {
                setSource('partners');
                setFilter('new');
              }}
              className="font-bold underline"
            >
              {t('Show them')}
            </button>
          </span>
        </Alert>
      )}

      {partnerCount > 0 && (
        <div className="mb-3 overflow-x-auto scrollbar-thin">
          <SegmentedControl
            value={source}
            onChange={(value) => setSource(value as 'all' | 'schools' | 'partners')}
            options={[
              { value: 'all', label: t('Everything') },
              { value: 'schools', label: `Schools ${rows.length - partnerCount}` },
              { value: 'partners', label: `Partners ${partnerCount}` },
            ]}
          />
        </div>
      )}

      {/* --------------------------------------------------------- the filter */}
      {rows.length > 0 && (
        <div className="mb-4 overflow-x-auto scrollbar-thin">
          <SegmentedControl
            value={filter}
            onChange={(value) => setFilter(value as Status | 'all')}
            options={[
              { value: 'all', label: `All ${rows.length}` },
              ...ORDER.filter((status) => counts[status]).map((status) => ({
                value: status,
                label: `${STATUS[status].label} ${counts[status]}`,
              })),
            ]}
          />
        </div>
      )}

      {loading ? (
        <Loading label={t('Fetching the enquiries')} variant="cards" rows={4} />
      ) : shown.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Inbox size={22} />}
            title={rows.length === 0 ? 'No enquiries yet' : `Nothing marked ${STATUS[filter as Status]?.label.toLowerCase() ?? filter}`}
            description={
              rows.length === 0
                ? 'Every school that fills in the wizard or books a walkthrough on getschool.app lands here, whether or not the email goes through.'
                : 'Switch the filter above to see the rest.'
            }
          />
        </Card>
      ) : (
        <ul className="space-y-3">
          {shown.map((row) => {
            const partner = isPartnerEnquiry(row);
            /* From the GetSchool Custom card on the Pricing page. */
            const customBuild = /^custom build enquiry/i.test((row.note ?? '').trim());
            const booking = partner ? null : bookingLine(row.note);
            const rest = partner
              ? partnerNote(row.note)
              : customBuild
                ? (row.note ?? '').trim().replace(/^custom build enquiry\.?/i, '').trim()
                : restOfNote(row.note);
            const title = partner ? partnerTitle(row.schoolName) : row.schoolName;
            const whatsapp = row.phone ? row.phone.replace(/\D/g, '').replace(/^0/, '234') : '';

            return (
              <li key={row.id}>
                <Card className={cn('p-4 sm:p-5', partner && 'border-l-4 border-l-gold-400')}>
                  {/* ---------------------------------------------- the head */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {partner ? (
                          <Handshake size={15} className="shrink-0 text-gold-600 dark:text-gold-300" aria-hidden />
                        ) : (
                          <Building2 size={15} className="shrink-0 text-brand-700 dark:text-brand-400" aria-hidden />
                        )}
                        <h2 className="min-w-0 break-words text-[15.5px] font-bold leading-snug text-primary">
                          {title}
                        </h2>
                        <Badge tone={STATUS[row.status].tone}>{STATUS[row.status].label}</Badge>
                        {partner && <Badge tone="warning">{t('Partner application')}</Badge>}
                        {customBuild && <Badge tone="good">{t('Custom build')}</Badge>}
                        {booking && <Badge tone="warning">{t('Walkthrough')}</Badge>}
                      </div>
                      <p className="mt-1 text-[13px] text-secondary">
                        {(partner
                          ? [row.contactName, row.role && `Package: ${row.role}`]
                          : [row.contactName, row.role]
                        )
                          .filter(Boolean)
                          .join(' · ') || 'No name given'}
                      </p>
                    </div>

                    <p className="shrink-0 text-[12px] text-muted">
                      {row.createdAt ? formatLongDate(row.createdAt.slice(0, 10)) : ''}
                    </p>
                  </div>

                  {/* ------------------------------------- how to reach them */}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {row.phone && (
                      <a
                        href={`tel:${row.phone.replace(/\s/g, '')}`}
                        className="tap inline-flex items-center gap-1.5 rounded-xl border border-hairline px-3.5 text-[13px] font-semibold text-primary transition-colors hover:bg-[var(--surface-sunken)]"
                      >
                        <Phone size={14} className="text-brand-700 dark:text-brand-400" aria-hidden />
                        {row.phone}
                      </a>
                    )}
                    {row.email && (
                      <a
                        href={`mailto:${row.email}?subject=${encodeURIComponent(partner ? 'Your GetSchool partner application' : `GetSchool for ${row.schoolName}`)}`}
                        className="tap inline-flex min-w-0 items-center gap-1.5 rounded-xl border border-hairline px-3.5 text-[13px] font-semibold text-primary transition-colors hover:bg-[var(--surface-sunken)]"
                      >
                        <Mail size={14} className="shrink-0 text-brand-700 dark:text-brand-400" aria-hidden />
                        <span className="truncate">{row.email}</span>
                      </a>
                    )}
                    {partner && whatsapp.length >= 10 && (
                      <a
                        href={`https://wa.me/${whatsapp}`}
                        target="_blank"
                        rel="noreferrer"
                        className="tap inline-flex items-center gap-1.5 rounded-xl border border-hairline px-3.5 text-[13px] font-semibold text-primary transition-colors hover:bg-[var(--surface-sunken)]"
                      >
                        <MessageCircle size={14} className="text-brand-700 dark:text-brand-400" aria-hidden />
                        {t('WhatsApp')}
                      </a>
                    )}
                    {row.size && (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--surface-sunken)] px-3.5 py-1.5 text-[13px] font-semibold text-secondary">
                        <Users size={14} aria-hidden />
                        {partner ? `Reaches schools via: ${row.size}` : `${row.size} pupils`}
                      </span>
                    )}
                  </div>

                  {/* --------------------------------------- what they said */}
                  {booking && (
                    <p className="mt-3 rounded-xl border border-hairline bg-[var(--surface-sunken)] px-3.5 py-2.5 text-[13px] font-semibold text-primary">
                      {booking}
                    </p>
                  )}

                  {rest && (
                    <p className="mt-3 whitespace-pre-line text-[13.5px] leading-relaxed text-secondary">
                      {rest}
                    </p>
                  )}

                  {/* ------------------------------------------ where it is */}
                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-hairline pt-3.5">
                    <span className="mr-1 text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                      {t('Mark as')}
                    </span>
                    {ORDER.map((status) => {
                      const active = row.status === status;
                      return (
                        <button
                          key={status}
                          type="button"
                          disabled={busy === row.id || active}
                          onClick={() => void move(row, status)}
                          className={cn(
                            'tap inline-flex items-center gap-1 rounded-lg px-3 text-[12.5px] font-bold transition-colors',
                            active
                              ? 'bg-brand-900 text-white dark:bg-brand-500 dark:text-brand-950'
                              : 'border border-hairline text-secondary hover:bg-[var(--surface-sunken)] hover:text-primary',
                          )}
                        >
                          {active && <Check size={12} aria-hidden />}
                          {STATUS[status].label}
                        </button>
                      );
                    })}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/**
 * Everybody who asked to hear when an article goes up.
 *
 * Under the leads, not beside them: it is a list to read and occasionally to
 * copy, not a queue to work through.
 */
function Subscribers() {
  const t = useT();
  const toast = useToast();
  const { data, loading, reload } = useAsync(listSubscribers, [], { handleError: true });
  const rows = data ?? [];
  const [open, setOpen] = useState(false);

  const copy = () => {
    void navigator.clipboard
      ?.writeText(rows.map((row) => row.email).join(', '))
      .then(() => toast.success(t('Copied'), `${rows.length} addresses are on the clipboard.`))
      .catch(() => toast.error(t('Could not copy that'), t('Select the addresses and copy them by hand.')));
  };

  const remove = async (id: string) => {
    try {
      await removeSubscriber(id);
      reload();
    } catch (caught) {
      toast.error(t('Could not remove that'), caught instanceof Error ? caught.message : 'Try again.');
    }
  };

  return (
    <Card className="mb-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold text-primary">{t('Blog subscribers')}</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            {loading ? 'Reading the list…' : `${rows.length} ${rows.length === 1 ? 'address' : 'addresses'} from the blog.`}
          </p>
        </div>
        <div className="flex gap-2">
          {rows.length > 0 && (
            <Button variant="outline" size="sm" onClick={copy}>
              {t('Copy all')}
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => setOpen((value) => !value)}>
            {open ? 'Hide' : 'Show'}
          </Button>
        </div>
      </div>

      {open && rows.length > 0 && (
        <ul className="mt-4 divide-y divide-[var(--border-hairline)]">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold text-primary">{row.email}</span>
                {row.createdAt && (
                  <span className="block text-[12px] text-muted">{formatLongDate(row.createdAt.slice(0, 10))}</span>
                )}
              </span>
              <Button variant="ghost" size="sm" onClick={() => void remove(row.id)}>
                {t('Remove')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
