/**
 * The price list, and what every school on it is worth.
 *
 * WHY THE OWNER NEEDS A SCREEN FOR THIS
 *
 * Because until now the only number the platform held about money was
 * `subscriptionFee` — one figure per school, typed by hand, with nothing behind
 * it. That is enough to add up and not enough to sell with: it cannot answer
 * "what would a 400-pupil school pay", it cannot be shown to a proprietor, and
 * six months later nobody can say why one school pays ₦90,000 and another pays
 * ₦140,000.
 *
 * So there are two halves here, and the order matters.
 *
 *   1. THE LIST. Plans in naira, per pupil, per term — the unit a Nigerian
 *      proprietor already budgets in. Editable, and published to the product
 *      page, so the price a visitor sees and the price the owner charges are
 *      the same number in one document.
 *
 *   2. THE BOOK. Every school, its plan, its roll, and what that comes to this
 *      term. `feeFor()` resolves the list against the negotiated figure and
 *      says which of the two it used, so a total is never a number the owner
 *      has to reverse-engineer.
 *
 * The calculator between them is not decoration. It is the thing that gets
 * opened on a phone in the middle of a conversation with a head teacher.
 */

import { useT } from '@/lib/i18n';
import { Hint } from '@/components/ui/Hint';
import { useMemo, useState, type FormEvent } from 'react';
import { BadgeCheck, Calculator, Check, Crown, Lock, Plus, Save, Star, Trash2 } from 'lucide-react';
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
  Select,
  Switch,
  Textarea,
  useToast,
  HintFooter,
} from '@/components/ui';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/context/AuthContext';
import { listSchools, updateSchoolTenant } from '@/lib/db';
import { DEFAULT_CUSTOM, feeFor, getPricing, savePricing, type Plan, type Pricing } from '@/lib/pricing';
import { CAPABILITIES, planTier, resolveAccess, TIERS, tierName, tierReaches, type Access, type Tier } from '@/lib/plans';
import { PlanBadge } from '@/components/brand/PlanBadge';
// One naira formatter for the whole app. `pricing.ts` had a second one that
// hand-rolled the grouping and prefix; both produced identical output, so the
// duplicate was removed rather than kept in step by hand.
import { naira } from '@/lib/format';
import { cn } from '@/lib/cn';

/**
 * Keep an edited plan where it was in the list.
 *
 * Rebuilding as `[...others, cleaned]` is the simple way to write the update,
 * and on its own it moves whatever was just edited to the end — so an owner
 * who fixed a typo in the first plan found their price list reordered. This
 * sorts the rebuilt array back into the order it had before the edit.
 */
function byOriginalOrder(before: Plan[], editedId: string) {
  const rank = new Map(before.map((p, i) => [p.id, i]));
  return (a: Plan, b: Plan) =>
    (rank.get(a.id) ?? (a.id === editedId ? -1 : before.length)) -
    (rank.get(b.id) ?? (b.id === editedId ? -1 : before.length));
}

const BLANK: Plan = {
  id: '',
  name: '',
  tagline: '',
  perStudentPerTerm: 1_000,
  minimumPerTerm: 50_000,
  aiCreditsPerTerm: 300,
  features: [],
  tier: 'standard',
};

