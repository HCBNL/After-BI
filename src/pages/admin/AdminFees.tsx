/**
 * School fees — the bursary, in three tabs.
 *
 *   Accounts      a class, in register order: what each pupil is charged, has
 *                 paid and still owes. Open a pupil to record money, give a
 *                 discount, print or WhatsApp a receipt, or reverse a mistake.
 *   Fee schedule  what each class pays this term, item by item. Changing it
 *                 changes every balance in that class at once — nothing is
 *                 stored per pupil except what they paid.
 *   Collections   the day book: money in between two dates, by channel.
 *
 * Every read is one class for one term, one pupil, or a few days of
 * payments. None of it grows with the size of the school or its age.
 */

import { useT } from '@/lib/i18n';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Banknote, CalendarRange, Download, FileText, ListChecks, MessageCircle, Plus, Printer, Receipt, Search, Trash2, Undo2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  ProgressBar,
  SegmentedControl,
  Select,
  StatTile,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { ClassPicker, type ClassFilter } from '@/components/ClassPicker';
import { TermPicker } from '@/components/TermPicker';
import { useAsync, useDebounced } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useSchool } from '@/context/SchoolContext';
import {
  COLLECTIONS_CAP,
  getFeeSchedule,
  getGuardian,
  listClassFees,
  listCollections,
  listFeeSchedules,
  listPayments,
  recordPayment,
  reversePayment,
  saveFeeSchedule,
  setFeeDiscount,
} from '@/lib/db';
import { CHANNEL_LABEL, feeStanding, money, STATUS_LABEL, STATUS_TONE, sumItems, parseNaira, type FeeStanding } from '@/lib/fees';
import { broadsheetName, sortForBroadsheet } from '@/lib/rosterOrder';
import { classLabel, classLabelFor } from '@/lib/classLabel';
import { downloadCsv, datedFilename } from '@/lib/download';
import { whatsappLink, whatsappNumber } from '@/lib/whatsapp';
import { cn } from '@/lib/cn';
import type { FeeRecord, FeeSchedule, Payment, SchoolSettings, Student, Term } from '@/types';
import { Hint } from '@/components/ui/Hint';

const today = () => new Date().toISOString().slice(0, 10);

export default function AdminFees() {
  const t = useT();
  const { terms, currentTerm, classes } = useSchool();
  const [tab, setTab] = useState('accounts');
  const [termId, setTermId] = useState(currentTerm?.id ?? terms.at(-1)?.id ?? '');
  const [filter, setFilter] = useState<ClassFilter>({});
  const term = terms.find((t) => t.id === termId);

  return (
    <>
      <PageHeader
        title={t('School fees')}
        description={t('What each class is charged, what each pupil has paid, and the receipts — families see the same figures in their portal.')}
      />
      <Tabs
        className="mb-5"
        active={tab}
        onChange={setTab}
        items={[
          { id: 'accounts', label: t('Accounts'), icon: <ListChecks size={14} /> },
          { id: 'schedule', label: t('Fee schedule'), icon: <Receipt size={14} /> },
          { id: 'collections', label: t('Collections'), icon: <Banknote size={14} /> },
        ]}
      />

      {tab !== 'collections' && (
        <div className="mb-4 grid gap-3 md:grid-cols-2">
          <TermPicker terms={terms} value={termId} onChange={setTermId} label={t('Term')} />
          <ClassPicker classes={classes} value={filter} onChange={setFilter} label={t('Class')} />
        </div>
      )}

      {tab === 'accounts' && term && <Accounts term={term} classId={filter.classId ?? ''} onSetFees={() => setTab('schedule')} />}
      {tab === 'schedule' && term && <Schedule term={term} classId={filter.classId ?? ''} onPick={(id) => setFilter({ classId: id })} />}
      {tab === 'collections' && <Collections />}
    </>
  );
}

/* ================================================================ accounts */

interface Line {
  student: Student;
  account: FeeRecord | null;
  standing: FeeStanding;
}

