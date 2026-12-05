/**
 * One order, everything about it, and everything you can do to it.
 *
 * WHAT DECIDES WHICH BUTTONS APPEAR
 *
 * `orderAmendment()` in `lib/amend.ts`, and nothing in this file. That module
 * is the single answer to "may this person change this record right now", and
 * `firestore.rules` mirrors it: so a button drawn here is a write that will
 * land, and a write that would be refused is a button that was never drawn. An
 * app full of controls that throw "permission denied" teaches people to
 * distrust every control in it.
 *
 * WHAT THIS SCREEN GAINED
 *
 * The version this replaces could only approve, reject and fulfil. There was no
 * way to edit an order, no way to pull one back out of the approval queue, and
 * no way to cancel one: so a wrong quantity meant rejecting the order and
 * raising a duplicate, and the duplicates are still in the data. Now:
 *
 *   Edit     a draft, or anything at all if you are an administrator
 *   Recall   your own order, back out of the queue and into your drafts
 *   Send     a draft on for approval
 *   Cancel   anything that has not already shipped
 *
 * Each one is gated by the stage the order is in, and when nothing is permitted
 * the screen says why rather than simply showing no buttons.
 */

import { useState } from 'react';
import { Ban, Check, Pencil, Printer, ReceiptText, Send, Truck, Undo2, X } from 'lucide-react';
import { AdjustPriceModal } from '@/pages/finance/AdjustPriceModal';
import { Alert, Badge, Button, ConfirmDialog, Divider, Drawer, Field, Hint, Textarea, useToast } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { useOrg } from '@/context/OrgContext';
import { cancelOrder, decideOrder, ensureDeliveryNumber, getOrder, invoiceForOrder, listApproverPool, recallOrder, submitOrder } from '@/lib/db';
import { isFinance, issuesDN } from '@/lib/roles';
import { DeliverySheet } from './DeliverySheet';
import { pickApprovers } from '@/lib/approvals';
import { orderAmendment } from '@/lib/amend';
import { formatDateTime, naira, count } from '@/lib/format';
import { printDocument } from '@/lib/print';
import { PORTAL_ROOT } from '@/lib/tiles';
import { Link } from 'react-router-dom';
import { effectiveLines, kobo, lineChange, listPriceOf, orderNet, priceShift, summarise } from '@/lib/pricing';
import { ORDER_STATUS_LABEL, ROLE_LABEL, type Order } from '@/types';

