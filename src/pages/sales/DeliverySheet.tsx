/**
 * The delivery note sheet: sales support's step on an approved order.
 *
 * The warehouse supplies what it has, which is not always what was ordered.
 * Each line shows what was ordered and what the depot holds; sales support
 * enters what actually went out and saves. Saving is final:
 *
 *   the delivery note is numbered and only the supplied units leave stock,
 *   the invoice is raised for the supplied value only,
 *   the customer's money on account is drawn against it,
 *   the order closes. Whatever was not supplied is never billed, and money
 *   paid ahead for it stays on the account for a fresh order.
 *
 * Nobody edits a delivery note afterwards, the super admin included.
 *
 * That typing step is the company's choice (Settings, "Enter supplied
 * quantities on delivery notes"). Off, the note sends the whole order as
 * ordered, and every line must be in the depot.
 */
import { useEffect, useMemo, useState } from 'react';
import { PackageCheck } from 'lucide-react';
import { Badge, Button, ConfirmDialog, Field, Hint, Input, Select, useToast } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useOrg } from '@/context/OrgContext';
import { accountBalance, deliverOrder, listStock } from '@/lib/db';
import { count, naira } from '@/lib/format';
import { kobo } from '@/lib/pricing';
import { cn } from '@/lib/cn';
import type { Order } from '@/types';

