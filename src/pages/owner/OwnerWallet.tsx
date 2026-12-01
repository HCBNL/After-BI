/**
 * The API balance — the platform's own money, on the platform's own screen.
 *
 * WHAT IT IS FOR
 *
 * You buy Anthropic API credit in lumps: $20 here, $50 there. The schools then
 * spend it a lesson note at a time, and until this screen existed there was no
 * way to know how much of it was left short of signing in to the Anthropic
 * console and doing the arithmetic by hand. The failure that matters is not
 * overspending — it is a Tuesday morning where every teacher in every school
 * presses Generate and gets an error, because the key ran dry and nobody knew
 * it was close.
 *
 * SO THE SCREEN ANSWERS THREE THINGS, IN THIS ORDER
 *
 *   1. What is left.
 *   2. How many more drafts that buys, at what it has actually been costing.
 *   3. Roughly when it runs out if the schools carry on as they are.
 *
 * Everything else on the page — the per-month table, the per-school split — is
 * there to explain those three, not to compete with them.
 *
 * WHY THE TOP-UPS ARE TYPED IN
 *
 * Because there is no way to ask Anthropic for a balance from a browser. The
 * token counts are real and measured — the server stamps every generation — so
 * the only thing this cannot know is what you paid. You enter that once per
 * purchase and the estimate follows from real usage after it.
 *
 * WHY IT IS NOT ON ANY SCHOOL'S SCREEN
 *
 * It is the platform's accounting, and a school has no business seeing it. It
 * is also, more practically, a screen nobody but you opens more than once a
 * fortnight — so it is a lazily-loaded route in the owner's portal and its
 * data layer (`src/lib/aiWallet.ts`) is imported by this file and nothing
 * else. A teacher's browser never downloads a byte of it.
 */

import { useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Plus, Trash2, TriangleAlert, Wallet as WalletIcon } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Modal,
  StatTile,
  HintFooter,
  useToast,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { listSchools } from '@/lib/db';
import {
  addTopUp,
  buildWallet,
  listSpend,
  listTopUps,
  priceFor,
  removeTopUp,
  tokens,
  usd,
} from '@/lib/aiWallet';

function monthName(month: string): string {
  const [year, m] = month.split('-');
  const date = new Date(Number(year), Number(m) - 1, 1);
  if (Number.isNaN(date.getTime())) return month;
  return date.toLocaleDateString('en-NG', { month: 'long', year: 'numeric' });
}

