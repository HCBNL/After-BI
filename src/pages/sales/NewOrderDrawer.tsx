/**
 * Raising an order: and editing one.
 *
 * ONE FORM FOR BOTH, DELIBERATELY
 *
 * An edit screen that is a separate component from the create screen is two
 * places to add a field and two places to get the pricing rule wrong. Pass an
 * `order` and this becomes its editor, pre-loaded; pass nothing and it raises a
 * new one. The only behavioural difference is what happens on submit.
 *
 * EDITING DOES NOT RE-PRICE
 *
 * When an order is amended without changing the distributor, each line keeps
 * the unit price it was raised at. An amendment is a correction, not a
 * re-quote: silently moving a six-week-old order onto today's price list is
 * how a distributor gets an invoice that does not match what they agreed.
 * Changing the distributor DOES re-price, because the tier is what sets the
 * price and the old one no longer applies.
 *
 * THE PRICE STARTS AT THE TIER, AND CAN BE ADJUSTED BY THOSE ALLOWED TO
 *
 * Pick a distributor, pick products, set quantities. The price comes from the
 * product's tier, `product.pricing[distributor.category]`. Anyone whose role is
 * ticked under Settings, "Who can adjust prices" (the super admin always), gets
 * a price box on every line and can take ₦4,000 down to ₦3,800. The tier price
 * is kept beside it as the list price, so the discount is a line of its own on
 * the order, in the approval and on the printed proforma and invoice: a
 * discount with a name on it, never a leak.
 *
 * THE CREDIT CHECK RUNS BEFORE THE ORDER, NOT AFTER
 *
 * `creditPosition` is read the moment a distributor is chosen, so a rep sees
 * "₦1.2m of headroom left" while they are building the order rather than
 * finding out it is refused at submission. It does not block: a person with
 * the authority may still raise it, and the approver sees the same figure.
 */

import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Search, Send, Trash2 } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Drawer,
  EmptyState,
  Field,
  Input,
  Select,
  Textarea,
  useToast,
} from '@/components/ui';
import { ProductShot } from '@/components/catalogue/ProductShot';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useOrg } from '@/context/OrgContext';
import { createOrder, creditPosition, listApproverPool, submitOrder, updateOrder } from '@/lib/db';
import { listCostSheets, latestUnitCosts } from '@/lib/costing';
import { kobo, mayAdjustPrice, priceShift } from '@/lib/pricing';
import { isAdmin, partnerScope } from '@/lib/roles';
import { pickApprovers } from '@/lib/approvals';
import { naira, count } from '@/lib/format';
import { TIER_LABEL, type Order, type Product } from '@/types';