export function DeliverySheet({ order, onDone }: { order: Order; onDone: () => void }) {
  const { user } = useAuth();
  const { warehouses, defaultWarehouse, settings } = useOrg();
  /* The company's choice in Settings: type what was supplied, or send the order as ordered. */
  const partial = settings?.partialDelivery ?? false;
  const toast = useToast();
  const [depot, setDepot] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const depotId = depot || defaultWarehouse?.id || warehouses[0]?.id || '';

  const { data: stock } = useAsync(() => (depotId ? listStock(depotId) : Promise.resolve([])), [depotId]);
  const { data: onAccount } = useAsync(() => accountBalance(order.distributorId), [order.distributorId]);

  const held = useMemo(() => new Map((stock ?? []).map((p) => [p.productId, p.quantity])), [stock]);

  /* What went out, as typed. Starts at what can go out: the order, capped by the depot. */
  const [supplied, setSupplied] = useState<string[]>(() => order.lines.map((l) => String(l.quantity)));
  useEffect(() => {
    if (!stock || !partial) return;
    setSupplied(order.lines.map((l) => String(l.service ? l.quantity : Math.max(0, Math.min(l.quantity, held.get(l.productId) ?? 0)))));
  }, [stock, held, order.lines, partial]);

  const units = partial ? supplied.map((v) => Math.floor(Number(v) || 0)) : order.lines.map((l) => l.quantity);
  const errors = order.lines.map((line, i) => {
    if (!partial) {
      const have = held.get(line.productId) ?? 0;
      return !line.service && stock && line.quantity > have ? `${count(have)} in this depot, ${count(line.quantity - have)} short` : '';
    }
    const n = Number(supplied[i]);
    if (supplied[i].trim() === '' || !Number.isFinite(n) || n < 0) return 'Enter 0 or more';
    if (n > line.quantity) return `Only ${count(line.quantity)} ordered`;
    if (!line.service && stock && n > (held.get(line.productId) ?? 0)) return `${count(held.get(line.productId) ?? 0)} in this depot`;
    return '';
  });
  const value = kobo(order.lines.reduce((sum, line, i) => sum + units[i] * line.unitPrice, 0));
  const short = kobo(order.total - value);
  const valid = errors.every((e) => !e) && units.some((n) => n > 0);

  const save = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const out = await deliverOrder(order.id, depotId, units, user);
      const dn = out.order?.deliveryNumber ?? 'Delivery note';
      if (out.warning) {
        toast.warning(`${dn} saved, invoice not raised`, `${out.warning} Finance can raise it from the order.`);
      } else {
        toast.success(
          `${dn} and ${out.invoiceNumber ?? 'its invoice'} issued`,
          out.drawn > 0 ? `${naira(out.drawn, true)} taken from the customer's money on account.` : 'Stock deducted. The order is closed.',
        );
      }
      onDone();
    } catch (err) {
      toast.error('Not saved', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <section className="rounded-2xl border border-hairline surface-sunken p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-body font-semibold text-primary">Delivery note</h3>
        {(onAccount ?? 0) > 0 && <Badge tone="good">{`${naira(onAccount!, true)} on account`}</Badge>}
      </div>

      <Field className="mt-3" label="Depot">
        <Select value={depotId} onChange={(e) => setDepot(e.target.value)}>
          {warehouses.map((warehouse) => (
            <option key={warehouse.id} value={warehouse.id}>
              {warehouse.name}
              {warehouse.location ? `, ${warehouse.location}` : ''}
            </option>
          ))}
        </Select>
      </Field>

      {/* The sheet: ordered beside what went out. */}
      <div className="mt-3 overflow-hidden rounded-xl border border-hairline surface-card">
        <div className={cn('grid items-center gap-2 border-b border-hairline px-3 py-2 text-micro font-semibold uppercase tracking-wide text-muted', partial ? 'grid-cols-[minmax(0,1fr)_56px_56px_84px]' : 'grid-cols-[minmax(0,1fr)_64px_64px]')}>
          <span>Product</span>
          <span className="text-right">Ordered</span>
          <span className="text-right">In depot</span>
          {partial && <span className="text-right">Supplied</span>}
        </div>
        {order.lines.map((line, i) => (
          <div key={`${line.productId}-${i}`} className="border-b border-hairline px-3 py-2 last:border-0">
            <div className={cn('grid items-center gap-2', partial ? 'grid-cols-[minmax(0,1fr)_56px_56px_84px]' : 'grid-cols-[minmax(0,1fr)_64px_64px]')}>
              <span className="min-w-0 truncate text-label font-semibold text-primary" title={line.productName}>
                {line.productName}
              </span>
              <span className="tabular text-right text-label text-secondary">{count(line.quantity)}</span>
              <span className="tabular text-right text-label text-muted">{line.service ? 'Service' : stock ? count(held.get(line.productId) ?? 0) : '…'}</span>
              {partial && (
              <Input
                aria-label={`Supplied, ${line.productName}`}
                inputMode="numeric"
                value={supplied[i]}
                onChange={(e) => setSupplied((s) => s.map((v, j) => (j === i ? e.target.value.replace(/[^\d]/g, '') : v)))}
                className={cn('h-9 text-right tabular', errors[i] && 'border-status-critical')}
              />
              )}
            </div>
            {errors[i] ? (
              <p className="mt-1 text-right text-caption font-semibold text-status-critical">{errors[i]}</p>
            ) : partial && units[i] < line.quantity ? (
              <p className="mt-1 text-right text-caption font-semibold text-status-critical">{`${count(line.quantity - units[i])} short`}</p>
            ) : null}
          </div>
        ))}
      </div>

      <div className="mt-3 space-y-1 text-label">
        <div className="flex justify-between text-muted">
          <span>Ordered</span>
          <span className="tabular">{naira(order.total, true)}</span>
        </div>
        {short > 0 && (
          <div className="flex justify-between font-semibold text-status-critical">
            <span>Not supplied, not billed</span>
            <span className="tabular">({naira(short, true)})</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-primary">
          <span>Supplied and invoiced</span>
          <span className="tabular">{naira(value, true)}</span>
        </div>
      </div>

      {stock && partial && !units.some((n) => n > 0) && (
        <p className="mt-3 text-label font-semibold text-status-critical">
          Nothing on this order is in this depot. Pick another depot, or cancel the order if nothing can go out.
        </p>
      )}

      {/* The button and its (i) on one row. */}
      <div className="mt-3 flex items-center gap-2">
        <Button size="sm" icon={<PackageCheck size={15} />} disabled={busy || !valid || !depotId} onClick={() => setConfirming(true)}>
          Save delivery note
        </Button>
        <Hint label="About the delivery note">
          {partial
            ? "Enter what the warehouse actually supplied. Only that leaves stock and is invoiced. The order then closes: anything not supplied is not billed, and money paid ahead for it stays on the customer's account for a new order."
            : 'The whole order goes out as ordered: stock comes off the depot, the invoice is raised and the order closes. Every line must be in the depot. To send part of an order instead, an administrator can turn on supplied quantities in Settings.'}
        </Hint>
      </div>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Save this delivery note? This is final"
        message={`${naira(value, true)} is supplied and invoiced${short > 0 ? `, ${naira(short, true)} is not supplied and not billed` : ''}. Stock comes off the depot and the order closes. Nobody can edit the delivery note afterwards, including the super admin.`}
        confirmLabel="Yes, save"
        loading={busy}
        onConfirm={() => void save()}
      />
    </section>
  );
}