export default function OwnerWallet() {
  const t = useT();
  const toast = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [amount, setAmount] = useState('20');
  const [paidOn, setPaidOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  /*
   * Three small reads, once. A year of months is twelve document gets, the
   * top-ups are one query, and the school list is already the cheapest thing
   * in the owner's console. Nothing here grows with the number of pupils on
   * the platform, which is the property that keeps this screen fast when the
   * rest of the business is not small any more.
   */
  const { data, loading, error, reload } = useAsync(
    async () => {
      const [spend, topUps, schools] = await Promise.all([
        listSpend(),
        listTopUps(),
        listSchools().catch(() => []),
      ]);
      return { spend, topUps, schools };
    },
    [],
    { handleError: true, label: t('Your API balance') },
  );

  const wallet = useMemo(
    () => buildWallet(data?.spend ?? [], data?.topUps ?? []),
    [data],
  );

  const schoolName = useMemo(() => {
    const map = new Map((data?.schools ?? []).map((s) => [s.id, s.name ?? s.id]));
    return (id: string) => map.get(id) ?? id;
  }, [data]);

  /** Every school that has spent anything, all months combined, biggest first. */
  const bySchool = useMemo(() => {
    const totals = new Map<string, { calls: number; cost: number }>();
    for (const month of data?.spend ?? []) {
      const price = priceFor(month.model);
      for (const [id, row] of Object.entries(month.schools ?? {})) {
        const current = totals.get(id) ?? { calls: 0, cost: 0 };
        current.calls += row.calls ?? 0;
        current.cost +=
          ((row.inputTokens ?? 0) / 1_000_000) * price.input +
          ((row.outputTokens ?? 0) / 1_000_000) * price.output;
        totals.set(id, current);
      }
    }
    return [...totals.entries()]
      .map(([id, t]) => ({ id, ...t }))
      .sort((a, b) => b.cost - a.cost);
  }, [data]);

  async function save() {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      toast.error(t('Enter what you paid, in US dollars.'));
      return;
    }
    setSaving(true);
    try {
      await addTopUp(value, paidOn, note);
      toast.success(`${usd(value)} added to the balance.`);
      setAddOpen(false);
      setNote('');
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save that.');
    } finally {
      setSaving(false);
    }
  }

  async function drop(id: string) {
    try {
      await removeTopUp(id);
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove it.');
    }
  }

  return (
    <>
      <PageHeader
        title={t('API balance')}
        description={t('What is left of the Anthropic credit the schools are spending, and roughly how long it lasts.')}
        actions={
          <Button icon={<Plus size={16} />} onClick={() => setAddOpen(true)}>
            {t('Record a top-up')}
          </Button>
        }
      />

      {loading && !data ? (
        <Loading label={t('Working out the balance')} variant="text" />
      ) : error ? (
        <Alert tone="critical" title={t('Could not read the usage')}>
          {error.message}{' '}
          <button type="button" onClick={reload} className="font-semibold underline">
            {t('Try again')}
          </button>
        </Alert>
      ) : (
        <div className="space-y-5">
          {/* ------------------------------------------------ the headline */}
          {wallet.paid === 0 ? (
            <Alert tone="info" title={t('Tell it what you have paid')}>
              {t('The token counts below are real — every generation is metered — but the balance needs the other half. Record what you last put on the key and this becomes an estimate you can act on.')}
            </Alert>
          ) : wallet.low ? (
            <Alert tone="warning" title={t('Running low')} icon={<TriangleAlert size={18} />}>
              {t('About')} {usd(wallet.balance)} {t('left')}
              {wallet.callsLeft !== null && `, which is roughly ${wallet.callsLeft} more drafts`}
              {wallet.runsOut &&
                ` — around ${wallet.runsOut.toLocaleDateString('en-NG', { day: 'numeric', month: 'long' })} at the current rate`}
              {t('. Worth topping up before a Monday.')}
            </Alert>
          ) : null}

          <div className="gs-tiles grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label={t('Balance left')}
              value={usd(wallet.balance)}
              tone={wallet.low ? 'critical' : wallet.balance > 0 ? 'good' : 'warning'}
            />
            <StatTile
              label={t('Drafts left')}
              value={wallet.callsLeft !== null ? String(wallet.callsLeft) : '—'}
            />
            <StatTile
              label={t('Cost per draft')}
              value={wallet.perCall !== null ? usd(wallet.perCall) : '—'}
            />
            <StatTile
              label={t('Runs out')}
              value={
                wallet.runsOut
                  ? wallet.runsOut.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })
                  : '—'
              }
            />
          </div>

          {/* ------------------------------------------------ what it rests on */}
          <Card>
            <CardHeader title={t('How that is worked out')} />
            <dl className="mt-1 divide-y divide-[var(--border-hairline)] text-[13.5px]">
              {[
                ['Topped up', usd(wallet.paid), 'What you have told this screen you paid.'],
                ['Spent', usd(wallet.spent), 'Real tokens, priced at the model that spent them.'],
                ['Generations', String(wallet.calls), 'Every press of Generate, across every school.'],
                [
                  'Tokens',
                  `${tokens(wallet.inputTokens)} in · ${tokens(wallet.outputTokens)} out`,
                  'Counted by the server after each call, not estimated.',
                ],
                [
                  'Spending now',
                  wallet.perDay !== null ? `${usd(wallet.perDay)} a day` : '—',
                  'Averaged over this month and last.',
                ],
              ].map(([label, value, hint]) => (
                <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5">
                  <dt className="min-w-0">
                    <span className="font-semibold text-primary">{label}</span>
                    <span className="ml-2 text-[12px] text-muted">{hint}</span>
                  </dt>
                  <dd className="font-mono text-[13.5px] font-bold text-primary">{value}</dd>
                </div>
              ))}
            </dl>
            <HintFooter>
              {t('An estimate, not an invoice. The token counts are exact; the prices are Anthropic\'s published rates per million tokens, and your real bill may differ slightly — caching and batching both make it cheaper, never dearer. Check the Anthropic console before acting on anything close to the line.')}
            </HintFooter>
          </Card>

          {/* ------------------------------------------------ who is spending */}
          {bySchool.length > 0 && (
            <Card>
              <CardHeader title={t('Which school is spending it')} />
              <ul className="mt-1 divide-y divide-[var(--border-hairline)]">
                {bySchool.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-4 py-2.5">
                    <span className="min-w-0 truncate text-[13.5px] font-semibold text-primary">
                      {schoolName(row.id)}
                    </span>
                    <span className="shrink-0 text-[12.5px] text-muted">
                      {row.calls} {t('draft')}{row.calls === 1 ? '' : 's'} ·{' '}
                      <span className="font-mono font-bold text-primary">{usd(row.cost)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <HintFooter>
                {t('Token counts only — no child, no mark and no name leaves a school\'s records to get here. See the note on')} <code>aiSpend</code> {t('in')} <code>api/lesson-note.ts</code>.
              </HintFooter>
            </Card>
          )}

          {/* ------------------------------------------------------ by month */}
          {(data?.spend.length ?? 0) > 0 && (
            <Card>
              <CardHeader title={t('Month by month')} />
              <ul className="mt-1 divide-y divide-[var(--border-hairline)]">
                {data!.spend.map((month) => (
                  <li key={month.month} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                    <span className="text-[13.5px] font-semibold text-primary">
                      {monthName(month.month)}
                      <Badge tone="neutral" className="ml-2">
                        {priceFor(month.model).label}
                      </Badge>
                    </span>
                    <span className="text-[12.5px] text-muted">
                      {month.calls} {t('draft')}{month.calls === 1 ? '' : 's'} ·{' '}
                      {tokens(month.inputTokens)} {t('in ·')} {tokens(month.outputTokens)} {t('out ·')}{' '}
                      <span className="font-mono font-bold text-primary">{usd(month.cost)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* ----------------------------------------------------- top-ups */}
          <Card>
            <CardHeader title={t('What you have paid')} />
            {data?.topUps.length ? (
              <ul className="mt-1 divide-y divide-[var(--border-hairline)]">
                {data.topUps.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-4 py-2.5">
                    <span className="min-w-0">
                      <span className="font-mono text-[13.5px] font-bold text-primary">
                        {usd(t.amount)}
                      </span>
                      <span className="ml-2 text-[12.5px] text-muted">
                        {t.at}
                        {t.note && ` · ${t.note}`}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void drop(t.id)}
                      aria-label={`Remove the ${usd(t.amount)} top-up`}
                      className="shrink-0 text-muted transition-colors hover:text-status-critical"
                    >
                      <Trash2 size={15} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[13.5px] leading-relaxed text-secondary">
                {t('Nothing recorded yet.')}
              </p>
            )}
          </Card>

        </div>
      )}

      {/* --------------------------------------------------------- the form */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={t('Record a top-up')}
        description={t('What you paid Anthropic, in US dollars. Everything else is measured for you.')}
        footer={
          <>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button icon={<WalletIcon size={16} />} onClick={() => void save()} loading={saving}>
              {t('Add it')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label={t('Amount paid (USD)')} required>
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="20"
            />
          </Field>
          <Field label={t('Date paid')} required>
            <Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          </Field>
          <Field label={t('Note')} hint={t('Optional — which card, which invoice.')}>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('e.g. auto-reload, GTB card')}
            />
          </Field>
        </div>
      </Modal>
    </>
  );
}
