/**
 * School fees, from the family's side: what this term costs, what has been
 * paid, what is left, and a receipt for every payment.
 *
 * Read-only on purpose. A family cannot pay here or mark anything paid — the
 * bursar records money when it arrives, and it shows up here the moment they
 * do. What this screen ends is the phone call to the office asking "have you
 * received my transfer?", and the lost paper receipt: every one is here, and
 * downloads as the same PDF the office prints.
 *
 * Three reads per child per term — the account, the class's schedule, the
 * payments — whatever the size of the school.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { FileText, Printer, Wallet } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Badge, Button, Card, EmptyState, ProgressBar, useToast } from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { ChildSwitcher } from '@/components/ChildSwitcher';
import { TermPicker } from '@/components/TermPicker';
import { useChildren } from '@/hooks/useChildren';
import { useAsync } from '@/hooks/useAsync';
import { useSchool } from '@/context/SchoolContext';
import { getFeeAccount, getFeeSchedule, listPayments } from '@/lib/db';
import { CHANNEL_LABEL, feeStanding, hasBankDetails, money, STATUS_LABEL, STATUS_TONE } from '@/lib/fees';
import { PayIntoCard } from '@/components/fees/PayIntoCard';
import { classLabelFor } from '@/lib/classLabel';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { Payment } from '@/types';

export default function FamilyFees() {
  const t = useT();
  const { children, selected, selectedId, select, loading: loadingChildren } = useChildren();
  const { startedTerms, terms, currentTerm, classes, settings } = useSchool();
  const toast = useToast();
  const available = startedTerms.length ? startedTerms : terms;
  const [termId, setTermId] = useState(currentTerm?.id ?? available.at(-1)?.id ?? '');
  const term = terms.find((t) => t.id === termId);
  const [busy, setBusy] = useState<string | null>(null);

  const { data, error } = useAsync(
    async () => {
      if (!selected || !term) return null;
      const account = await getFeeAccount(term.id, selected.id).catch(() => null);
      const classId = account?.classId ?? selected.classId;
      const [schedule, payments] = await Promise.all([
        getFeeSchedule(term.id, classId).catch(() => null),
        listPayments({ termId: term.id, studentId: selected.id }),
      ]);
      return { account, schedule, payments, classId };
    },
    [selectedId, termId],
    { key: `${selectedId}|${termId}`, handleError: true, label: t('The fees') },
  );

  const standing = useMemo(() => (data ? feeStanding(data.schedule, data.account) : null), [data]);
  const className = data ? classLabelFor(classes.find((c) => c.id === data.classId)?.name ?? selected?.className ?? '', classes) : '';

  const receipt = async (payment: Payment) => {
    setBusy(payment.id);
    try {
      const { saveReceiptPdf } = await import('@/lib/receiptPdf');
      await saveReceiptPdf({ payment, school: settings, className, standing: standing ?? undefined });
    } catch (e) {
      toast.error(t('Could not build the receipt'), e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const statement = async () => {
    if (!data || !standing || !selected || !term) return;
    setBusy('statement');
    try {
      const { saveStatementPdf } = await import('@/lib/feesPdf');
      await saveStatementPdf({
        school: settings,
        pupil: { name: `${selected.lastName} ${selected.firstName}`, admissionNo: selected.admissionNo },
        className,
        termName: `${term.name} ${term.sessionName}`,
        schedule: data.schedule,
        account: data.account,
        standing,
        payments: data.payments,
      });
    } catch (e) {
      toast.error(t('Could not build the statement'), e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader title={t('School fees')} description={t('What this term costs, what has been paid, and a receipt for every payment.')} />

      <div className="mb-5 space-y-3">
        {children.length > 1 && <ChildSwitcher children={children} selectedId={selectedId} onSelect={select} loading={loadingChildren} />}
        <div className="max-w-md">
          <TermPicker terms={available} value={termId} onChange={setTermId} label={null} />
        </div>
      </div>

      {!selected || (!data && !error) ? (
        <Loading label={t('Fetching the fees')} />
      ) : error ? (
        <Card>
          <EmptyState icon={<Wallet size={22} />} title={t('The fees could not be loaded')} description={t('Check the connection and try again. If it keeps happening, ask the school office.')} />
        </Card>
      ) : data && standing ? (
        <div className="space-y-5">
          {standing.status === 'no-fees' ? (
            <Card>
              <EmptyState
                icon={<Wallet size={22} />}
                title={t('No fees published yet')}
                description={`The school has not set the ${term?.name ?? ''} fees for ${className} yet. Payments already recorded are listed below.`}
              />
            </Card>
          ) : (
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] font-bold uppercase tracking-wide text-muted">
                    {selected.firstName} · {className} · {term?.name}
                  </p>
                  <p className="mt-2 text-[13px] text-secondary">{standing.balance < 0 ? 'Paid ahead by' : standing.balance === 0 ? 'Nothing left to pay' : 'Left to pay'}</p>
                  <p className="text-[34px] font-extrabold leading-tight tabular-nums text-primary">
                    {money(Math.abs(standing.balance))}
                  </p>
                </div>
                <Badge tone={standing.overdue ? 'critical' : STATUS_TONE[standing.status]}>
                  {t(standing.overdue ? 'Overdue' : STATUS_LABEL[standing.status])}
                </Badge>
              </div>
              <ProgressBar
                className="mt-3"
                value={standing.percent}
                tone={standing.balance <= 0 ? 'good' : 'brand'}
                label={`${money(standing.paid)} paid of ${money(standing.payable)}`}
                showValue
              />
              {data.schedule?.dueDate && standing.balance > 0 && (
                <p className={cn('mt-2 text-[12.5px]', standing.overdue ? 'font-semibold text-status-critical' : 'text-muted')}>
                  {standing.overdue ? 'Was due' : 'Due'} {formatDate(data.schedule.dueDate)}
                </p>
              )}

              <Button
                className="mt-4"
                size="sm"
                variant="outline"
                icon={<FileText size={14} />}
                loading={busy === 'statement'}
                onClick={() => void statement()}
              >
                {t('Download statement (PDF)')}
              </Button>

              <dl className="mt-5 space-y-2 border-t border-hairline pt-4 text-[13.5px]">
                {(data.schedule?.items ?? []).map((item) => (
                  <div key={item.label} className="flex justify-between gap-3">
                    <dt className="text-secondary">{item.label}</dt>
                    <dd className="tabular-nums text-primary">{money(item.amount)}</dd>
                  </div>
                ))}
                {standing.discount > 0 && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-secondary">{t('Discount')}{data.account?.discountNote ? ` · ${data.account.discountNote}` : ''}</dt>
                    <dd className="tabular-nums text-status-good">− {money(standing.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-3 border-t border-hairline pt-2 font-semibold">
                  <dt className="text-primary">{t('Total for the term')}</dt>
                  <dd className="tabular-nums text-primary">{money(standing.payable)}</dd>
                </div>
              </dl>
            </Card>
          )}

          {/*
            The account, directly under the balance and above the receipts.

            That order is the order of the questions a parent arrives with:
            how much is left, where do I send it, has what I already sent
            arrived. It was missing the middle one entirely, and the answer
            was a phone call to the office.

            Only while something is owed. A parent who has paid in full, or
            paid ahead, does not need an account number put in front of them —
            and a school that takes cash has nothing to show here at all.
          */}
          {hasBankDetails(settings.bank) && standing.balance > 0 && <PayIntoCard bank={settings.bank} />}

          <Card padded={false}>
            <p className="border-b border-hairline px-4 py-3 text-[14px] font-bold text-primary sm:px-5">{t('Payments and receipts')}</p>
            {data.payments.length === 0 ? (
              <p className="px-5 py-8 text-center text-[13.5px] text-muted">
                {t('No payment recorded this term.')}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {data.payments.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-[14.5px] font-semibold tabular-nums', p.status === 'reversed' ? 'text-muted line-through' : 'text-primary')}>
                        {money(p.amount)}
                      </span>
                      {/* Not truncated: the receipt number is what a parent quotes to the office. */}
                      <span className="block text-[12.5px] text-muted">
                        {formatDate(p.paidAt)} · {t(CHANNEL_LABEL[p.channel])} · <span className="whitespace-nowrap">{p.reference}</span>
                      </span>
                      {p.status === 'reversed' && (
                        <span className="block text-[12px] text-status-critical">{t('Reversed by the school:')} {p.reversalReason}</span>
                      )}
                    </span>
                    <Button size="sm" variant="outline" icon={<Printer size={14} />} loading={busy === p.id} onClick={() => void receipt(p)}>
                      {t('Receipt')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Alert tone="info" title={t('Paid, but it is not showing?')}>
            {t('Payments appear once the school office records them — usually the same day. If a transfer is not here after that, send the office your transfer reference.')}
          </Alert>
        </div>
      ) : null}
    </>
  );
}