export default function OwnerPricing() {
  const t = useT();
  const { user } = useAuth();
  const toast = useToast();

  const { data, loading, reload } = useAsync(async () => {
    const [pricing, schools] = await Promise.all([getPricing(), listSchools()]);
    return { pricing, schools };
  }, []);

  const [editing, setEditing] = useState<{ plan: Plan; isNew: boolean } | null>(null);
  const [removing, setRemoving] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* The calculator's two inputs. Kept as strings so the boxes can be emptied. */
  const [calcRoll, setCalcRoll] = useState('300');
  const [calcPlan, setCalcPlan] = useState('');

  const plans = data?.pricing.plans ?? [];
  const schools = data?.schools ?? [];
  const planById = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans]);

  /**
   * The book: one row per school, priced.
   *
   * `seats` is the roll at last count, which is what a term is billed on — not
   * a live count of `students`, because the owner is not a member of any school
   * and cannot read one child's record from here. The rules see to that.
   */
  const book = useMemo(
    () =>
      schools.map((school) => {
        const plan = school.planId ? planById.get(school.planId) : undefined;
        const roll = school.seats ?? 0;
        return { school, plan, roll, ...feeFor(plan, roll, school.subscriptionFee) };
      }),
    [schools, planById],
  );

  const totals = useMemo(() => {
    const billable = book.filter((row) => row.school.status === 'active');
    return {
      term: billable.reduce((sum, row) => sum + row.amount, 0),
      year: billable.reduce((sum, row) => sum + row.amount, 0) * 3,
      pupils: billable.reduce((sum, row) => sum + row.roll, 0),
      unpriced: book.filter((row) => row.basis === 'none').length,
    };
  }, [book]);

  /*
   * The plan the calculator is actually using.
   *
   * `calcPlan` starts empty, and a controlled `<select value="">` whose
   * options contain no empty value is in an inconsistent state: the browser
   * shows something, React believes something else, and the figure beside the
   * box can disagree with the name in it. Resolving to a real id here and
   * feeding that same id back to the `value` prop keeps the two the same.
   */
  const calcPlanId = calcPlan && planById.has(calcPlan) ? calcPlan : (plans[0]?.id ?? '');

  const calc = useMemo(() => {
    const roll = Math.max(0, Number(calcRoll) || 0);
    const plan = planById.get(calcPlanId);
    return { roll, plan, ...feeFor(plan, roll) };
  }, [calcRoll, calcPlanId, planById]);

  /* ---------------------------------------------------------- saving */

  const write = async (next: Pricing) => {
    setBusy(true);
    setError(null);
    try {
      await savePricing(next);
      reload();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the price list.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submitPlan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing || !data) return;
    const { plan, isNew } = editing;

    /*
     * THE ID IS DERIVED ONCE, WHEN THE PLAN IS CREATED, AND NEVER AGAIN.
     *
     * It was derived from the name on every save, and renaming "School" to
     * "Standard" therefore produced a *second* plan: the update matched
     * nothing, the fallback appended, and the list came back holding both —
     * with every school still pointing `tenant.planId` at an id whose card no
     * longer existed on the screen. A school silently losing its plan because
     * somebody edited a word is not a rename, it is data loss.
     *
     * So an edit keeps `plan.id` whatever the name says. The id is a key that
     * other documents reference; the name is a label.
     */
    const id = isNew
      ? plan.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)
      : plan.id;

    if (!plan.name.trim()) return setError('Give the plan a name.');
    if (!id) return setError('That name has no letters or numbers in it. Try another.');
    if (isNew && planById.has(id)) return setError('There is already a plan with that name.');

    const cleaned: Plan = {
      ...plan,
      id,
      name: plan.name.trim(),
      tagline: plan.tagline.trim(),
      features: plan.features.map((f) => f.trim()).filter(Boolean),
      /* An empty badge is no badge, not a pill with a space in it. */
      badge: plan.badge?.trim() || undefined,
      tier: planTier(plan),
    };
    const before = planById.get(id);
    const tierMoved = !isNew && before && planTier(before) !== cleaned.tier;

    /* Only one plan may be the highlighted one, so setting it clears the rest. */
    const others = data.pricing.plans
      .filter((p) => p.id !== id)
      .map((p) => (cleaned.popular ? { ...p, popular: false } : p));

    const next: Pricing = {
      ...data.pricing,
      plans: isNew ? [...others, cleaned] : [...others, cleaned].sort(byOriginalOrder(data.pricing.plans, id)),
    };

    if (await write(next)) {
      setEditing(null);
      /*
       * A plan moved to another tier moves its schools with it. Each school
       * keeps its own copy of the tier (see `plans.ts`), so each copy is
       * rewritten here. The owner has tens of schools, not thousands, and this
       * is a rare edit.
       */
      const onIt = tierMoved && user ? schools.filter((school) => school.planId === id) : [];
      if (onIt.length && user) {
        const failed = (
          await Promise.allSettled(onIt.map((school) => updateSchoolTenant(school.id, { planTier: cleaned.tier }, user)))
        ).filter((result) => result.status === 'rejected').length;
        if (failed) toast.error(t('Some schools were not moved'), `${failed} still show the old tier. Set their plan again below.`);
      }
      toast.success(
        t('Saved'),
        onIt.length
          ? `${onIt.length} school${onIt.length === 1 ? '' : 's'} moved to ${tierName(cleaned.tier ?? 'standard')} with it.`
          : 'The product page shows this straight away.',
      );
    }
  };

  const confirmRemove = async () => {
    if (!removing || !data) return;
    const inUse = schools.filter((s) => s.planId === removing.id);
    if (inUse.length) {
      toast.error(
        t('That plan is in use'),
        `${inUse.length} school${inUse.length === 1 ? '' : 's'} are on it. Move them first.`,
      );
      setRemoving(null);
      return;
    }
    const next = { ...data.pricing, plans: data.pricing.plans.filter((p) => p.id !== removing.id) };
    if (await write(next)) {
      setRemoving(null);
      toast.success(t('Removed'));
    }
  };

  const saveNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!data) return;
    const note = String(new FormData(event.currentTarget).get('note') ?? '').trim();
    if (await write({ ...data.pricing, note })) toast.success(t('Saved'));
  };

  /* GetSchool Custom: the card under the plans on the Pricing page. */
  const [customOn, setCustomOn] = useState<boolean | null>(null);
  const saveCustom = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!data) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? '').trim();
    const custom = {
      enabled: customOn ?? (data.pricing.custom ?? DEFAULT_CUSTOM).enabled,
      name: text('customName') || DEFAULT_CUSTOM.name,
      tagline: text('customTagline'),
      points: text('customPoints').split('\n').map((line) => line.trim()).filter(Boolean),
      priceLine: text('customPrice') || DEFAULT_CUSTOM.priceLine,
    };
    if (await write({ ...data.pricing, custom })) {
      setCustomOn(null);
      toast.success(t('Saved'));
    }
  };

  const assign = async (schoolId: string, planId: string) => {
    if (!user) return;
    try {
      const plan = planById.get(planId);
      await updateSchoolTenant(schoolId, { planId, planTier: plan ? planTier(plan) : 'starter' }, user);
      reload();
      toast.success(t('Plan set'));
    } catch (err) {
      toast.error(t('Could not set it'), err instanceof Error ? err.message : 'Please try again.');
    }
  };

  if (loading && !data) {
    return (
      <>
        <PageHeader title={t('Pricing')} />
        <Loading label={t('Reading the price list')} rows={3} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t('Pricing')}
        actions={
          <Button
            icon={<Plus size={16} />}
            onClick={() => { setEditing({ plan: { ...BLANK }, isNew: true }); setError(null); }}
          >
            {t('Add a plan')}
          </Button>
        }
      />

      {/* ------------------------------------------------------- the total */}
      <Card className="mb-5">
        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('This term')}<Hint label={t('About This term')}><>{t('From')} {totals.pupils.toLocaleString('en-NG')} pupils across the active schools.</></Hint></p>
            <p className="mt-1 text-[26px] font-bold leading-none text-primary">{naira(totals.term)}</p>
            
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('Three terms')}<Hint label={t('About Three terms')}><>{t('A full session at today’s rolls and today’s plans.')}</></Hint></p>
            <p className="mt-1 text-[26px] font-bold leading-none text-primary">{naira(totals.year)}</p>
            
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{t('Not priced')}<Hint label={t('About Not priced')}><>{totals.unpriced === 0
                ? 'Every school has a plan or an agreed figure.'
                : 'On no plan and with no agreed figure. They are counted as zero above.'}</></Hint></p>
            <p className="mt-1 text-[26px] font-bold leading-none text-primary">{totals.unpriced}</p>
            
          </div>
        </div>
      </Card>

      {/* -------------------------------------------------------- the list */}
      <h2 className="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
        {t('The plans')}
      </h2>
      <div className="mb-6 grid gap-3 md:grid-cols-3">
        {plans.map((plan) => (
          <Card
            key={plan.id}
            className={cn(
              'flex flex-col p-5',
              plan.popular && 'border-brand-700/40 dark:border-brand-500/35',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[16px] font-bold text-primary">{plan.name}</h3>
                  {plan.verified && (
                    <span className="rounded-full bg-[#1d9bf0]/15 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#1d9bf0]">
                      <BadgeCheck size={11} className="mr-0.5 inline" aria-hidden /> {t('Verified')}
                    </span>
                  )}
                  {plan.popular && (
                    <Badge tone="good">
                      <Star size={11} className="mr-0.5 inline" aria-hidden /> {t('Most chosen')}
                    </Badge>
                  )}
                </div>
                <p className="mt-1 text-[12.5px] leading-snug text-secondary">{plan.tagline}</p>
                <p className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-secondary">
                  <PlanBadge tier={planTier(plan)} size={15} />
                  {tierName(planTier(plan))} {t('tier')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRemoving(plan)}
                aria-label={`Remove ${plan.name}`}
                className="tap -mr-1 -mt-1 shrink-0 rounded-lg text-muted transition-colors hover:text-[#b3261e]"
              >
                <Trash2 size={15} aria-hidden />
              </button>
            </div>

            <p className="mt-4 text-[28px] font-bold leading-none text-primary">
              {naira(plan.perStudentPerTerm)}
            </p>
            <p className="text-[12.5px] text-muted">{t('per pupil, per term')}</p>
            <p className="mt-2 text-[12.5px] text-secondary">
              {t('Minimum')} {naira(plan.minimumPerTerm)} {t('a term ·')} {plan.aiCreditsPerTerm.toLocaleString('en-NG')} {t('AI credits')}
            </p>

            <ul className="mt-4 flex-1 space-y-1.5">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-2 text-[13px] leading-snug text-secondary">
                  <Check size={14} className="mt-0.5 shrink-0 text-brand-700 dark:text-brand-400" aria-hidden />
                  <span>{f}</span>
                </li>
              ))}
            </ul>

            <Button
              variant="outline"
              full
              className="mt-4"
              onClick={() => { setEditing({ plan: { ...plan }, isNew: false }); setError(null); }}
            >
              {t('Edit')}
            </Button>
          </Card>
        ))}
      </div>

      {/* ------------------------------------------------------- the tiers */}
      {data && <TierTable pricing={data.pricing} plans={plans} onSave={(access) => write({ ...data.pricing, access })} busy={busy} />}

      {/* -------------------------------------------------- the calculator */}
      <Card className="mb-6">
        <CardHeader
          icon={<Calculator size={17} />}
          title={t('What would a school pay?')}
          subtitle={t('The sum to do out loud on the phone.')}
        />
        <div className="grid gap-4 sm:grid-cols-[8rem_1fr_auto] sm:items-end">
          <Field label={t('Pupils')}>
            <Input
              value={calcRoll}
              onChange={(e) => setCalcRoll(e.target.value.replace(/[^0-9]/g, ''))}
              inputMode="numeric"
            />
          </Field>
          <Field label={t('Plan')}>
            <Select value={calcPlanId} onChange={(e) => setCalcPlan(e.target.value)}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          </Field>
          <div className="pb-1">
            <p className="text-[24px] font-bold leading-none text-primary">{naira(calc.amount)}</p>
            <p className="mt-1 text-[12.5px] text-secondary">
              a term
              {calc.basis === 'minimum'
                ? ` — the ${naira(calc.plan?.minimumPerTerm ?? 0)} floor, not ${naira((calc.plan?.perStudentPerTerm ?? 0) * calc.roll)}`
                : ''}
              . {naira(calc.amount * 3)} a session.
            </p>
          </div>
        </div>
      </Card>

      {/* -------------------------------------------------------- the book */}
      <h2 className="mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
        {t('What each school pays')}
      </h2>
      <Card className="mb-6 p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-hairline text-[11px] font-bold uppercase tracking-wide text-muted">
                <th className="px-4 py-3">{t('School')}</th>
                <th className="px-4 py-3">{t('Plan')}</th>
                <th className="px-4 py-3 text-right">{t('Pupils')}</th>
                <th className="px-4 py-3 text-right">{t('This term')}</th>
              </tr>
            </thead>
            <tbody>
              {book.map(({ school, roll, amount, basis }) => (
                <tr key={school.id} className="border-b border-hairline last:border-0">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-primary">{school.name}</p>
                    <p className="text-[11.5px] capitalize text-muted">{school.status}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Select
                      value={school.planId ?? ''}
                      onChange={(e) => void assign(school.id, e.target.value)}
                      className="min-w-[9rem]"
                    >
                      <option value="">{t('No plan')}</option>
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </Select>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-secondary">
                    {roll.toLocaleString('en-NG')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <p className="font-bold tabular-nums text-primary">{naira(amount)}</p>
                    {/*
                      Which of the three ways this figure was arrived at. Without
                      it a row reading ₦90,000 for 40 pupils looks like a bug
                      rather than the floor doing its job.
                    */}
                    <p className="text-[11px] text-muted">
                      {basis === 'negotiated'
                        ? 'agreed figure'
                        : basis === 'minimum'
                          ? 'plan minimum'
                          : basis === 'per-student'
                            ? 'per pupil'
                            : 'no plan set'}
                    </p>
                  </td>
                </tr>
              ))}
              {book.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-[13.5px] text-muted">
                    {t('No schools yet.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* --------------------------------------------------- GetSchool Custom */}
      <Card>
        <CardHeader
          title={t('GetSchool Custom')}
          subtitle={t('The wide card under the three plans: a system you build for one school. No per-pupil price; enquiries arrive in Enquiries marked Custom build.')}
        />
        {(() => {
          const custom = data?.pricing.custom ?? DEFAULT_CUSTOM;
          return (
            <form key={data?.pricing.updatedAt ?? 'custom'} onSubmit={saveCustom} className="space-y-4">
              <Switch
                checked={customOn ?? custom.enabled}
                onChange={setCustomOn}
                label={t('Show it on the Pricing page')}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('Name')}>
                  <Input name="customName" defaultValue={custom.name} maxLength={40} />
                </Field>
                <Field label={t('Price line')} hint={t('Shown where a price would be.')}>
                  <Input name="customPrice" defaultValue={custom.priceLine} maxLength={40} />
                </Field>
              </div>
              <Field label={t('One line under the name')}>
                <Input name="customTagline" defaultValue={custom.tagline} maxLength={160} />
              </Field>
              <Field label={t('Points, one per line')} hint={t('Four reads best.')}>
                <Textarea name="customPoints" defaultValue={custom.points.join('\n')} rows={4} />
              </Field>
              <Button type="submit" variant="outline" loading={busy} icon={<Save size={16} />}>
                {t('Save')}
              </Button>
            </form>
          );
        })()}
      </Card>

      {/* --------------------------------------------------------- the note */}
      <Card>
        <CardHeader
          title={t('The small print')}
          subtitle={t('Printed under the price list on the product page.')}
        />
        <form onSubmit={saveNote} className="space-y-3">
          <Textarea name="note" defaultValue={data?.pricing.note ?? ''} rows={3} maxLength={600} />
          <Button type="submit" variant="outline" loading={busy} icon={<Save size={16} />}>
            {t('Save')}
          </Button>
        </form>
      </Card>

      {/* --------------------------------------------------------- the form */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.isNew ? 'A new plan' : (editing?.plan.name ?? '')}
        description={t('Per pupil, per term, in naira. Shown on the product page exactly as typed.')}
      >
        {editing && (
          <form onSubmit={submitPlan} className="space-y-4">
            <Field label={t('Name')} required>
              <Input
                value={editing.plan.name}
                onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, name: e.target.value } })}
                required
                maxLength={24}
                placeholder={t('School')}
                autoFocus
              />
            </Field>
            <Field label={t('One line under the name')}>
              <Input
                value={editing.plan.tagline}
                onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, tagline: e.target.value } })}
                maxLength={90}
                placeholder={t('The whole thing, for a school running full terms.')}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t('₦ per pupil / term')} required>
                <Input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={editing.plan.perStudentPerTerm}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      plan: { ...editing.plan, perStudentPerTerm: Number(e.target.value) || 0 },
                    })
                  }
                  required
                />
              </Field>
              <Field label={t('₦ minimum / term')} hint={t('What a very small school pays.')}>
                <Input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={editing.plan.minimumPerTerm}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      plan: { ...editing.plan, minimumPerTerm: Number(e.target.value) || 0 },
                    })
                  }
                />
              </Field>
              <Field label={t('GetSchool AI credits / term')}>
                <Input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={editing.plan.aiCreditsPerTerm}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      plan: { ...editing.plan, aiCreditsPerTerm: Number(e.target.value) || 0 },
                    })
                  }
                />
              </Field>
            </div>

            <Field
              label={t('Tier')}
              hint={t('What a school on this plan can open. The price is yours to change; the tier decides the features.')}
            >
              <Select
                aria-label={t('Tier')}
                value={planTier(editing.plan)}
                onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, tier: e.target.value as Tier } })}
              >
                {TIERS.map((tier) => (
                  <option key={tier.id} value={tier.id}>
                    {tier.name}: {tier.blurb}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label={t('What is included')} hint={t('One line each. Blank lines are dropped.')}>
              <Textarea
                rows={5}
                value={editing.plan.features.join('\n')}
                onChange={(e) =>
                  setEditing({ ...editing, plan: { ...editing.plan, features: e.target.value.split('\n') } })
                }
                placeholder={t('Marks and report cards\nAttendance and the daily register')}
              />
            </Field>

            <Field
              label={t('Badge')}
              hint={t('A couple of words on a pill above the name — Most popular, Best offer. Leave empty for none.')}
            >
              <Input
                value={editing.plan.badge ?? ''}
                maxLength={22}
                onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, badge: e.target.value } })}
                placeholder={t('Most popular')}
              />
            </Field>

            <label className="flex items-center gap-2.5 text-[13.5px] text-secondary">
              <input
                type="checkbox"
                checked={Boolean(editing.plan.popular)}
                onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, popular: e.target.checked } })}
                className="size-4 accent-[var(--brand-700)]"
              />
              {t('Highlight this one on the product page')}
            </label>

            {/*
              Worth keeping rare. A tick on every plan is a tick that means
              nothing — it is the top tier's mark, and the moment it is on two
              of three it stops being read as one.
            */}
            <label className="flex items-center gap-2.5 text-[13.5px] text-secondary">
              <input
                type="checkbox"
                checked={Boolean(editing.plan.verified)}
                onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, verified: e.target.checked } })}
                className="size-4 accent-[var(--brand-700)]"
              />
              {t('Blue verified tick beside the name')}
            </label>

            {error && <Alert tone="critical" title={t('Not saved')}>{error}</Alert>}

            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="submit" loading={busy} icon={<Save size={16} />}>
                {editing.isNew ? 'Add it' : 'Save'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                {t('Cancel')}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title={`Remove the ${removing?.name} plan?`}
      >
        <HintFooter>
          {t('It comes off the product page. Schools already on it keep whatever figure was agreed with them; only the published rate goes.')}
        </HintFooter>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="danger" onClick={() => void confirmRemove()} loading={busy}>
            {t('Remove it')}
          </Button>
          <Button variant="ghost" onClick={() => setRemoving(null)}>
            {t('Keep it')}
          </Button>
        </div>
      </Modal>
    </>
  );
}

