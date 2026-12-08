/**
 * Payables: what the business owes its suppliers.
 *
 * The other side of Invoices. Goods come in from a supplier with their bill:
 * operations (or finance) records the bill, and its goods go into the depot's
 * stock in the same step. Each bill is due by the supplier's terms; finance
 * pays it, in one go or in parts, and Reminders call out what is due this
 * week or late. Each supplier has a statement, like a customer's, the other
 * way round: what they billed, what we paid, what we still owe.
 *
 * Three views in one picker: Bills, Suppliers, Statement.
 */
import { useMemo, useState } from 'react';
import { Ban, HandCoins, Pencil, Plus, Printer, Trash2, Truck } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { CardStrip } from '@/components/ui/CardStrip';
import { Badge, Button, ConfirmDialog, DateField, Drawer, EmptyState, Field, Hint, Input, Modal, SectionMenu, Select, StatTile, Switch, useToast } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useOrg } from '@/context/OrgContext';
import { useAsync } from '@/hooks/useAsync';
import { listBillPayments, listBills, listSuppliers, payBill, recordBill, saveSupplier, voidBill } from '@/lib/db';
import { formatDate, naira, nairaShort, todayISO } from '@/lib/format';
import { isFinance, isOperations } from '@/lib/roles';
import { printHtml } from '@/lib/print';
import { cn } from '@/lib/cn';
import type { Bill, BillPayment, Supplier } from '@/types';

type View = 'bills' | 'suppliers' | 'statement';

const owedOn = (b: Bill) => (b.status === 'void' ? 0 : Math.max(0, b.total - (b.amountPaid ?? 0)));
const late = (b: Bill) => owedOn(b) > 0 && b.dueOn < todayISO();

function statusOf(b: Bill): { label: string; tone: 'good' | 'critical' | 'warning' | 'neutral' | 'info' } {
  if (b.status === 'void') return { label: 'Void', tone: 'neutral' };
  if (b.status === 'paid') return { label: 'Paid', tone: 'good' };
  if (late(b)) return { label: 'Overdue', tone: 'critical' };
  if (b.status === 'part_paid') return { label: 'Part paid', tone: 'warning' };
  return { label: 'Owed', tone: 'info' };
}