export function OrderDrawer({
  orderId,
  onClose,
  onChanged,
  onEdit,
}: {
  orderId: string | null;
  onClose: () => void;
  onChanged: () => void;
  /** Hands the loaded order back up so the page can open the form on it. */
  onEdit: (order: Order) => void;
}) {
  const { user } = useAuth();
  const { settings, distributorById } = useOrg();
  const toast = useToast();

  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | 'approve' | 'reject' | 'recall' | 'cancel'>(null);
  /* A recall or cancel reason, shared by both confirm dialogs below. */
  const [reason] = useState('');

  /*
   * Keyed on the order id, so the drawer never shows the PREVIOUS answer for a
   * new order. Without the key, opening a just raised order showed the empty
   * result from when no order was open ("That order no longer exists") until
   * the read came back a moment later.
   */
  const { data: order, loading: fetching, reload } = useAsync(
    async () => {
      if (!orderId) return null;
      /* A just raised order can take a beat to be readable; ask once more before saying it is gone. */
      const first = await getOrder(orderId);
      if (first) return first;
      await new Promise((resolve) => setTimeout(resolve, 900));
      return getOrder(orderId);
    },
    [orderId],
    { key: orderId ?? '' },
  );
  /* Undefined means "not here yet"; null means the read came back empty. */
  const loading = fetching || order === undefined;

  /*
   * EVERY HOOK ABOVE THE EARLY RETURN, WITHOUT EXCEPTION.
   *
   * This one sat below `if (!orderId) return null` for a while and it cost a
   * whole screen: with no order selected the component returned before reaching
   * it, so React counted one fewer hook; the moment a row was tapped the hook
   * ran and the counts disagreed, which is React error #310 and takes the
   * drawer down with it. The route sweep never caught it because it only ever
   * renders the closed drawer: it took clicking a row to find.
   *
   * The pool of approvers for a draft being sent on, same as `NewOrderDrawer`
   * builds when raising one.
 */
  const { data: members } = useAsync(() => listApproverPool(), []);

  /* The invoice raised from this order, if any: the proforma prints its payment status. */
  const { data: orderInvoice, reload: reloadInvoice } = useAsync(
    () => (order ? invoiceForOrder(order) : Promise.resolve(null)),
    [order?.id, order?.status],
  );
  const [adjusting, setAdjusting] = useState(false);

  if (!orderId) return null;

  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      setNote('');
      reload();
      onChanged();
      toast.success(done);
    } catch (err) {
      /*
       * The message is shown, not swallowed.
       *
       * `fulfilOrder` throws a sentence naming the products that are short and
       * by how much: "Not enough stock in this depot for Malta 50cl (40 of
       * 120)". That is the entire value of the check, and a generic "Something
       * went wrong" toast throws it away and sends somebody to the stock screen
       * to work out which line failed.
 */
      toast.error('That did not go through', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const canDecide =
    user && order?.status === 'pending_approval' && ((order.approvers ?? []).includes(user.id) || user.role === 'super_admin');

  const canFulfil = user && order?.status === 'approved' && issuesDN(user.role);

  const alreadyDecided =
    user && order?.approvals?.some((a) => a.uid === user.id && a.decision === 'approved');

  /* The one source of truth for edit / recall / cancel. See `lib/amend.ts`. */
  const amend = orderAmendment(user, order ?? null);
  const priced = summarise(order?.lines ?? []);
  const shift = priceShift(order?.lines ?? []);
  const root = user ? PORTAL_ROOT[user.role] : '';

  const approversFor = () => (user ? pickApprovers(members, settings, user) : []);

  return (
    <Drawer
      open
      onClose={onClose}
      width="max-w-2xl"
      title={loading ? 'Loading…' : (order?.orderNumber ?? 'Order')}
    >
      {loading && (
        <div className="space-y-3">
          <div className="skeleton h-5 w-40 rounded-lg" />
          <div className="skeleton h-24 w-full rounded-xl" />
          <div className="skeleton h-40 w-full rounded-xl" />
        </div>
      )}

      {!loading && !order && (
        <Alert tone="critical" title="That order no longer exists" defaultOpen>
          It may have been cancelled. Close this and refresh the list.
        </Alert>
      )}

      {order && (
        <div className="space-y-5">
          {/* the header */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-lead font-semibold text-primary">{order.distributorName}</p>
              <p className="mt-0.5 text-label text-muted">
                {`Raised by ${order.createdByName} · ${formatDateTime(order.createdAt)}${order.deliveryNumber ? ` · Delivery note ${order.deliveryNumber}` : ''}`}
              </p>
            </div>
            <Badge
              tone={
                order.status === 'fulfilled'
                  ? 'good'
                  : order.status === 'rejected'
                    ? 'critical'
                    : order.status === 'pending_approval'
                      ? 'gold'
                      : order.status === 'approved'
                        ? 'info'
                        : 'neutral'
              }
            >
              {ORDER_STATUS_LABEL[order.status]}
            </Badge>
          </div>

          {/*
            AMENDED AFTER IT WAS DECIDED: said on the record itself.

            The amendment is stamped onto the order: who changed it and when.
            An amendment nobody can see on the record is indistinguishable from
            the original having always said this.
 */}
          {order.amendedAt && (
            <Alert tone="warning" title="This order was amended after it was decided" defaultOpen>
              {`Changed by ${order.amendedBy ?? 'an administrator'} on ${formatDateTime(order.amendedAt)}.`}</Alert>
          )}

          {order.status === 'draft' && order.recalledAt && (
            <Alert tone="info" title="Recalled from approval" defaultOpen>
              {order.recallReason
                ? `${order.recalledBy ?? 'Somebody'} pulled this back on ${formatDateTime(order.recalledAt)}, giving this reason: ${order.recallReason}. Every signature was cleared, so sending it again asks for them afresh.`
                : `${order.recalledBy ?? 'Somebody'} pulled this back on ${formatDateTime(order.recalledAt)}. Every signature was cleared, so sending it again asks for them afresh.`}</Alert>
          )}

          {order.status === 'cancelled' && (
            <Alert tone="critical" title="This order was cancelled" defaultOpen>
              {order.cancelReason
                ? `${order.cancelledBy ?? 'Somebody'} cancelled it, giving this reason: ${order.cancelReason}. It is kept rather than deleted because its number has been quoted.`
                : `${order.cancelledBy ?? 'Somebody'} cancelled it. It is kept rather than deleted because its number has been quoted.`}</Alert>
          )}

          {order.note && (
            <Alert tone="info" title="Note on this order" defaultOpen>
              {order.note}
            </Alert>
          )}

          {/* what you can change */}
          <div className="flex flex-wrap items-center gap-2">
            {/*
              PRINT IS ALWAYS AVAILABLE, AT EVERY STAGE.

              A proforma is what a rep sends a distributor to get the order
              agreed, which happens while it is still a draft: so gating this
              on approval would remove it from the only moment it is used. A
              cancelled order can be printed too: somebody is usually printing
              it to explain why it was cancelled.
 */}
            {settings && (
              <Button
                size="sm"
                variant="outline"
                icon={<Printer size={15} />}
                onClick={() => {
                  try {
                    printDocument({
                      kind: 'proforma',
                      order,
                      invoice: orderInvoice ?? null,
                      distributor: distributorById(order.distributorId) ?? null,
                      company: {
                        settings,
                        preparedBy: order.createdByName,
                        preparedByRole: ROLE_LABEL[order.createdByRole],
                      },
                    });
                  } catch (err) {
                    toast.error('Could not print', err instanceof Error ? err.message : undefined);
                  }
                }}
              >
                Proforma
              </Button>
            )}
            {settings && order.status === 'fulfilled' && (
              <Button
                size="sm"
                variant="outline"
                icon={<Truck size={15} />}
                onClick={async () => {
                  try {
                    /* Orders fulfilled before delivery notes were numbered get their DN on first print. */
                    let deliveryNumber = order.deliveryNumber;
                    if (!deliveryNumber) {
                      deliveryNumber = await ensureDeliveryNumber(order.id).catch(() => undefined);
                      if (deliveryNumber) reload();
                    }
                    printDocument({
                      kind: 'delivery',
                      order: { ...order, deliveryNumber },
                      distributor: distributorById(order.distributorId) ?? null,
                      company: { settings },
                    });
                  } catch (err) {
                    toast.error('Could not print', err instanceof Error ? err.message : undefined);
                  }
                }}
              >
                Delivery note
              </Button>
            )}

            {/* A lower price after delivery: a credit note against the unpaid invoice. */}
            {user &&
              isFinance(user.role) &&
              (order.status === 'approved' || order.status === 'fulfilled') &&
              (!orderInvoice || (orderInvoice.status !== 'void' && orderInvoice.total - (orderInvoice.amountPaid ?? 0) > 0)) && (
                <Button size="sm" variant="outline" icon={<ReceiptText size={15} />} disabled={busy} onClick={() => setAdjusting(true)}>
                  Adjust price
                </Button>
              )}

            {amend.canEdit && (
              <Button
                size="sm"
                variant="outline"
                icon={<Pencil size={15} />}
                disabled={busy}
                onClick={() => onEdit(order)}
              >
                Edit
              </Button>
            )}

            {amend.canRecall && (
              <Button
                size="sm"
                variant="outline"
                icon={<Undo2 size={15} />}
                disabled={busy}
                onClick={() => setConfirm('recall')}
              >
                Recall
              </Button>
            )}

            {order.status === 'draft' && amend.canEdit && (
              <Button
                size="sm"
                icon={<Send size={15} />}
                loading={busy}
                onClick={() =>
                  run(async () => {
                    const status = await submitOrder(order.id, approversFor(), user!);
                    return status;
                  }, 'Sent for approval')
                }
              >
                Send for approval
              </Button>
            )}

            {amend.canCancel && order.status !== 'cancelled' && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Ban size={15} />}
                disabled={busy}
                onClick={() => setConfirm('cancel')}
              >
                Cancel order
              </Button>
            )}
          </div>

          {/*
            When nothing is permitted, say why.

            A screen with no buttons is indistinguishable from a screen that is
            broken, and "why can't I edit this" was the single most common
            question about the old app. `amend.reason` is always a sentence
            naming the stage and who can act.
          */}
          {!amend.canEdit && !amend.canRecall && !amend.canCancel && amend.reason && (
            <div className="rounded-xl border border-hairline surface-sunken px-3.5 py-2.5 text-label leading-snug text-muted">
              <p>{amend.reason}</p>
              {order.status === 'fulfilled' && root && user?.role !== 'sales_rep' && (
                <Link
                  to={`${root}/returns?new=1&account=${order.distributorId}`}
                  className="mt-2 inline-flex items-center gap-1 text-label font-semibold text-brand-700 hover:underline dark:text-brand-300"
                >
                  <Undo2 size={13} aria-hidden /> {` Raise a return for ${order.distributorName}`}
                </Link>
              )}
            </div>
          )}

          {amend.canRecall && !amend.canEdit && amend.reason && (
            <p className="text-caption leading-snug text-muted">{amend.reason}</p>
          )}

          {amend.byOverride && (amend.canEdit || amend.canCancel) && (
            <p className="text-caption leading-snug text-muted">
              You can change this because you are an administrator. The change is recorded against
              your name and shown on the order.
            </p>
          )}

          {/* A changed price is stated before anybody signs, not discovered after: red below the system price, green above. */}
          {shift.changed && (
            <Alert tone="warning" title="Price changed from the system price">
              <span className="block">
                {`${order.priceAdjustedBy ? `Set by ${order.priceAdjustedBy}. ` : ''}At the system price this order is ${naira(kobo(order.total - shift.net), true)}; it is charged at ${naira(order.total, true)}.`}
              </span>
              {shift.below > 0 && (
                <span className="tabular mt-1 block font-bold text-status-critical">{`−${naira(shift.below, true)} below the system price`}</span>
              )}
              {shift.above > 0 && (
                <span className="tabular mt-1 block font-bold text-[#0a7a0a] dark:text-[#4ec54e]">{`+${naira(shift.above, true)} above the system price`}</span>
              )}
            </Alert>
          )}

          {/* Supplied short: the order as approved beside what the delivery note took out. */}
          {order.ordered && (
            <section>
              <h3 className="mb-2 flex items-center gap-1.5 text-micro font-semibold uppercase tracking-[0.12em] text-muted">
                Ordered and supplied
                <Hint label="About ordered and supplied">
                  The depot supplied less than was ordered. Only what was supplied left stock and was invoiced; the order is
                  closed, and anything paid ahead for the rest stays on the customer's account.
                </Hint>
              </h3>
              <div className="surface-card overflow-hidden rounded-2xl border border-hairline">
                <div className="grid grid-cols-[minmax(0,1fr)_64px_64px] gap-2 border-b border-hairline px-4 py-2 text-micro font-semibold uppercase tracking-wide text-muted">
                  <span>Product</span>
                  <span className="text-right">Ordered</span>
                  <span className="text-right">Supplied</span>
                </div>
                {order.ordered.lines.map((line, i) => {
                  const out = order.supplied?.[i] ?? 0;
                  return (
                    <div key={`${line.productId}-${i}`} className="grid grid-cols-[minmax(0,1fr)_64px_64px] gap-2 border-b border-hairline px-4 py-2 text-label last:border-0">
                      <span className="min-w-0 truncate font-semibold text-primary">{line.productName}</span>
                      <span className="tabular text-right text-secondary">{count(line.quantity)}</span>
                      <span className={`tabular text-right font-bold ${out < line.quantity ? 'text-status-critical' : 'text-primary'}`}>{count(out)}</span>
                    </div>
                  );
                })}
                <div className="space-y-1 surface-sunken px-4 py-3 text-label">
                  <div className="flex justify-between text-muted">
                    <span>Ordered</span>
                    <span className="tabular">{naira(order.ordered.total, true)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-status-critical">
                    <span>Not supplied, not billed</span>
                    <span className="tabular">({naira(order.shortTotal ?? kobo(order.ordered.total - order.total), true)})</span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* the lines */}
          <section>
            {/*
              The prices are what they were, not what they are.

              Worth being able to ask, because the first question anybody has
              when a six-week-old order does not match today's price list is
              whether the system is wrong. Behind the (i) rather than under the
              total: it is asked once and then never again. See the snapshot
              note at the top of `types/index.ts`.
            */}
            <h3 className="mb-2 flex items-center gap-1.5 text-micro font-semibold uppercase tracking-[0.12em] text-muted">
              {order.lines.length === 1 ? '1 line' : `${count(order.lines.length)} lines`}
              <Hint label="About these prices">
                Prices as they were when the order was raised, not today’s.
              </Hint>
            </h3>

            <div className="surface-card overflow-hidden rounded-2xl border border-hairline">
              {effectiveLines(order).map((line, index) => (
                <div
                  key={`${line.productId}-${index}`}
                  className="flex items-start justify-between gap-3 border-b border-hairline px-4 py-3 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-body font-semibold text-primary">
                      {line.productName}
                      {line.service && <span className="ml-2 align-middle"><Badge tone="info">Service</Badge></span>}
                    </p>
                    {line.note && <p className="mt-0.5 text-caption font-medium text-secondary">{line.note}</p>}
                    <p className="tabular mt-0.5 text-caption text-muted">
                      {count(line.quantity)} ×{' '}
                      {!line.service && listPriceOf(line) !== line.unitPrice && (
                        <span className="line-through">{naira(listPriceOf(line), true)}</span>
                      )}{' '}
                      {naira(line.unitPrice, true)} · {line.unit}
                    </p>
                    {(() => {
                      /* Against the price as raised, not after any credit note. */
                      const raised = order.lines[index] ?? line;
                      const change = lineChange(raised);
                      const per = kobo(raised.unitPrice - listPriceOf(raised));
                      if (change < 0) {
                        return (
                          <p className="tabular mt-0.5 text-caption font-semibold text-status-critical">
                            {`−${naira(-change, true)} below the system price (−${naira(-per, true)} per unit)`}
                          </p>
                        );
                      }
                      if (change > 0) {
                        return (
                          <p className="tabular mt-0.5 text-caption font-semibold text-[#0a7a0a] dark:text-[#4ec54e]">
                            {`+${naira(change, true)} above the system price (+${naira(per, true)} per unit)`}
                          </p>
                        );
                      }
                      return null;
                    })()}
                    {line.creditAmount > 0 && (
                      <p className="tabular mt-0.5 text-caption text-muted">{`Was ${naira(line.priceBeforeCredit, true)} until the credit note`}</p>
                    )}
                  </div>
                  <p className="tabular shrink-0 text-body font-bold text-primary">
                    {naira(line.lineTotal, true)}
                  </p>
                </div>
              ))}

              {priced.discount > 0 && (
                <div className="space-y-1 border-b border-hairline px-4 py-3 text-label">
                  <div className="flex items-center justify-between text-muted">
                    <span>Normal price</span>
                    <span className="tabular">{naira(priced.gross, true)}</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold text-[#0a7a0a] dark:text-[#4ec54e]">
                    <span>{`Discount${order.discountNote ? ` (${order.discountNote})` : ''}`}</span>
                    <span className="tabular">({naira(priced.discount, true)})</span>
                  </div>
                </div>
              )}

              {(order.creditTotal ?? 0) > 0 && (
                <div className="space-y-1 border-b border-hairline px-4 py-3 text-label">
                  <div className="flex items-center justify-between text-muted">
                    <span>Order total as approved</span>
                    <span className="tabular">{naira(order.total, true)}</span>
                  </div>
                  {(order.credits ?? []).map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-3 font-semibold text-primary">
                      <span className="min-w-0 truncate">
                        {`Credit note ${c.creditNumber}`}
                        <span className="font-normal text-muted"> · {c.reason}</span>
                      </span>
                      <span className="tabular shrink-0">({naira(c.total, true)})</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 surface-sunken px-4 py-3">
                <p className="text-caption font-semibold uppercase tracking-wide text-muted">
                  {(order.creditTotal ?? 0) > 0 ? 'Total after credit' : 'Total'}
                </p>
                <p className="tabular text-title font-bold text-primary">{naira(orderNet(order), true)}</p>
              </div>
            </div>

          </section>

          {/* the signatures */}
          {(order.approvers ?? []).length > 0 && (
            <section>
              <Divider label="Approvals" className="mb-3" />
              <ul className="space-y-2">
                {order.approvers.map((uid) => {
                  const decision = order.approvals?.find((a) => a.uid === uid);
                  return (
                    <li
                      key={uid}
                      className="flex items-start justify-between gap-3 rounded-xl border border-hairline px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-label font-semibold text-primary">
                          {order.approverNames?.[uid] ?? 'Approver'}
                        </p>
                        {decision?.note && (
                          <p className="mt-0.5 text-caption leading-snug text-muted">{decision.note}</p>
                        )}
                        {decision && (
                          <p className="mt-0.5 text-caption text-muted">
                            {formatDateTime(decision.decidedAt)}
                          </p>
                        )}
                      </div>
                      <Badge
                        tone={
                          !decision ? 'neutral' : decision.decision === 'approved' ? 'good' : 'critical'
                        }
                      >
                        {!decision ? 'Waiting' : decision.decision === 'approved' ? 'Signed' : 'Rejected'}
                      </Badge>
                    </li>
                  );
                })}
                {/* A super admin may sign an order that did not name them; their
                    decision and comment must show too, not vanish. */}
                {(order.approvals ?? [])
                  .filter((decision) => !order.approvers.includes(decision.uid))
                  .map((decision) => (
                    <li
                      key={decision.uid}
                      className="flex items-start justify-between gap-3 rounded-xl border border-hairline px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-label font-semibold text-primary">{decision.name}</p>
                        {decision.note && <p className="mt-0.5 text-caption leading-snug text-muted">{decision.note}</p>}
                        <p className="mt-0.5 text-caption text-muted">{formatDateTime(decision.decidedAt)}</p>
                      </div>
                      <Badge tone={decision.decision === 'approved' ? 'good' : 'critical'}>
                        {decision.decision === 'approved' ? 'Signed' : 'Rejected'}
                      </Badge>
                    </li>
                  ))}
              </ul>
            </section>
          )}

          {/* what you can do */}
          {canDecide && !alreadyDecided && (
            <section className="rounded-2xl border border-hairline surface-sunken p-4">
              <div className="flex items-center gap-1.5">
                <h3 className="text-body font-semibold text-primary">Your signature</h3>
                <Hint label="About your signature">
                  This order cannot move until you decide. A rejection needs a reason; it is what
                  the person who raised it will read.
                </Hint>
              </div>

              <Field className="mt-3">
                <Textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional on approval, required on rejection"
                />
              </Field>

              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  icon={<Check size={15} />}
                  loading={busy}
                  onClick={() => setConfirm('approve')}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  icon={<X size={15} />}
                  disabled={busy}
                  onClick={() => {
                    if (!note.trim()) {
                      toast.warning('A rejection needs a reason', 'Say what has to change.');
                      return;
                    }
                    setConfirm('reject');
                  }}
                >
                  Reject
                </Button>
              </div>
            </section>
          )}

          {canFulfil && (
            <DeliverySheet
              order={order}
              onDone={() => {
                reload();
                reloadInvoice();
                onChanged();
              }}
            />
          )}

          {order.status === 'draft' && !order.recalledAt && (
            <Alert tone="warning" title="This is still a draft">
              Nobody has been asked to sign it yet. Use <strong>Send for approval</strong> above when
              it is ready.
            </Alert>
          )}
        </div>
      )}

      <AdjustPriceModal
        open={adjusting}
        invoice={orderInvoice ?? null}
        order={order ?? null}
        onClose={() => setAdjusting(false)}
        onDone={() => {
          reload();
          reloadInvoice();
          onChanged();
        }}
      />

      <ConfirmDialog
        open={confirm === 'recall'}
        onClose={() => setConfirm(null)}
        title="Recall this order?"
        message="It goes back to your drafts and comes out of everyone's approval queue. Any signatures already given are cleared, so sending it again asks for them afresh, which is the point: nobody should be recorded as approving lines they never saw."
        confirmLabel="Recall"
        loading={busy}
        onConfirm={() => {
          setConfirm(null);
          void run(() => recallOrder(order!.id, user!, reason.trim() || undefined), 'Recalled to drafts');
        }}
      />

      <ConfirmDialog
        open={confirm === 'cancel'}
        onClose={() => setConfirm(null)}
        title="Cancel this order?"
        message="It stays in the list as cancelled rather than disappearing, because its number has been quoted. A fulfilled order cannot be cancelled. Raise a return instead."
        confirmLabel="Cancel order"
        tone="danger"
        loading={busy}
        onConfirm={() => {
          setConfirm(null);
          void run(() => cancelOrder(order!.id, user!, reason.trim() || undefined), 'Order cancelled');
        }}
      />

      <ConfirmDialog
        open={confirm === 'reject'}
        onClose={() => setConfirm(null)}
        title="Reject this order?"
        message="The person who raised it will see your reason and can send it again."
        confirmLabel="Reject"
        tone="danger"
        loading={busy}
        onConfirm={() => {
          setConfirm(null);
          void run(() => decideOrder(order!.id, 'rejected', user!, note.trim()), 'Rejected');
        }}
      />

      <ConfirmDialog
        open={confirm === 'approve'}
        onClose={() => setConfirm(null)}
        title="Approve this order?"
        message="Check the lines, prices and any discount now. Once approved it can be fulfilled, and once fulfilled with a delivery note it can never be edited or reversed by anyone, including the super admin. The only way back after that is a return raised on the customer's account."
        confirmLabel="Approve"
        loading={busy}
        onConfirm={() => {
          setConfirm(null);
          void run(() => decideOrder(order!.id, 'approved', user!, note.trim() || undefined), 'Approved');
        }}
      />

    </Drawer>
  );
}
