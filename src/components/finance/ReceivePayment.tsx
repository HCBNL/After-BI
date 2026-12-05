/**
 * Money received from a customer, onto their account (finance's job).
 *
 * Not against one invoice: the money goes on the account and is drawn at
 * once against whatever is owed, oldest first. What is left stays on account
 * and is drawn by the next delivery note's invoice. See `receivePayment`.
 */
import { useState } from 'react';
import { Button, Field, Hint, Input, Modal, Select, useToast } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { receivePayment } from '@/lib/db';
import { naira, todayISO } from '@/lib/format';
import type { Distributor, Receipt } from '@/types';

const METHODS: { value: Receipt['method']; label: string }[] = [
  { value: 'transfer', label: 'Bank transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'card', label: 'Card' },
];

export function ReceivePaymentModal({
  distributor,
  onClose,
  onDone,
}: {
  distributor: Pick<Distributor, 'id' | 'company'>;
  onClose: () => void;
  onDone: () => void;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState(todayISO());
  const [method, setMethod] = useState<Receipt['method']>('transfer');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const value = Number(amount.replace(/,/g, ''));

  const save = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const out = await receivePayment({ distributor, amount: value, method, reference, paidOn, actor: user });
      const left = Math.max(0, value - out.drawn);
      toast.success(
        `${out.receiptNumber}: ${naira(value, true)} received`,
        out.drawn > 0
          ? `${naira(out.drawn, true)} settled what was owed${left > 0 ? `, ${naira(left, true)} stays on account` : ''}.`
          : 'Nothing was owed, so all of it stays on account for the next delivery.',
      );
      onDone();
    } catch (err) {
      toast.error('Not recorded', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Receive payment"
      footer={
        <>
          <Hint label="About receiving a payment">
            The money goes on the customer's account. It settles what they owe, oldest first, and anything left is used by
            their next delivery note.
          </Hint>
          <Button variant="ghost" onClick={onClose} disabled={busy} className="ml-auto">
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={busy} disabled={!(value > 0)}>
            Record
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-label font-semibold text-primary">{distributor.company}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (₦)" required>
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" autoFocus />
          </Field>
          <Field label="Date paid" required>
            <Input type="date" value={paidOn} max={todayISO()} onChange={(e) => setPaidOn(e.target.value)} />
          </Field>
          <Field label="Method">
            <Select value={method} onChange={(e) => setMethod(e.target.value as Receipt['method'])}>
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Reference">
            <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Teller or transfer reference" />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