/* ================================================================ the tiers */

/**
 * Which tier each part of the product starts in.
 *
 * A row per capability, a column per tier. Pressing a cell says "from this
 * tier up", which is the only shape a tier ladder can have: something in
 * Standard is always in Premium too, so there is no way to draw a table that
 * contradicts itself.
 */
function TierTable({
  pricing,
  plans,
  onSave,
  busy,
}: {
  pricing: Pricing;
  plans: Plan[];
  onSave: (access: Access) => Promise<boolean>;
  busy: boolean;
}) {
  const t = useT();
  const toast = useToast();
  const saved = useMemo(() => resolveAccess(pricing.access), [pricing.access]);
  const [draft, setDraft] = useState<Access | null>(null);
  const access = draft ?? saved;
  const dirty = Boolean(draft) && CAPABILITIES.some((cap) => draft?.[cap.key] !== saved[cap.key]);

  const save = async () => {
    if (await onSave(access)) {
      setDraft(null);
      toast.success(t('Tiers saved'), t('The Premium badges on the website follow straight away.'));
    }
  };

  return (
    <Card className="mb-6">
      <CardHeader
        icon={<Crown size={17} />}
        title={t('What each tier opens')}
        subtitle={t('Press a cell to say which tier a feature starts in. Every tier above it gets it too.')}
      />

      <div className="-mx-4 overflow-x-auto sm:mx-0">
        <table className="w-full min-w-[30rem] text-left text-[13px]">
          <thead>
            <tr className="border-b border-hairline">
              <th className="px-4 pb-3 text-[11px] font-bold uppercase tracking-wide text-muted sm:pl-0">{t('Feature')}</th>
              {TIERS.map((tier) => {
                const on = plans.filter((plan) => planTier(plan) === tier.id);
                return (
                  <th key={tier.id} className="w-[22%] px-2 pb-3 text-center align-bottom">
                    <span className="flex flex-col items-center gap-1">
                      <PlanBadge tier={tier.id} size={18} />
                      <span
                        className={cn(
                          'text-[12.5px] font-bold',
                          tier.id === 'premium' ? 'text-gold-700 dark:text-gold-300' : 'text-primary',
                        )}
                      >
                        {tier.name}
                      </span>
                      <span className="text-[11px] font-medium leading-tight text-muted">
                        {on.length ? on.map((plan) => plan.name).join(', ') : 'No plan yet'}
                      </span>
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {CAPABILITIES.map((cap) => (
              <tr key={cap.key} className="border-b border-hairline last:border-0">
                <td className="px-4 py-2.5 sm:pl-0">
                  <p className="font-semibold text-primary">{cap.name}</p>
                  <p className="text-[11.5px] leading-snug text-muted">{cap.detail}</p>
                </td>
                {TIERS.map((tier) => {
                  const included = tierReaches(tier.id, access[cap.key]);
                  const starts = access[cap.key] === tier.id;
                  if (cap.fixed) {
                    return (
                      <td key={tier.id} className="px-2 py-2.5 text-center">
                        <span
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted"
                          title={t('Always included')}
                        >
                          {tier.id === 'starter' ? <Lock size={14} aria-label={t('Always included')} /> : <Check size={15} aria-hidden />}
                        </span>
                      </td>
                    );
                  }
                  return (
                    <td key={tier.id} className="px-2 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => setDraft({ ...access, [cap.key]: tier.id })}
                        aria-pressed={starts}
                        aria-label={`${cap.name}: from ${tier.name}`}
                        className={cn(
                          'inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors',
                          included
                            ? tier.id === 'premium' && starts
                              ? 'bg-gold-400/20 text-gold-700 ring-1 ring-inset ring-gold-500/50 dark:text-gold-300'
                              : starts
                                ? 'bg-brand-600/12 text-brand-700 ring-1 ring-inset ring-brand-600/40 dark:text-brand-400'
                                : 'text-secondary'
                            : 'text-transparent ring-1 ring-inset ring-[var(--border-hairline)] hover:text-muted',
                        )}
                      >
                        <Check size={15} strokeWidth={starts ? 3 : 2} aria-hidden />
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <HintFooter label={t('Is anything locked yet?')}>
        {t('Not yet. Today this decides which features wear the gold Premium badge on the website, and each school\'s seal follows its plan\'s tier. When locking is switched on, a school will open only what its tier reaches, from this same table.')}
      </HintFooter>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button icon={<Save size={16} />} onClick={() => void save()} loading={busy} disabled={!dirty}>
          {t('Save the tiers')}
        </Button>
        {dirty && (
          <Button variant="ghost" onClick={() => setDraft(null)} disabled={busy}>
            {t('Undo')}
          </Button>
        )}
      </div>
    </Card>
  );
}