function Accounts({ term, classId, onSetFees }: { term: Term; classId: string; onSetFees: () => void }) {
  const t = useT();
  const { classes } = useSchool();
  const [show, setShow] = useState<'all' | 'owing' | 'paid'>('all');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Line | null>(null);

  const { data, reload } = useAsync(
    async () => (classId ? listClassFees(term.id, classId) : null),
    [term.id, classId],
    { key: `${term.id}|${classId}`, label: t('The class accounts') },
  );

  const lines: Line[] = useMemo(() => {
    if (!data) return [];
    const byStudent = new Map(data.accounts.map((a) => [a.studentId, a]));
    return sortForBroadsheet(data.students).map((student) => {
      const account = byStudent.get(student.id) ?? null;
      return { student, account, standing: feeStanding(data.schedule, account) };
    });
  }, [data]);

  const shown = lines.filter(({ student, standing }) => {
    if (show === 'owing' && standing.balance <= 0) return false;
    if (show === 'paid' && standing.balance > 0) return false;
    const q = search.trim().toLowerCase();
    return !q || broadsheetName(student).toLowerCase().includes(q) || student.admissionNo.toLowerCase().includes(q);
  });

  const totals = lines.reduce(
    (t, { standing }) => ({
      expected: t.expected + standing.payable,
      collected: t.collected + standing.paid,
      outstanding: t.outstanding + Math.max(0, standing.balance),
      cleared: t.cleared + (standing.balance <= 0 && standing.status !== 'no-fees' ? 1 : 0),
    }),
    { expected: 0, collected: 0, outstanding: 0, cleared: 0 },
  );
  const cls = classes.find((c) => c.id === classId);

  const { settings } = useSchool();
  const toast = useToast();
  const [printing, setPrinting] = useState(false);
  /* The list as filtered on screen: "Owing" prints the chase list. */
  const printList = async () => {
    setPrinting(true);
    try {
      const { saveClassFeesPdf } = await import('@/lib/feesPdf');
      await saveClassFeesPdf({
        school: settings,
        classTitle: classLabel(cls),
        termName: `${term.name} ${term.sessionName}`,
        lines: shown.map(({ student, standing }) => ({ admissionNo: student.admissionNo, name: broadsheetName(student), standing })),
      });
    } catch (error) {
      toast.error(t('Could not build the PDF'), error instanceof Error ? error.message : 'Try again.');
    } finally {
      setPrinting(false);
    }
  };

  const exportList = () =>
    downloadCsv(datedFilename(`fees-${(cls?.name ?? 'class').replace(/\s/g, '')}-${term.name.replace(/\s/g, '')}`), [
      ['Admission No.', 'Name', 'Fees', 'Discount', 'Paid', 'Balance', 'Status'],
      ...lines.map(({ student, standing }) => [
        student.admissionNo,
        broadsheetName(student),
        standing.total,
        standing.discount,
        standing.paid,
        standing.balance,
        STATUS_LABEL[standing.status],
      ]),
    ]);

  if (!classId) {
    return (
      <Card>
        <EmptyState icon={<ListChecks size={22} />} title={t('Choose a class')} description={t('Every pupil in it, with what they owe and what they have paid.')} />
      </Card>
    );
  }
  if (!data) return <Loading label={t('Fetching the class')} />;

  return (
    <>
      {!data.schedule && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 px-1">
          <p className="text-[13px] font-semibold text-status-warning">{t('No fees set for')} {classLabel(cls)} this term</p>
          <Button size="sm" variant="secondary" onClick={onSetFees}>
            {t('Set the fees')}
          </Button>
        </div>
      )}

      <div className="gs-tiles mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t('Expected')} value={money(totals.expected)} hint={data.schedule ? `${money(data.schedule.total)} each` : undefined} />
        <StatTile label={t('Collected')} value={money(totals.collected)} tone="good" />
        <StatTile label={t('Outstanding')} value={money(totals.outstanding)} tone={totals.outstanding ? 'warning' : 'good'} />
        <StatTile label={t('Paid in full')} value={`${totals.cleared} / ${lines.length}`} />
      </div>

      <Card padded={false}>
        <div className="flex flex-col gap-3 border-b border-hairline p-4 sm:flex-row sm:items-center">
          <SegmentedControl
            size="sm"
            value={show}
            onChange={setShow}
            options={[
              { value: 'all', label: t('Everyone') },
              { value: 'owing', label: t('Owing') },
              { value: 'paid', label: t('Paid') },
            ]}
          />
          <div className="min-w-0 flex-1">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Name or admission no.')}
              leading={<Search size={16} aria-hidden />}
              aria-label={t('Find a pupil')}
            />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" icon={<FileText size={14} />} loading={printing} onClick={() => void printList()} disabled={!shown.length}>
              PDF
            </Button>
            <Button variant="outline" size="sm" icon={<Download size={14} />} onClick={() => void exportList()}>
              CSV
            </Button>
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="px-5 py-8 text-center text-[13.5px] text-muted">{t('Nobody here matches that.')}</p>
        ) : (
          <ul className="divide-y divide-[var(--border-hairline)]">
            {shown.map((line) => (
              <li key={line.student.id}>
                <button
                  type="button"
                  onClick={() => setOpen(line)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-sunken)] sm:px-5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold text-primary">{broadsheetName(line.student)}</span>
                    <span className="block truncate text-[12.5px] text-muted">
                      {line.student.admissionNo} {t('· paid')} {money(line.standing.paid)} {t('of')} {money(line.standing.payable)}
                      {line.standing.discount ? ` · discount ${money(line.standing.discount)}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className={cn('block text-[14.5px] font-bold tabular-nums', line.standing.balance > 0 ? 'text-primary' : 'text-status-good')}>
                      {line.standing.balance > 0 ? money(line.standing.balance) : line.standing.status === 'no-fees' ? '—' : 'Cleared'}
                    </span>
                    <Badge tone={line.standing.overdue ? 'critical' : STATUS_TONE[line.standing.status]}>
                      {t(line.standing.overdue ? 'Overdue' : STATUS_LABEL[line.standing.status])}
                    </Badge>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {open && (
        <AccountSheet
          term={term}
          line={lines.find((l) => l.student.id === open.student.id) ?? open}
          schedule={data.schedule}
          className={classLabel(cls)}
          onChanged={reload}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

/* ---------------------------------------------------------- one pupil */

async function printReceipt(payment: Payment, className: string, standing: FeeStanding | undefined, school: SchoolSettings) {
  const { saveReceiptPdf } = await import('@/lib/receiptPdf');
  return saveReceiptPdf({ payment, school, className, standing });
}

function AccountSheet({
  term,
  line,
  schedule,
  className,
  onChanged,
  onClose,
}: {
  term: Term;
  line: Line;
  schedule: FeeSchedule | null;
  className: string;
  onChanged: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const { user } = useAuth();
  const { settings } = useSchool();
  const toast = useToast();
  const { student, standing, account } = line;

  const { data: payments, reload } = useAsync(() => listPayments({ termId: term.id, studentId: student.id }), [term.id, student.id], {
    key: `${term.id}|${student.id}|${account?.paid ?? 0}`,
    label: t('The payments'),
  });
  const { data: guardian } = useAsync(() => getGuardian(student.id).catch(() => null), [student.id], { key: student.id, handleError: true });

  const [amount, setAmount] = useState('');
  const [channel, setChannel] = useState<Payment['channel']>('bank-transfer');
  const [paidAt, setPaidAt] = useState(today());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [issued, setIssued] = useState<Payment | null>(null);
  const [discounting, setDiscounting] = useState(false);
  const [discount, setDiscount] = useState(String(account?.discount ?? ''));
  const [discountNote, setDiscountNote] = useState(account?.discountNote ?? '');
  const [reversing, setReversing] = useState<Payment | null>(null);
  const [reason, setReason] = useState('');

  const refresh = () => {
    onChanged();
    reload();
  };

  const record = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setBusy('pay');
    try {
      const payment = await recordPayment({ term, student, amount, channel, paidAt, note }, user);
      setIssued(payment);
      setAmount('');
      setNote('');
      toast.success(`Receipt ${payment.reference} issued`, `${money(payment.amount)} for ${payment.studentName}.`);
      refresh();
    } catch (error) {
      toast.error(t('Not recorded'), error instanceof Error ? error.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  const saveDiscount = async () => {
    if (!user) return;
    setBusy('discount');
    try {
      await setFeeDiscount({ term, student, amount: discount || 0, note: discountNote }, user);
      toast.success(t('Discount saved'));
      setDiscounting(false);
      refresh();
    } catch (error) {
      toast.error(t('Not saved'), error instanceof Error ? error.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  const reverse = async () => {
    if (!user || !reversing) return;
    setBusy('reverse');
    try {
      await reversePayment(reversing, reason, user);
      toast.success(`${reversing.reference} reversed`);
      setReversing(null);
      setReason('');
      refresh();
    } catch (error) {
      toast.error(t('Not reversed'), error instanceof Error ? error.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  const receipt = async (payment: Payment) => {
    setBusy(`r:${payment.id}`);
    try {
      await printReceipt(payment, className, standing, settings);
    } catch (error) {
      toast.error(t('Could not build the receipt'), error instanceof Error ? error.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  const statement = async () => {
    setBusy('statement');
    try {
      const { saveStatementPdf } = await import('@/lib/feesPdf');
      await saveStatementPdf({
        school: settings,
        pupil: { name: broadsheetName(student), admissionNo: student.admissionNo },
        className,
        termName: `${term.name} ${term.sessionName}`,
        schedule,
        account,
        standing,
        payments: payments ?? [],
      });
    } catch (error) {
      toast.error(t('Could not build the statement'), error instanceof Error ? error.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  const number = whatsappNumber(guardian?.guardianPhone);
  const waFor = (payment: Payment) =>
    whatsappLink(
      number,
      `Good day${guardian?.guardianName ? ` ${guardian.guardianName}` : ''}. ${settings.name} has received ${money(payment.amount)} for ${student.firstName}'s ${term.name} school fees (receipt ${payment.reference}). Balance now: ${money(Math.max(0, standing.balance))}. Thank you.`,
    );

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={broadsheetName(student)}
      description={`${student.admissionNo} · ${className} · ${term.name}`}
      footer={
        <Button variant="ghost" onClick={onClose}>
          {t('Close')}
        </Button>
      }
    >
      <div className="space-y-5">
        {/* ---------------------------------------------------- standing */}
        <div className="rounded-xl border border-hairline p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-wide text-muted">{standing.balance < 0 ? 'Paid ahead' : 'Balance'}</p>
              <p className="mt-1 text-[28px] font-extrabold leading-none tabular-nums text-primary">{money(Math.abs(standing.balance))}</p>
            </div>
            <Badge tone={standing.overdue ? 'critical' : STATUS_TONE[standing.status]}>
              {t(standing.overdue ? 'Overdue' : STATUS_LABEL[standing.status])}
            </Badge>
          </div>
          <ProgressBar className="mt-3" value={standing.percent} tone={standing.balance <= 0 ? 'good' : 'brand'} />
          <dl className="mt-3 space-y-1.5 text-[13px]">
            {(schedule?.items ?? []).map((item) => (
              <div key={item.label} className="flex justify-between gap-3">
                <dt className="text-secondary">{item.label}</dt>
                <dd className="tabular-nums text-primary">{money(item.amount)}</dd>
              </div>
            ))}
            {standing.discount > 0 && (
              <div className="flex justify-between gap-3">
                <dt className="text-secondary">{t('Discount')}{account?.discountNote ? ` · ${account.discountNote}` : ''}</dt>
                <dd className="tabular-nums text-status-good">− {money(standing.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 border-t border-hairline pt-1.5">
              <dt className="text-secondary">{t('Paid so far')}</dt>
              <dd className="font-semibold tabular-nums text-primary">{money(standing.paid)}</dd>
            </div>
          </dl>
          {!discounting ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button type="button" className="text-[12.5px] font-semibold text-brand-700 hover:underline dark:text-brand-400" onClick={() => setDiscounting(true)}>
                {standing.discount ? 'Change the discount' : 'Give a discount'}
              </button>
              <Button size="sm" variant="outline" icon={<FileText size={14} />} loading={busy === 'statement'} disabled={!payments} onClick={() => void statement()}>
                {t('Statement PDF')}
              </Button>
            </div>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-[140px_1fr_auto] sm:items-end">
              <Field label={t('Discount (₦)')}>
                <Input aria-label={t('Discount (₦)')} inputMode="numeric" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
              </Field>
              <Field label={t('Why')}>
                <Input aria-label={t('Why')} value={discountNote} onChange={(e) => setDiscountNote(e.target.value)} placeholder={t('Scholarship, sibling, staff child…')} />
              </Field>
              <Button onClick={() => void saveDiscount()} loading={busy === 'discount'}>
                {t('Save')}
              </Button>
            </div>
          )}
        </div>

        {/* ------------------------------------------------- record money */}
        <form onSubmit={record} className="rounded-xl border border-hairline p-4">
          <h3 className="mb-3 text-[14px] font-bold text-primary">{t('Record a payment')}</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t('Amount (₦)')}>
              <Input
                aria-label={t('Amount (₦)')}
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={standing.balance > 0 ? String(standing.balance) : '0'}
                required
              />
            </Field>
            <Field label={t('Paid by')}>
              <Select aria-label={t('Paid by')} value={channel} onChange={(e) => setChannel(e.target.value as Payment['channel'])}>
                {Object.entries(CHANNEL_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {t(label)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('Date paid')}>
              <Input aria-label={t('Date paid')} type="date" value={paidAt} max={today()} onChange={(e) => setPaidAt(e.target.value)} />
            </Field>
          </div>
          <Field label={t('Note')} className="mt-3">
            <Input aria-label={t('Note')} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Teller or transfer reference (optional)')} />
          </Field>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {amount && Number.isFinite(parseNaira(amount)) && (
              <span className="text-[12.5px] text-muted">
                {t('Balance after:')} {money(Math.max(0, standing.balance - parseNaira(amount)))}
              </span>
            )}
            <Button type="submit" className="ml-auto" icon={<Plus size={15} />} loading={busy === 'pay'}>
              {t('Record and issue receipt')}
            </Button>
          </div>
          {issued && (
            <div className="mt-3 rounded-xl border border-hairline p-3">
              <p className="text-[13px] font-semibold text-status-good">{t('Receipt')} {issued.reference} {t('issued')}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" icon={<Printer size={14} />} onClick={() => void receipt(issued)} loading={busy === `r:${issued.id}`}>
                  {t('Receipt PDF')}
                </Button>
                <a
                  href={waFor(issued)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#1f8f4e] px-3 text-[13px] font-semibold text-white hover:bg-[#1a7a43]"
                >
                  <MessageCircle size={14} /> {t('Tell the parent on WhatsApp')}
                </a>
              </div>
            </div>
          )}
        </form>

        {/* ----------------------------------------------------- history */}
        <div>
          <h3 className="mb-2 text-[14px] font-bold text-primary">{t('Payments this term')}</h3>
          {!payments ? (
            <Loading label={t('Fetching payments')} compact />
          ) : payments.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-strong)] px-3 py-4 text-center text-[13px] text-muted">
              {t('Nothing paid yet this term.')}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)] rounded-xl border border-hairline">
              {payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-[13.5px] font-semibold tabular-nums', p.status === 'reversed' ? 'text-muted line-through' : 'text-primary')}>
                      {money(p.amount)} · {t(CHANNEL_LABEL[p.channel])}
                    </span>
                    <span className="block text-[12px] text-muted">
                      {p.reference} · {p.paidAt} · {p.recordedByName}
                      {p.status === 'reversed' && ` · reversed: ${p.reversalReason}`}
                    </span>
                  </span>
                  {p.status === 'reversed' && <Badge tone="critical">{t('Reversed')}</Badge>}
                  <Button size="sm" variant="ghost" icon={<Printer size={14} />} onClick={() => void receipt(p)} loading={busy === `r:${p.id}`}>
                    {t('Receipt')}
                  </Button>
                  {p.status === 'recorded' && (
                    <Button size="sm" variant="ghost" icon={<Undo2 size={14} />} onClick={() => setReversing(p)}>
                      {t('Reverse')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {reversing && (
        <Modal
          open
          onClose={() => setReversing(null)}
          size="sm"
          title={`Reverse ${reversing.reference}?`}
          description={`${money(reversing.amount)} comes off ${reversing.studentName}'s paid total. The receipt is kept, marked reversed.`}
          footer={
            <>
              <Button variant="ghost" onClick={() => setReversing(null)}>
                {t('Cancel')}
              </Button>
              <Button variant="danger" disabled={!reason.trim()} loading={busy === 'reverse'} onClick={() => void reverse()}>
                {t('Reverse it')}
              </Button>
            </>
          }
        >
          <Field label={t('Why?')} required>
            <Textarea aria-label={t('Why?')} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('Recorded against the wrong child.')} autoFocus />
          </Field>
        </Modal>
      )}
    </Modal>
  );
}

/* ================================================================ schedule */

const STARTER = ['Tuition', 'Development levy', 'PTA', 'Books'];

function Schedule({ term, classId, onPick }: { term: Term; classId: string; onPick: (id: string) => void }) {
  const t = useT();
  const { user } = useAuth();
  const { classes } = useSchool();
  const toast = useToast();
  const cls = classes.find((c) => c.id === classId);

  const overview = useAsync(() => listFeeSchedules(term.id), [term.id], { key: term.id, label: t('The fee schedules') });
  const current = useAsync(async () => (classId ? getFeeSchedule(term.id, classId) : null), [term.id, classId], {
    key: `${term.id}|${classId}`,
    label: t('The fee schedule'),
  });

  const [items, setItems] = useState<{ label: string; amount: string }[]>([]);
  const [dueDate, setDueDate] = useState('');
  const [alsoFor, setAlsoFor] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (current.data === undefined) return;
    const saved = current.data;
    setItems(saved ? saved.items.map((i) => ({ label: i.label, amount: String(i.amount) })) : STARTER.map((label) => ({ label, amount: '' })));
    setDueDate(saved?.dueDate ?? '');
    setAlsoFor([]);
  }, [current.data]);

  const siblings = useMemo(
    () => (cls ? classes.filter((c) => c.section === cls.section && c.id !== cls.id).sort((a, b) => a.levelOrder - b.levelOrder) : []),
    [classes, cls],
  );
  const total = sumItems(items.map((i) => ({ label: i.label, amount: parseNaira(i.amount) || 0 })));

  const save = async () => {
    if (!user || !cls) return;
    setSaving(true);
    try {
      const n = await saveFeeSchedule({ termId: term.id, classIds: [cls.id, ...alsoFor], items, dueDate: dueDate || undefined }, user);
      toast.success(t('Fees saved'), `${n} class${n === 1 ? '' : 'es'} · ${money(total)} each. Every balance is updated.`);
      overview.reload();
      current.reload();
    } catch (error) {
      toast.error(t('Not saved'), error instanceof Error ? error.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  const byClass = new Map((overview.data ?? []).map((s) => [s.classId, s]));
  const ordered = [...classes].sort((a, b) => a.levelOrder - b.levelOrder);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <Card padded={false}>
        <p className="border-b border-hairline px-4 py-3 text-[13px] font-semibold text-secondary">{term.name} {t('— every class')}</p>
        <ul className="divide-y divide-[var(--border-hairline)]">
          {ordered.map((c) => {
            const s = byClass.get(c.id);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onPick(c.id)}
                  className={cn('flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-[var(--surface-sunken)]', c.id === classId && 'bg-[var(--surface-sunken)]')}
                >
                  <span className="text-[13.5px] font-semibold text-primary">{classLabel(c)}</span>
                  <span className={cn('text-[13px] tabular-nums', s ? 'font-semibold text-primary' : 'text-muted')}>{s ? money(s.total) : 'Not set'}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card>
        {!cls ? (
          <EmptyState icon={<Receipt size={22} />} title={t('Choose a class')} description={t('Pick one on the left to set what it pays this term.')} />
        ) : current.data === undefined ? (
          <Loading label={t('Fetching the fees')} />
        ) : (
          <>
            <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-primary">
              {classLabel(cls)} · {term.name}
              <Hint label={t('About class fees')}>
                {t('Changing this changes every balance in the class at once. Payments already recorded are untouched.')}
              </Hint>
            </h3>
            <div className="mt-4 space-y-2">
              {items.map((item, i) => (
                <div key={i} className="grid grid-cols-[1fr_140px_auto] items-center gap-2">
                  <Input
                    value={item.label}
                    onChange={(e) => setItems((all) => all.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                    placeholder={t('Item')}
                    aria-label={`Item ${i + 1}`}
                  />
                  <Input
                    inputMode="numeric"
                    value={item.amount}
                    onChange={(e) => setItems((all) => all.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))}
                    placeholder="₦"
                    aria-label={`Amount ${i + 1}`}
                  />
                  <button type="button" aria-label={t('Remove')} onClick={() => setItems((all) => all.filter((_, j) => j !== i))} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-[var(--surface-sunken)]">
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              <Button size="sm" variant="ghost" icon={<Plus size={14} />} onClick={() => setItems((all) => [...all, { label: '', amount: '' }])}>
                {t('Add an item')}
              </Button>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-hairline pt-3">
              <span className="text-[13px] font-semibold text-secondary">{t('Total per pupil')}</span>
              <span className="text-[18px] font-extrabold tabular-nums text-primary">{money(total)}</span>
            </div>
            <Field label={t('Due date (optional)')} className="mt-3 max-w-[220px]">
              <Input aria-label={t('Due date (optional)')} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </Field>
            {siblings.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-[12.5px] font-semibold text-secondary">{t('Same fees for')}</p>
                <div className="flex flex-wrap gap-2">
                  {siblings.map((c) => {
                    const on = alsoFor.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setAlsoFor((all) => (on ? all.filter((x) => x !== c.id) : [...all, c.id]))}
                        className={cn(
                          'rounded-full border px-3 py-1 text-[12.5px] font-semibold transition-colors',
                          on ? 'border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-900/40 dark:text-brand-200' : 'border-hairline text-secondary hover:bg-[var(--surface-sunken)]',
                        )}
                      >
                        {classLabel(c)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="mt-5 flex justify-end">
              <Button onClick={() => void save()} loading={saving}>
                {t('Save fees')}{alsoFor.length ? ` for ${alsoFor.length + 1} classes` : ''}
              </Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

/* ============================================================= collections */

function Collections() {
  const t = useT();
  const { classes } = useSchool();
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const range = useDebounced(`${from}|${to}`, 300);

  const { data } = useAsync(
    async () => {
      const [a, b] = range.split('|');
      return a && b && a <= b ? listCollections(a, b) : [];
    },
    [range],
    { key: range, label: t('The collections') },
  );

  const good = (data ?? []).filter((p) => p.status === 'recorded');
  const byChannel = Object.keys(CHANNEL_LABEL).map((ch) => ({
    channel: ch as Payment['channel'],
    total: good.filter((p) => p.channel === ch).reduce((s, p) => s + p.amount, 0),
  }));
  const total = good.reduce((s, p) => s + p.amount, 0);

  const { settings } = useSchool();
  const toast = useToast();
  const [printing, setPrinting] = useState(false);
  const printDay = async () => {
    setPrinting(true);
    try {
      const { saveDayBookPdf } = await import('@/lib/feesPdf');
      await saveDayBookPdf({
        school: settings,
        from,
        to,
        payments: (data ?? []).map((p) => ({ ...p, classLabel: classLabelFor(classes.find((c) => c.id === p.classId)?.name ?? '', classes) })),
      });
    } catch (error) {
      toast.error(t('Could not build the PDF'), error instanceof Error ? error.message : 'Try again.');
    } finally {
      setPrinting(false);
    }
  };

  const exportDay = () =>
    downloadCsv(datedFilename(`collections-${from}-to-${to}`), [
      ['Receipt', 'Date paid', 'Admission No.', 'Pupil', 'Class', 'Term', 'Channel', 'Amount', 'Status', 'Recorded by', 'Note'],
      ...(data ?? []).map((p) => [
        p.reference,
        p.paidAt,
        p.admissionNo ?? '',
        p.studentName,
        classLabelFor(classes.find((c) => c.id === p.classId)?.name ?? '', classes),
        p.termName,
        CHANNEL_LABEL[p.channel],
        p.amount,
        p.status,
        p.recordedByName,
        p.note ?? '',
      ]),
    ]);

  return (
    <>
      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t('From')}>
            <Input aria-label={t('From')} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label={t('To')}>
            <Input aria-label={t('To')} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" icon={<CalendarRange size={14} />} onClick={() => { setFrom(today()); setTo(today()); }}>
              {t('Today')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const d = new Date();
                d.setDate(d.getDate() - 6);
                setFrom(d.toISOString().slice(0, 10));
                setTo(today());
              }}
            >
              {t('Last 7 days')}
            </Button>
          </div>
          <div className="ml-auto flex gap-2">
            <Button variant="outline" size="sm" icon={<FileText size={14} />} loading={printing} onClick={() => void printDay()} disabled={!data?.length}>
              PDF
            </Button>
            <Button variant="outline" size="sm" icon={<Download size={14} />} onClick={() => void exportDay()} disabled={!data?.length}>
              CSV
            </Button>
          </div>
        </div>
      </Card>

      {!data ? (
        <Loading label={t('Fetching payments')} />
      ) : (
        <>
          <div className="gs-tiles mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label={t('Received')} value={money(total)} hint={`${good.length} payment${good.length === 1 ? '' : 's'}`} tone="good" />
            {byChannel.map((c) => (
              <StatTile key={c.channel} label={t(CHANNEL_LABEL[c.channel])} value={money(c.total)} />
            ))}
          </div>
          {data.length >= COLLECTIONS_CAP && (
            <Alert tone="warning" className="mb-4">
              {t('Showing the first')} {COLLECTIONS_CAP.toLocaleString()} {t('payments. Choose fewer days to see them all.')}
            </Alert>
          )}
          <Card padded={false}>
            {data.length === 0 ? (
              <EmptyState icon={<Banknote size={22} />} title={t('Nothing received')} description={t('No payment was recorded as paid on these dates.')} />
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {data.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                    <span className="min-w-0 flex-1">
                      <span className={cn('block truncate text-[13.5px] font-semibold', p.status === 'reversed' ? 'text-muted line-through' : 'text-primary')}>{p.studentName}</span>
                      <span className="block truncate text-[12px] text-muted">
                        {p.reference} · {p.paidAt} · {t(CHANNEL_LABEL[p.channel])} · {p.recordedByName}
                      </span>
                    </span>
                    {p.status === 'reversed' && <Badge tone="critical">{t('Reversed')}</Badge>}
                    <span className="shrink-0 text-[14px] font-bold tabular-nums text-primary">{money(p.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </>
  );
}