export function NewOrderDrawer({
  open,
  onClose,
  onCreated,
  order,
}: {
  open: boolean;
  onClose: () => void;
  /** `outcome`: where the order now stands, for the confirmation the page shows. */
  onCreated: (orderId: string, outcome: 'draft' | 'sent' | 'approved' | 'updated') => void;
  /** When set, this edits that order instead of raising a new one. */
  order?: Order | null;
}) {
  const { user } = useAuth();
  const { products, distributors, settings } = useOrg();
  const toast = useToast();

  const scope = partnerScope(user);
  /* Locked when there is exactly one account to order for. */
  const scoped = scope && scope.length === 1 ? scope[0] : null;
  const editing = Boolean(order);

  const [distributorId, setDistributorId] = useState(order?.distributorId ?? scoped ?? '');
  const [lines, setLines] = useState<Record<string, number>>(
    () => Object.fromEntries((order?.lines ?? []).map((l) => [l.productId, l.quantity])),
  );
  const [search, setSearch] = useState('');
  const [note, setNote] = useState(order?.note ?? '');
  /* A word per line, for services: "Lagos to Kano". */
  const seedNotes = (o?: Order | null): Record<string, string> =>
    Object.fromEntries((o?.lines ?? []).filter((l) => l.note).map((l) => [l.productId, l.note!]));
  const [lineNotes, setLineNotes] = useState<Record<string, string>>(() => seedNotes(order));
  /* Adjusted prices only: a product missing here is charged at its list price. */
  const seedPrices = (o?: Order | null): Record<string, number> =>
    Object.fromEntries(
      (o?.lines ?? [])
        .filter((l) => typeof l.listPrice === 'number' && l.listPrice !== l.unitPrice)
        .map((l) => [l.productId, l.unitPrice]),
    );
  const [prices, setPrices] = useState<Record<string, number>>(() => seedPrices(order));
  const [discountNote, setDiscountNote] = useState(order?.discountNote ?? '');
  const [busy, setBusy] = useState(false);
  const canPrice = mayAdjustPrice(user?.role, settings);

  /* Re-seed when a different order is opened, or when the drawer is reopened
     for a new one. Without this the form keeps the previous order's basket,
     which is how one distributor's lines end up on another's order. */
  useEffect(() => {
    if (!open) return;
    setDistributorId(order?.distributorId ?? scoped ?? '');
    setLines(Object.fromEntries((order?.lines ?? []).map((l) => [l.productId, l.quantity])));
    setNote(order?.note ?? '');
    setLineNotes(seedNotes(order));
    setPrices(seedPrices(order));
    setDiscountNote(order?.discountNote ?? '');
    setSearch('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, order?.id]);

  /* Did the distributor change during this edit? That is what decides whether
     the lines get re-priced: see the note at the top of this file. */
  const tierChanged = Boolean(order && order.distributorId !== distributorId);

  const distributor = distributors.find((d) => d.id === distributorId);

  /* Only products that have a price for THIS distributor's tier can be
     ordered. A product with no `MT` price is not an MT product. */
  const sellable = useMemo(() => {
    if (!distributor) return [];
    const needle = search.trim().toLowerCase();
    return products.filter(
      (product) =>
        product.status === 'active' &&
        /* A service (Logistics) is always orderable; its price is typed on the line. */
        (product.service || typeof product.pricing[distributor.category] === 'number') &&
        (!needle ||
          product.name.toLowerCase().includes(needle) ||
          (product.sku ?? '').toLowerCase().includes(needle)),
    );
  }, [products, distributor, search]);

  const { data: credit } = useAsync(
    () =>
      distributor
        ? creditPosition(distributor.id, distributor.creditLimit)
        : Promise.resolve(null),
    [distributor?.id, distributor?.creditLimit],
  );

  /* Who has to sign. Admins are the approver pool; the threshold decides
     whether anybody does. */
  const { data: members } = useAsync(() => listApproverPool(), []);

  /* Landed cost per unit, from saved costings. Administrators only: the rules
     refuse costings to everyone else, so nobody else asks. */
  const { data: sheets } = useAsync(
    () => (open && user && isAdmin(user.role) ? listCostSheets().catch(() => []) : Promise.resolve([])),
    [open, user?.role],
  );
  const unitCosts = useMemo(() => latestUnitCosts(sheets), [sheets]);

  const chosen = useMemo(
    () =>
      Object.entries(lines)
        .filter(([, quantity]) => quantity > 0)
        .map(([productId, quantity]) => ({
          product: products.find((p) => p.id === productId)!,
          quantity,
        }))
        .filter((line) => line.product),
    [lines, products],
  );

  /**
   * The list price of one line: the tier price it is measured against.
   *
   * On a new order, or after the distributor has changed, that is the tier
   * price. On an amendment to the same distributor it is whatever list price
   * the line was raised at: and for a line being ADDED to an existing order
   * there is no historic price, so it falls back to the tier. That last case is
   * the only one where an amendment introduces a current price, and it is
   * correct: the line is new.
 */
  const listFor = useMemo(
    () => (productId: string, product: Product): number => {
      if (!editing || tierChanged) return product.pricing[distributor?.category ?? 'OT'] ?? 0;
      const existing = order?.lines.find((l) => l.productId === productId);
      return existing?.listPrice ?? existing?.unitPrice ?? product.pricing[distributor?.category ?? 'OT'] ?? 0;
    },
    [editing, tierChanged, distributor, order],
  );

  /** The price one line will actually be charged at: adjusted, or the list price. */
  const priceFor = useMemo(
    () => (productId: string, product: Product): number => prices[productId] ?? listFor(productId, product),
    [prices, listFor],
  );

  /** A price that can stand: above zero for goods; for Logistics (a service) any amount but zero, so −₦1,500 can come off the order. */
  const priceOk = (product: Product, value: number) => (product.service ? Number.isFinite(value) && value !== 0 : value > 0);

  const setPrice = (product: Product, raw: string) =>
    setPrices((current) => {
      const next = { ...current };
      const value = Number(raw);
      if (raw.trim() === '' || !priceOk(product, value) || kobo(value) === listFor(product.id, product)) delete next[product.id];
      else next[product.id] = kobo(value);
      return next;
    });

  const { total, discount, shift } = useMemo(() => {
    let net = 0;
    let list = 0;
    for (const line of chosen) {
      const charged = priceFor(line.product.id, line.product);
      net += charged * line.quantity;
      /* A service is priced per order, so its price is never a discount. */
      list += (line.product.service ? charged : listFor(line.product.id, line.product)) * line.quantity;
    }
    const shift = priceShift(
      chosen.map((line) => ({
        listPrice: listFor(line.product.id, line.product),
        unitPrice: priceFor(line.product.id, line.product),
        quantity: line.quantity,
        service: line.product.service,
      })),
    );
    return { total: kobo(net), discount: kobo(Math.max(0, list - net)), shift };
  }, [chosen, priceFor, listFor]);

  const threshold = settings?.approvalThreshold ?? 0;
  const overThreshold = threshold > 0 && total >= threshold;
  /* Any price moved off the system price, down or up, goes to an approver first. */
  const needsApproval = overThreshold || shift.changed;

  const setQuantity = (product: Product, quantity: number) => {
    setLines((current) => {
      const next = { ...current };
      /* A quantity below the MOQ is not an order, it is a typo. Snap to the
         MOQ rather than refusing the tap, which on a phone reads as broken. */
      if (quantity <= 0) delete next[product.id];
      else next[product.id] = Math.max(product.moq ?? 1, quantity);
      return next;
    });
  };

  const reset = () => {
    setLines({});
    setPrices({});
    setDiscountNote('');
    setNote('');
    setSearch('');
    if (!scoped) setDistributorId('');
  };

  const submit = async (send: boolean) => {
    if (!user || !distributor || !chosen.length) return;
    const unpriced = chosen.find((line) => !priceOk(line.product, priceFor(line.product.id, line.product)));
    if (unpriced) {
      toast.warning(`Put a price on ${unpriced.product.name}`, 'Type the price per unit on that line, then try again.');
      return;
    }
    if (total < 0) {
      toast.warning('The order comes to less than nothing', 'A minus Logistics amount cannot be more than the goods on the order.');
      return;
    }
    setBusy(true);
    try {
      const priced = chosen.map((line) => ({
        ...line,
        unitPrice: priceFor(line.product.id, line.product),
        note: line.product.service ? lineNotes[line.product.id] : undefined,
      }));
      const approvers = send && needsApproval ? pickApprovers(members, settings, user) : [];
      /*
       * Over the threshold with nobody able to sign: the database would refuse
       * an order that skipped its signature, with a bare "permission denied".
       * Say what is actually wrong, and keep the order as a draft instead.
       */
      if (send && needsApproval && approvers.length === 0 && user.role !== 'super_admin') {
        throw new Error(
          'This order needs a signature, but nobody in your organisation can sign it yet. Save it as a draft, and ask an administrator to choose approver roles in Settings.',
        );
      }

      if (order) {
        /*
         * Editing. The distributor is only passed through when it actually
         * changed: `updateOrder` treats its presence as "re-price at the new
         * tier", so handing it the unchanged distributor would silently move
         * every line onto today's price list.
 */
        await updateOrder(
          order.id,
          {
            lines: priced,
            note: note.trim(),
            discountNote: discountNote.trim(),
            ...(tierChanged ? { distributor } : {}),
          },
          user,
          { settled: order.status !== 'draft' && order.status !== 'pending_approval' },
        );

        /* A draft being sent on in the same action. An order that was already
           in flight stays where it is; an admin amending it has not re-submitted
           it on the author's behalf. */
        let outcome: 'sent' | 'approved' | 'updated' = 'updated';
        if (send && order.status === 'draft') {
          const status = await submitOrder(order.id, approvers, user);
          outcome = status === 'approved' ? 'approved' : 'sent';
        }

        onCreated(order.id, outcome);
        return;
      }

      const id = await createOrder({
        distributor,
        lines: priced,
        note: note.trim() || undefined,
        discountNote: discountNote.trim() || undefined,
        author: user,
        submit: send,
        approvers,
      });

      reset();
      onCreated(id, !send ? 'draft' : approvers.length ? 'sent' : 'approved');
    } catch (err) {
      toast.error(
        order ? 'That change was not saved' : 'That order was not raised',
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width="max-w-2xl"
      title={order ? `Edit ${order.orderNumber}` : 'New order'}
    >
      <div className="space-y-5">
        {/* who it is for */}
        <Field label="Distributor" required>
          <Select
            value={distributorId}
            disabled={Boolean(scoped)}
            onChange={(e) => {
              setDistributorId(e.target.value);
              /* Clearing the lines is deliberate: the prices belong to the old
                 distributor's tier, and silently re-pricing a basket somebody
                 has already built is how an order goes out at the wrong rate. */
              setLines({});
              setPrices({});
            }}
          >
            <option value="">Choose a distributor…</option>
            {distributors
              .filter((d) => d.status === 'active' && (!scope || scope.includes(d.id)))
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.company} ({TIER_LABEL[d.category]})
                </option>
              ))}
          </Select>
        </Field>

        {tierChanged && (
          <Alert tone="warning" title="Changing the distributor will re-price this order" defaultOpen>
            {`Every line moves onto ${TIER_LABEL[distributor?.category ?? 'OT'].toLowerCase()} pricing, because the price comes from the account's tier. The total below already reflects that.`}</Alert>
        )}

        {distributor && credit && (
          <Alert
            tone={
              credit.headroom !== null && credit.headroom <= 0
                ? 'critical'
                : credit.overdue > 0
                  ? 'warning'
                  : 'info'
            }
            title={
              credit.headroom === null
                ? `${naira(credit.outstanding)} outstanding · no credit limit set`
                : credit.headroom <= 0
                  ? `Over their credit limit by ${naira(Math.abs(credit.headroom))}`
                  : `${naira(credit.headroom)} of credit left`
            }
          >
            {credit.overdue > 0
              ? `${naira(credit.outstanding)} is outstanding on this account, of which ${naira(credit.overdue)} is past its due date. This does not stop you raising the order. The approver sees the same figure.`
              : `${naira(credit.outstanding)} is outstanding on this account. This does not stop you raising the order. The approver sees the same figure.`}</Alert>
        )}

        {/* the basket */}
        {chosen.length > 0 && (
          <section className="rounded-2xl border border-hairline surface-sunken p-3">
            <h3 className="mb-2 px-1 text-micro font-semibold uppercase tracking-[0.12em] text-muted">
              {chosen.length === 1 ? '1 line' : `${count(chosen.length)} lines`}
            </h3>

            <ul className="space-y-1.5">
              {chosen.map(({ product, quantity }) => {
                const unitPrice = priceFor(product.id, product);
                const listPrice = product.service ? unitPrice : listFor(product.id, product);
                const off = Math.max(0, listPrice - unitPrice) * quantity;
                const showPrice = canPrice || (product.service && user?.role !== 'distributor');
                const cost = unitCosts.get(product.id);
                return (
                  <li
                    key={product.id}
                    className="rounded-xl surface-card px-3 py-2"
                  >
                   <div className="flex items-center gap-2">
                    {/* Smaller than the one in the pick list: this row already
                        carries a stepper and a price box, and the basket is
                        checked rather than searched. */}
                    {product.service ? (
                      <span className="h-9 w-9 shrink-0" aria-hidden />
                    ) : (
                      <ProductShot
                        src={product.imageUrl}
                        alt=""
                        width={36}
                        className="h-9 w-9 shrink-0 border border-hairline"
                        rounded="rounded-lg"
                        imgClassName="p-0.5"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-label font-semibold text-primary">{product.name}</p>
                      <p className="tabular text-caption text-muted">
                        {unitPrice !== listPrice ? (
                          <>
                            <span className="line-through">{naira(listPrice, true)}</span>{' '}
                            <span className="font-semibold text-primary">{naira(unitPrice, true)}</span>
                          </>
                        ) : (
                          naira(unitPrice, true)
                        )}{' '}
                        · {product.unit} · {naira(unitPrice * quantity, true)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`One fewer ${product.name}`}
                        onClick={() => setQuantity(product, quantity - 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-hairline text-secondary transition-colors hover:bg-[var(--surface-sunken)]"
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={quantity}
                        aria-label={`Quantity of ${product.name}`}
                        onChange={(e) => setQuantity(product, Number(e.target.value))}
                        className="tabular h-8 w-14 rounded-lg border border-hairline bg-transparent text-center text-label font-bold text-primary"
                      />
                      <button
                        type="button"
                        aria-label={`One more ${product.name}`}
                        onClick={() => setQuantity(product, quantity + 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-hairline text-secondary transition-colors hover:bg-[var(--surface-sunken)]"
                      >
                        <Plus size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${product.name}`}
                        onClick={() => setQuantity(product, 0)}
                        className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:text-status-critical"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                   </div>

                    {/* The price box: only for roles allowed to adjust prices. */}
                    {product.service && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-hairline pt-2">
                        <Badge tone="info">Service, no stock</Badge>
                        <input
                          value={lineNotes[product.id] ?? ''}
                          onChange={(e) => setLineNotes((n) => ({ ...n, [product.id]: e.target.value }))}
                          placeholder="Where to? Lagos to Kano"
                          aria-label={`Note for ${product.name}`}
                          maxLength={80}
                          className="h-8 min-w-0 flex-1 rounded-lg border border-hairline bg-transparent px-2.5 text-label text-primary placeholder:text-muted"
                        />
                      </div>
                    )}

                    {showPrice && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-hairline pt-2">
                        <label className="flex items-center gap-2 text-caption font-semibold text-muted">
                          Price per unit
                          <span className="relative">
                            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-caption text-muted">₦</span>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={product.service ? undefined : 0}
                              step="any"
                              key={`${product.id}-${prices[product.id] ?? 'list'}`}
                              defaultValue={unitPrice}
                              aria-label={`Price per unit of ${product.name}`}
                              onBlur={(e) => {
                                const value = Number(e.target.value);
                                if (!priceOk(product, value)) e.target.value = String(listPrice);
                                setPrice(product, e.target.value);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                              }}
                              className="tabular h-8 w-28 rounded-lg border border-hairline bg-transparent pl-6 pr-2 text-label font-bold text-primary"
                            />
                          </span>
                        </label>
                        {off > 0 && (
                          <span className="tabular text-caption font-semibold text-status-critical">
                            {`−${naira(off, true)} below the system price`}</span>
                        )}
                        {unitPrice > listPrice && !product.service && (
                          <span className="tabular text-caption font-semibold text-[#0a7a0a] dark:text-[#4ec54e]">
                            {`+${naira((unitPrice - listPrice) * quantity, true)} above the system price`}</span>
                        )}
                        {prices[product.id] !== undefined && !product.service && (
                          <button
                            type="button"
                            onClick={() => setPrice(product, '')}
                            className="text-caption font-semibold text-brand-700 underline dark:text-brand-300"
                          >
                            {`Back to ${naira(listPrice, true)}`}
                          </button>
                        )}
                        {cost !== undefined && unitPrice < cost && (
                          <span className="tabular w-full text-caption font-semibold text-status-critical">
                            {`Below landed cost of ${naira(cost, true)} per unit`}</span>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="mt-3 space-y-1 px-1">
              {shift.changed && (
                <>
                  <div className="flex items-center justify-between text-label text-muted">
                    <span>At system price</span>
                    <span className="tabular">{naira(kobo(total - shift.net), true)}</span>
                  </div>
                  {shift.below > 0 && (
                    <div className="flex items-center justify-between text-label font-semibold text-status-critical">
                      <span>Below the system price</span>
                      <span className="tabular">−{naira(shift.below, true)}</span>
                    </div>
                  )}
                  {shift.above > 0 && (
                    <div className="flex items-center justify-between text-label font-semibold text-[#0a7a0a] dark:text-[#4ec54e]">
                      <span>Above the system price</span>
                      <span className="tabular">+{naira(shift.above, true)}</span>
                    </div>
                  )}
                </>
              )}
              <div className="flex items-center justify-between">
                <span className="text-caption font-semibold uppercase tracking-wide text-muted">Total</span>
                <span className="tabular text-title font-bold text-primary">{naira(total, true)}</span>
              </div>
            </div>

            {discount > 0 && canPrice && (
              <Field
                label="Reason for the discount"
                hint="Optional. Printed beside the discount on the proforma and invoice, for example Bulk order."
                className="mt-3"
              >
                <Input
                  value={discountNote}
                  onChange={(e) => setDiscountNote(e.target.value)}
                  placeholder="Bulk order"
                />
              </Field>
            )}
          </section>
        )}

        {/* the catalogue */}
        {distributor && (
          <section>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search the catalogue…"
              leading={<Search size={16} />}
            />

            {sellable.length === 0 ? (
              <EmptyState
                className="py-8"
                title="Nothing priced"
                description={`No active product carries a ${TIER_LABEL[distributor.category]} price. An administrator sets those on the product.`}
              />
            ) : (
              <ul className="mt-3 max-h-[320px] space-y-1 overflow-y-auto scrollbar-thin">
                {sellable.map((product) => {
                  const unitPrice = priceFor(product.id, product);
                  const inBasket = lines[product.id] ?? 0;
                  return (
                    <li key={product.id}>
                      <button
                        type="button"
                        onClick={() => setQuantity(product, inBasket + (product.moq ?? 1))}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-[var(--surface-sunken)]"
                      >
                        {/*
                          Picking the wrong SKU off a list of names that differ
                          by three characters — MF080GO against MF100RT — is
                          the expensive mistake this screen makes, and the one
                          a picture prevents outright. A service keeps the
                          space but not the frame, so the names stay in a line.
 */}
                        {product.service ? (
                          <span className="h-10 w-10 shrink-0" aria-hidden />
                        ) : (
                          <ProductShot
                            src={product.imageUrl}
                            alt=""
                            width={40}
                            className="h-10 w-10 shrink-0 border border-hairline"
                            rounded="rounded-lg"
                            imgClassName="p-0.5"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-body font-semibold text-primary">
                            {product.name}
                          </p>
                          <p className="tabular text-caption text-muted">
                            {product.service
                              ? `Service, no stock · ${unitPrice > 0 ? naira(unitPrice) : 'price it on the order'}`
                              : `${naira(unitPrice)} · ${product.unit}${product.moq > 1 ? ` · min ${product.moq}` : ''}`}
                          </p>
                        </div>
                        {inBasket > 0 && <Badge tone="brand">{count(inBasket)}</Badge>}
                        <Plus size={16} className="shrink-0 text-muted" aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        <Field label="Note" hint="Optional">
          <Textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Delivery instructions, a reference, anything the depot should know"
          />
        </Field>

        {/* submit */}
        <div className="sticky -bottom-5 z-10 -mx-5 -mb-5 border-t border-hairline surface-card px-5 pb-safe-4 pt-3 shadow-[0_-10px_24px_-18px_rgba(0,0,0,0.35)]">
          {needsApproval && (
            <p className="mb-2 text-caption leading-snug text-muted">
              {overThreshold
                ? `Over ${naira(threshold)}, so this needs a signature before it can be fulfilled.`
                : 'A price was changed from the system price, so this needs a signature before it can be fulfilled.'}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              icon={<Send size={15} />}
              loading={busy}
              disabled={!distributor || !chosen.length}
              onClick={() => void submit(true)}
            >
              {order
                ? order.status === 'draft'
                  ? needsApproval
                    ? 'Save and send for approval'
                    : 'Save and raise'
                  : 'Save changes'
                : needsApproval
                  ? 'Send for approval'
                  : 'Raise order'}
            </Button>
            {(!order || order.status === 'draft') && (
              <Button
                variant="outline"
                disabled={busy || !distributor || !chosen.length}
                onClick={() => void submit(false)}
              >
                {order ? 'Save as draft' : 'Save as draft'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Drawer>
  );
}