export default function PayablesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [view, setView] = useState<View>('bills');
  const [tick, setTick] = useState(0);
  const reload = () => setTick((n) => n + 1);

  const suppliers = useAsync(() => listSuppliers(), [tick]);
  const bills = useAsync(() => listBills(), [tick]);
  const [recording, setRecording] = useState(false);
  const [editing, setEditing] = useState<Partial<Supplier> | null>(null);
  const [open, setOpen] = useState<Bill | null>(null);
  const [statementOf, setStatementOf] = useState('');

  if (!user) return null;
  const pays = isFinance(user.role);
  const all = bills.data ?? [];
  const live = all.filter((b) => b.status !== 'void');
  const owed = live.reduce((t, b) => t + owedOn(b), 0);
  const overdue = live.filter(late).reduce((t, b) => t + owedOn(b), 0);
  const weekAhead = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const dueSoon = live.filter((b) => owedOn(b) > 0 && !late(b) && b.dueOn <= weekAhead).reduce((t, b) => t + owedOn(b), 0);

  return (
    <div>
      <PageHeader
        title="Payables"
        description="What we owe our suppliers: bills from goods received, when each is due, and what has been paid."
        actions={
          <Button size="sm" icon={<Plus size={16} />} onClick={() => (view === 'suppliers' ? setEditing({ termsDays: 30 }) : setRecording(true))}>
            {view === 'suppliers' ? 'Add supplier' : 'Record a bill'}
          </Button>
        }
      />

      <CardStrip className="mb-5">
        <StatTile label="We owe" value={nairaShort(owed)} icon={<HandCoins size={16} />} hint="All open supplier bills" />
        <StatTile label="Overdue" value={nairaShort(overdue)} tone={overdue ? 'critical' : 'good'} hint={overdue ? 'Past the due date' : 'Nothing is late'} />
        <StatTile label="Due in 7 days" value={nairaShort(dueSoon)} tone={dueSoon ? 'warning' : 'good'} hint="Plan the payments" />
      </CardStrip>

      <SectionMenu
        className="mb-4"
        label="Show"
        active={view}
        onChange={(id) => setView(id as View)}
        items={[
          { id: 'bills', label: 'Bills', count: live.filter((b) => owedOn(b) > 0).length },
          { id: 'suppliers', label: 'Suppliers', count: suppliers.data?.length },
          { id: 'statement', label: 'Supplier statement' },
        ]}
      />

      {view === 'bills' &&
        (all.length === 0 && !bills.loading ? (
          <EmptyState icon={<Truck size={22} />} title="No supplier bills yet" description="Record a bill when goods come in from a supplier." />
        ) : (
          <ul className="surface-card divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-hairline shadow-card">
            {all.map((b) => {
              const st = statusOf(b);
              return (
                <li key={b.id}>
                  <button type="button" onClick={() => setOpen(b)} className="grid w-full gap-1 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-sunken)] sm:grid-cols-[minmax(0,1fr)_120px_140px_100px] sm:items-center">
                    <span className="min-w-0">
                      <span className="block truncate text-label font-semibold text-primary">{b.supplierName}</span>
                      <span className="block truncate text-caption text-muted">{`${b.billNumber}${b.reference ? ` · ${b.reference}` : ''}`}</span>
                    </span>
                    <span className={cn('text-caption', late(b) ? 'font-semibold text-status-critical' : 'text-muted')}>{`Due ${formatDate(b.dueOn)}`}</span>
                    <span className="tabular text-label sm:text-right">
                      <span className="font-bold text-primary">{naira(owedOn(b) || b.total, true)}</span>
                      {owedOn(b) > 0 && owedOn(b) < b.total && <span className="block text-caption text-muted">{`of ${naira(b.total, true)}`}</span>}
                    </span>
                    <span className="sm:text-right">
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ))}

      {view === 'suppliers' &&
        ((suppliers.data ?? []).length === 0 && !suppliers.loading ? (
          <EmptyState icon={<Truck size={22} />} title="No suppliers yet" description="Add the companies you buy from." />
        ) : (
          <ul className="surface-card divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-hairline shadow-card">
            {(suppliers.data ?? []).map((s) => {
              const theirs = live.filter((b) => b.supplierId === s.id).reduce((t, b) => t + owedOn(b), 0);
              return (
                <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label font-semibold text-primary">{s.name}</span>
                    <span className="block truncate text-caption text-muted">{[s.phone, `${s.termsDays} days to pay`].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="tabular text-label font-bold text-primary">{theirs ? naira(theirs, true) : <span className="font-normal text-muted">Nothing owed</span>}</span>
                  <Button variant="ghost" size="sm" onClick={() => { setStatementOf(s.id); setView('statement'); }}>
                    Statement
                  </Button>
                  <Button variant="ghost" size="sm" icon={<Pencil size={14} />} aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)} />
                </li>
              );
            })}
          </ul>
        ))}

      {view === 'statement' && <SupplierStatement suppliers={suppliers.data ?? []} bills={all} chosen={statementOf} onChoose={setStatementOf} />}

      {recording && (
        <RecordBill
          suppliers={suppliers.data ?? []}
          canReceive={isOperations(user.role)}
          onAddSupplier={() => setEditing({ termsDays: 30 })}
          onClose={() => setRecording(false)}
          onDone={(n) => {
            setRecording(false);
            toast.success(`${n} recorded`, 'It is on the list of what we owe, due by the supplier’s terms.');
            reload();
          }}
        />
      )}
      {editing && (
        <SupplierForm
          value={editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {open && (
        <BillDrawer
          bill={all.find((b) => b.id === open.id) ?? open}
          canPay={pays}
          onClose={() => setOpen(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
}

/* record a bill */

interface DraftLine {
  productId: string;
  description: string;
  quantity: string;
  unitCost: string;
}

function RecordBill({
  suppliers,
  canReceive,
  onAddSupplier,
  onClose,
  onDone,
}: {
  suppliers: Supplier[];
  canReceive: boolean;
  onAddSupplier: () => void;
  onClose: () => void;
  onDone: (billNumber: string) => void;
}) {
  const { user } = useAuth();
  const { warehouses, defaultWarehouse, products } = useOrg();
  const toast = useToast();
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [reference, setReference] = useState('');
  const [issuedOn, setIssuedOn] = useState(todayISO());
  const [depot, setDepot] = useState(defaultWarehouse?.id ?? warehouses[0]?.id ?? '');
  const [receive, setReceive] = useState(canReceive);
  const [lines, setLines] = useState<DraftLine[]>([{ productId: '', description: '', quantity: '', unitCost: '' }]);
  const [busy, setBusy] = useState(false);
  const goods = useMemo(() => products.filter((p) => !p.service), [products]);
  const supplier = suppliers.find((s) => s.id === supplierId);
  const total = lines.reduce((t, l) => t + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0), 0);

  const set = (i: number, patch: Partial<DraftLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const save = async () => {
    if (!user || !supplier) return;
    setBusy(true);
    try {
      const n = await recordBill({
        supplier,
        reference,
        issuedOn,
        warehouseId: depot || undefined,
        receive: canReceive && receive,
        lines: lines.map((l) => {
          const p = goods.find((x) => x.id === l.productId);
          return {
            productId: p?.id,
            product: p,
            description: p ? p.name : l.description,
            unit: p?.unit,
            quantity: Number(l.quantity) || 0,
            unitCost: Number(l.unitCost) || 0,
          };
        }),
        actor: user,
      });
      onDone(n);
    } catch (err) {
      toast.error('Not recorded', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Record a supplier bill"
      footer={
        <>
          <span className="mr-auto tabular text-label font-bold text-primary">{`Total ${naira(total, true)}`}</span>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={busy} disabled={!supplier || !(total > 0)}>
            Record bill
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Supplier" required>
            {suppliers.length ? (
              <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            ) : (
              <Button variant="outline" size="sm" icon={<Plus size={14} />} onClick={onAddSupplier}>
                Add a supplier first
              </Button>
            )}
          </Field>
          <Field label="Supplier’s invoice or waybill number">
            <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Optional" />
          </Field>
          <Field label="Bill date" required>
            <DateField value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} max={todayISO()} />
          </Field>
          <Field label="Due">
            <p className="flex h-11 items-center text-label text-secondary">
              {supplier ? `${supplier.termsDays} days after the bill date, by their terms` : 'Choose the supplier'}
            </p>
          </Field>
        </div>

        <div className="space-y-2">
          {lines.map((l, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_80px_110px_36px] items-end gap-2">
              <Field label={i === 0 ? 'Product or cost' : undefined}>
                <Select
                  value={l.productId || (l.description ? '__cost' : '')}
                  onChange={(e) => set(i, e.target.value === '__cost' ? { productId: '', description: 'Freight' } : { productId: e.target.value, description: '' })}
                >
                  <option value="">Choose</option>
                  {goods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                  <option value="__cost">Another cost (freight, clearing…)</option>
                </Select>
                {!l.productId && l.description && (
                  <Input className="mt-2" value={l.description} onChange={(e) => set(i, { description: e.target.value })} placeholder="What the cost is for" />
                )}
              </Field>
              <Field label={i === 0 ? 'Qty' : undefined}>
                <Input inputMode="numeric" value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value.replace(/[^\d.]/g, '') })} className="text-right" />
              </Field>
              <Field label={i === 0 ? 'Unit cost (₦)' : undefined}>
                <Input inputMode="decimal" value={l.unitCost} onChange={(e) => set(i, { unitCost: e.target.value.replace(/[^\d.]/g, '') })} className="text-right" />
              </Field>
              <Button
                variant="ghost"
                size="sm"
                icon={<Trash2 size={15} />}
                aria-label="Remove line"
                disabled={lines.length === 1}
                onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
              />
            </div>
          ))}
          <Button variant="outline" size="sm" icon={<Plus size={14} />} onClick={() => setLines((ls) => [...ls, { productId: '', description: '', quantity: '', unitCost: '' }])}>
            Add line
          </Button>
        </div>

        {canReceive && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl surface-sunken p-3">
            <Switch checked={receive} onChange={setReceive} label="Put the goods into stock now" />
            {receive && (
              <Select value={depot} onChange={(e) => setDepot(e.target.value)} className="min-w-[180px] flex-1">
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </Select>
            )}
            <Hint label="About receiving the goods">
              On: the product lines go into this depot's stock as the bill is recorded, each movement pointing back at the bill.
              Off: the bill is only what we owe, for goods already counted in.
            </Hint>
          </div>
        )}
      </div>
    </Modal>
  );
}

/* supplier form */

function SupplierForm({ value, onClose, onDone }: { value: Partial<Supplier>; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [s, setS] = useState<Partial<Supplier>>(value);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await saveSupplier({
        id: s.id,
        name: s.name ?? '',
        phone: s.phone,
        email: s.email,
        address: s.address,
        termsDays: Number(s.termsDays ?? 0),
        bankName: s.bankName,
        accountNumber: s.accountNumber,
        accountName: s.accountName,
      });
      toast.success(s.id ? 'Supplier saved' : 'Supplier added');
      onDone();
    } catch (err) {
      toast.error('Not saved', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };
  const field = (key: keyof Supplier, label: string, props: Record<string, unknown> = {}) => (
    <Field label={label}>
      <Input value={String(s[key] ?? '')} onChange={(e) => setS({ ...s, [key]: e.target.value })} {...props} />
    </Field>
  );
  return (
    <Modal
      open
      onClose={onClose}
      title={s.id ? 'Edit supplier' : 'Add supplier'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={busy} disabled={!s.name?.trim()}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {field('name', 'Company name', { autoFocus: true })}
        {field('termsDays', 'Days to pay', { inputMode: 'numeric' })}
        {field('phone', 'Phone')}
        {field('email', 'Email')}
        <div className="sm:col-span-2">{field('address', 'Address')}</div>
        {field('bankName', 'Their bank')}
        {field('accountNumber', 'Account number', { inputMode: 'numeric' })}
        <div className="sm:col-span-2">{field('accountName', 'Account name')}</div>
      </div>
    </Modal>
  );
}

/* one bill */

function BillDrawer({ bill, canPay, onClose, onChanged }: { bill: Bill; canPay: boolean; onClose: () => void; onChanged: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [tick, setTick] = useState(0);
  const payments = useAsync(() => listBillPayments({ billId: bill.id }), [bill.id, tick]);
  const [paying, setPaying] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<BillPayment['method']>('transfer');
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const owed = owedOn(bill);
  const st = statusOf(bill);

  const pay = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const n = await payBill({ bill, amount: Number(amount.replace(/,/g, '')), method, reference, paidOn, actor: user });
      toast.success(`${n} recorded`, `${naira(Number(amount), true)} paid to ${bill.supplierName}.`);
      setPaying(false);
      setAmount('');
      setTick((x) => x + 1);
      onChanged();
    } catch (err) {
      toast.error('Not paid', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open onClose={onClose} title={bill.billNumber} width="max-w-lg">
      <div className="space-y-5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-lead font-bold text-primary">{bill.supplierName}</p>
            <p className="text-caption text-muted">{[bill.reference, `Billed ${formatDate(bill.issuedOn)}`, `Due ${formatDate(bill.dueOn)}`].filter(Boolean).join(' · ')}</p>
          </div>
          <Badge tone={st.tone}>{st.label}</Badge>
        </div>

        <ul className="surface-card divide-y divide-[var(--border-hairline)] rounded-2xl border border-hairline">
          {bill.lines.map((l, i) => (
            <li key={i} className="flex items-center justify-between gap-3 px-4 py-2.5 text-label">
              <span className="min-w-0">
                <span className="block truncate font-semibold text-primary">{l.description}</span>
                <span className="text-caption text-muted">{`${l.quantity.toLocaleString('en-NG')}${l.unit ? ` ${l.unit}` : ''} × ${naira(l.unitCost, true)}`}</span>
              </span>
              <span className="tabular font-semibold text-primary">{naira(l.amount, true)}</span>
            </li>
          ))}
          <li className="flex justify-between px-4 py-2.5 text-label font-bold text-primary">
            <span>Total</span>
            <span className="tabular">{naira(bill.total, true)}</span>
          </li>
          <li className="flex justify-between px-4 py-2.5 text-label text-secondary">
            <span>Paid</span>
            <span className="tabular">{naira(bill.amountPaid ?? 0, true)}</span>
          </li>
          <li className="flex justify-between px-4 py-2.5 text-label font-bold text-status-critical">
            <span>Still owed</span>
            <span className="tabular">{naira(owed, true)}</span>
          </li>
        </ul>
        {bill.received && <p className="text-caption text-muted">The goods on this bill went into stock when it was recorded.</p>}

        {(payments.data ?? []).length > 0 && (
          <div>
            <h3 className="mb-2 text-micro font-semibold uppercase tracking-[0.12em] text-muted">Payments</h3>
            <ul className="space-y-1.5">
              {(payments.data ?? []).map((p) => (
                <li key={p.id} className="flex justify-between rounded-xl surface-sunken px-3 py-2 text-label">
                  <span>
                    <span className="font-semibold text-primary">{p.paymentNumber}</span>
                    <span className="block text-caption text-muted">{[formatDate(p.paidOn), p.method, p.reference].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="tabular font-semibold text-status-good">{naira(p.amount, true)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {canPay && owed > 0 && bill.status !== 'void' &&
          (paying ? (
            <div className="space-y-3 rounded-2xl border border-hairline p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Amount (₦)" required>
                  <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={String(owed)} autoFocus />
                </Field>
                <Field label="Date paid">
                  <DateField value={paidOn} onChange={(e) => setPaidOn(e.target.value)} max={todayISO()} />
                </Field>
                <Field label="Method">
                  <Select value={method} onChange={(e) => setMethod(e.target.value as BillPayment['method'])}>
                    <option value="transfer">Bank transfer</option>
                    <option value="cash">Cash</option>
                    <option value="cheque">Cheque</option>
                    <option value="card">Card</option>
                  </Select>
                </Field>
                <Field label="Reference">
                  <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Transfer reference" />
                </Field>
              </div>
              <div className="flex items-center gap-2">
                <Button onClick={() => void pay()} loading={busy} disabled={!(Number(amount) > 0)}>
                  Record payment
                </Button>
                <Button variant="ghost" onClick={() => setPaying(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button icon={<HandCoins size={15} />} onClick={() => { setAmount(String(owed)); setPaying(true); }}>
                Pay supplier
              </Button>
              {(bill.amountPaid ?? 0) === 0 && !bill.received && (
                <Button variant="ghost" icon={<Ban size={15} />} onClick={() => setVoiding(true)}>
                  Void bill
                </Button>
              )}
            </div>
          ))}
      </div>
      <ConfirmDialog
        open={voiding}
        onClose={() => setVoiding(false)}
        title="Void this bill?"
        message="It stops counting as owed. Goods it put into stock stay there: take them out with a stock adjustment if they never arrived."
        confirmLabel="Void"
        tone="danger"
        onConfirm={() =>
          void voidBill(bill.id)
            .then(() => {
              toast.success('Bill voided');
              setVoiding(false);
              onChanged();
              onClose();
            })
            .catch((e) => toast.error('Not voided', e instanceof Error ? e.message : undefined))
        }
      />
    </Drawer>
  );
}

/* supplier statement */

function SupplierStatement({ suppliers, bills, chosen, onChoose }: { suppliers: Supplier[]; bills: Bill[]; chosen: string; onChoose: (id: string) => void }) {
  const supplierId = chosen || suppliers[0]?.id || '';
  const supplier = suppliers.find((s) => s.id === supplierId);
  const payments = useAsync(() => (supplierId ? listBillPayments({ supplierId }) : Promise.resolve([] as BillPayment[])), [supplierId]);

  /* Billed is what we owe (credit to them), paid takes it down; the balance is what we still owe. */
  const lines = useMemo(() => {
    const rows = [
      ...bills
        .filter((b) => b.supplierId === supplierId && b.status !== 'void')
        .map((b) => ({ id: b.id, date: b.issuedOn, ref: b.billNumber, what: b.reference ? `Bill (${b.reference})` : 'Bill', billed: b.total, paid: 0 })),
      ...(payments.data ?? []).map((p) => ({ id: p.id, date: p.paidOn, ref: p.paymentNumber, what: `Paid by ${p.method}${p.reference ? ` (${p.reference})` : ''}`, billed: 0, paid: p.amount })),
    ].sort((a, b) => `${a.date}${a.ref}`.localeCompare(`${b.date}${b.ref}`));
    let balance = 0;
    return rows.map((r) => ({ ...r, balance: (balance += r.billed - r.paid) }));
  }, [bills, payments.data, supplierId]);
  const closing = lines.length ? lines[lines.length - 1].balance : 0;

  const print = () => {
    if (!supplier) return;
    const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
    const rows = lines
      .map((l) => `<tr><td>${formatDate(l.date)}</td><td>${esc(l.ref)}</td><td>${esc(l.what)}</td><td class="n">${l.billed ? naira(l.billed, true) : ''}</td><td class="n">${l.paid ? naira(l.paid, true) : ''}</td><td class="n b">${naira(l.balance, true)}</td></tr>`)
      .join('');
    printHtml(
      `Supplier statement ${supplier.name}`,
      `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=794"><title>x</title><style>
      @page{size:A4;margin:14mm}body{font-family:-apple-system,Segoe UI,Arial,sans-serif;color:#111;font-size:12px}
      h1{font-size:18px;margin:0}p{margin:2px 0;color:#555}table{width:100%;border-collapse:collapse;margin-top:16px;table-layout:fixed}
      th,td{border-bottom:1px solid #e5e7eb;padding:7px 6px;text-align:left;vertical-align:top}th{font-size:10px;text-transform:uppercase;color:#666}
      .n{text-align:right}.b{font-weight:700}tfoot td{font-weight:700;font-size:13px}col.d{width:84px}col.r{width:110px}col.m{width:100px}
      </style></head><body><h1>Supplier statement</h1><p>${esc(supplier.name)}</p><p>As at ${formatDate(todayISO())}</p>
      <table><colgroup><col class="d"/><col class="r"/><col/><col class="m"/><col class="m"/><col class="m"/></colgroup>
      <thead><tr><th>Date</th><th>Reference</th><th>Details</th><th class="n">Billed</th><th class="n">Paid</th><th class="n">We owe</th></tr></thead>
      <tbody>${rows}</tbody><tfoot><tr><td colspan="5" class="n">Balance we owe</td><td class="n">${naira(closing, true)}</td></tr></tfoot></table></body></html>`,
    );
  };

  if (!suppliers.length) return <EmptyState icon={<Truck size={22} />} title="No suppliers yet" description="Add a supplier to see their statement." />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select value={supplierId} onChange={(e) => onChoose(e.target.value)} className="min-w-[220px]">
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <Button variant="outline" size="sm" icon={<Printer size={15} />} onClick={print} disabled={!lines.length} className="ml-auto">
          Print
        </Button>
      </div>
      <div className="surface-card overflow-hidden rounded-2xl border border-hairline shadow-card">
        {lines.length === 0 ? (
          <p className="p-6 text-center text-label text-muted">Nothing billed or paid yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--border-hairline)]">
            {lines.map((l) => (
              <li key={l.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block text-label font-semibold text-primary">{l.ref}</span>
                  <span className="block text-caption text-muted">{`${formatDate(l.date)} · ${l.what}`}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className={cn('tabular block text-label font-bold', l.paid ? 'text-status-good' : 'text-primary')}>
                    {l.paid ? `− ${naira(l.paid, true)}` : naira(l.billed, true)}
                  </span>
                  <span className="tabular block text-caption text-muted">{`Owe ${naira(l.balance, true)}`}</span>
                </span>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 surface-sunken px-4 py-3">
              <span className="text-caption font-semibold uppercase tracking-wide text-muted">Balance we owe</span>
              <span className="tabular text-lead font-bold text-primary">{naira(closing, true)}</span>
            </li>
          </ul>
        )}
      </div>
    </div>
  );
}
