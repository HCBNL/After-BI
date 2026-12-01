/**
 * CRM building blocks shared by the field staff screen and the owner's.
 * See `src/lib/crm.ts` for the data and why it stands apart from the rest.
 */

import { useLang, useT } from '@/lib/i18n';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { CalendarClock, ChevronRight, Pencil, Plus, Search, Wallet } from 'lucide-react';
import { Alert, Badge, Button, Field, Input, Modal, Select, Textarea, useToast } from '@/components/ui';
import { cn } from '@/lib/cn';
import { todayISO } from '@/lib/format';
import { COUNTRIES, DEFAULT_PLACE_COUNTRY, divisionsOf } from '@/lib/places';
import {
  CATEGORIES,
  INTEREST,
  KINDS,
  LIMITS,
  STAGES,
  createProspect,
  interestLabel,
  kindLabel,
  prettyDay,
  stageLabel,
  type Interest,
  type Me,
  type Prospect,
  type ProspectInput,
  type Stage,
  type Visit,
  type VisitInput,
  EXPENSE_HINT,
} from '@/lib/crm';

/* ------------------------------------------------------------------ badges */

const STAGE_TONE: Record<Stage, 'neutral' | 'info' | 'brand' | 'gold' | 'warning' | 'good' | 'critical'> = {
  new: 'neutral',
  interested: 'info',
  demo: 'brand',
  proposal: 'gold',
  negotiating: 'warning',
  won: 'good',
  lost: 'critical',
};

export function StageBadge({ stage }: { stage: Stage }) {
  return <Badge tone={STAGE_TONE[stage] ?? 'neutral'}>{stageLabel(stage)}</Badge>;
}

const HEAT: Record<Interest, string> = {
  hot: 'bg-[#d03b3b]',
  warm: 'bg-[#fab219]',
  cold: 'bg-[#2a78d6]',
};

export function InterestDot({ interest, withLabel }: { interest: Interest; withLabel?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-secondary" title={`${interestLabel(interest)} prospect`}>
      <span className={cn('h-2.5 w-2.5 rounded-full', HEAT[interest] ?? HEAT.warm)} aria-hidden />
      {withLabel ? interestLabel(interest) : <span className="sr-only">{interestLabel(interest)}</span>}
    </span>
  );
}

/** Overdue, today, or later — for a follow-up date. */
export function dueTone(nextDate: string): 'critical' | 'warning' | 'neutral' {
  const today = todayISO();
  if (nextDate < today) return 'critical';
  if (nextDate === today) return 'warning';
  return 'neutral';
}

export const isOpen = (p: Prospect) => p.stage !== 'won' && p.stage !== 'lost';

/* -------------------------------------------------------------- visit row */

export function VisitRow({
  v,
  showSchool,
  showAgent,
  onOpenSchool,
  onSetExpense,
}: {
  v: Visit;
  showSchool?: boolean;
  showAgent?: boolean;
  onOpenSchool?: () => void;
  /** Owner only: change what is paid for this trip (null puts the claim back). */
  onSetExpense?: (v: Visit, amount: number | null) => Promise<void>;
}) {
  const byOther = v.byUid !== v.agentUid;
  return (
    <li className="rounded-2xl border border-hairline surface-card p-4 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <div className="min-w-0">
          {showSchool ? (
            <button
              type="button"
              onClick={onOpenSchool}
              className="text-left text-[15px] font-bold text-primary underline-offset-2 hover:underline"
            >
              {v.prospectName}
            </button>
          ) : (
            <p className="text-[14px] font-bold text-primary">{prettyDay(v.date)}</p>
          )}
          <p className="mt-0.5 text-[12.5px] text-muted">
            {kindLabel(v.kind)}
            {showSchool && <> · {prettyDay(v.date)}</>}
            {(showAgent || byOther) && (
              <>
                {' · '}
                <span className="font-semibold text-secondary">{v.byName}</span>
                {byOther && ' (note)'}
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <InterestDot interest={v.interest} />
          <StageBadge stage={v.stage} />
        </div>
      </div>
      {v.feedback && <p className="mt-2.5 whitespace-pre-line text-[14px] leading-relaxed text-primary">{v.feedback}</p>}
      {(v.nextStep || v.nextDate) && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl surface-sunken px-3 py-2 text-[12.5px] text-secondary">
          <CalendarClock size={14} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            <span className="font-semibold">Next:</span> {v.nextStep || 'Follow up'}
            {v.nextDate && <> — {prettyDay(v.nextDate)}</>}
          </span>
        </p>
      )}
      <TripExpense v={v} onSet={onSetExpense} />
    </li>
  );
}

/** The trip's cost on a visit: what was claimed, and what the owner will pay. */
function TripExpense({ v, onSet }: { v: Visit; onSet?: (v: Visit, amount: number | null) => Promise<void> }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const claimed = v.expense ?? 0;
  const changed = v.approvedExpense !== undefined && v.approvedExpense !== claimed;
  if (!claimed && v.approvedExpense === undefined && !onSet) return null;

  const save = async (amount: number | null) => {
    if (!onSet) return;
    setBusy(true);
    try {
      await onSet(v, amount);
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-hairline px-3 py-2 text-[12.5px]">
      <Wallet size={14} className="shrink-0 text-muted" aria-hidden />
      <span className="text-secondary">{t('Trip')}</span>
      {editing ? (
        <form
          className="flex flex-1 flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save(value.trim() === '' ? null : Number(value.replace(/[^\d]/g, '')));
          }}
        >
          <Input
            autoFocus
            inputMode="numeric"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={String(claimed || EXPENSE_HINT)}
            className="!h-9 w-28"
            leading={<span className="text-[12px] font-bold">₦</span>}
            aria-label={t('Amount to pay')}
          />
          <Button type="submit" size="sm" loading={busy}>
            {t('Save')}
          </Button>
          {changed && (
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void save(null)}>
              {t('Use their claim')}
            </Button>
          )}
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(false)}>
            {t('Cancel')}
          </Button>
        </form>
      ) : (
        <>
          {changed ? (
            <>
              <span className="text-muted line-through">{nairaAmount(claimed)}</span>
              <span className="font-bold text-primary">{nairaAmount(v.approvedExpense ?? 0)}</span>
              <span className="rounded-full bg-[#2a78d6]/10 px-2 py-0.5 text-[11px] font-bold text-[#1c5cab] dark:text-[#7cb1f0]">{t('adjusted')}</span>
            </>
          ) : (
            <span className="font-bold text-primary">{claimed ? nairaAmount(claimed) : 'none claimed'}</span>
          )}
          {onSet && (
            <button
              type="button"
              onClick={() => {
                setValue(String(v.approvedExpense ?? claimed ?? ''));
                setEditing(true);
              }}
              className="ml-auto inline-flex items-center gap-1 font-bold text-brand-700 hover:underline dark:text-brand-300"
            >
              <Pencil size={12} aria-hidden /> {t('Change')}
            </button>
          )}
        </>
      )}
    </div>
  );
}

const nairaAmount = (n: number) => `₦${Math.round(n).toLocaleString('en-NG')}`;

/* ------------------------------------------------------------------ forms */

function Counter({ value, max }: { value: string; max: number }) {
  return (
    <p className={cn('mt-1 text-right text-[11px] tabular', value.length > max * 0.9 ? 'text-status-critical' : 'text-muted')}>
      {value.length}/{max}
    </p>
  );
}

const ROLES = ['Proprietor', 'Proprietress', 'Director', 'Principal', 'Head teacher', 'Administrator', 'Bursar', 'Teacher'];

export const EMPTY_SCHOOL: ProspectInput = { name: '', state: 'Lagos' };

/**
 * The division inside the chosen country — a State, a County, a Region.
 *
 * A select where the country's divisions are settled, a text box where they
 * are not. The label carries the country's own noun, because telling a
 * Kenyan user to pick a "State" is the kind of small wrongness that says the
 * product was not built for them. See `lib/places.ts`.
 */
function DivisionField({ value, onChange }: { value: ProspectInput; onChange: (next: ProspectInput) => void }) {
  const t = useT();
  /*
   * The noun comes from the catalogue, not the dictionary.
   *
   * "County" is not a word this app chose — it is what Kenya calls the thing,
   * and it belongs beside Kenya rather than in a translation file, for the
   * same reason a country's own name does. See `lib/places.ts`.
   */
  const { lang } = useLang();
  const code = value.countryCode ?? DEFAULT_PLACE_COUNTRY;
  const divisions = divisionsOf(code);
  const label = divisions ? (lang === 'fr' ? divisions.frenchNoun : divisions.noun) : t('State or region');

  if (!divisions) {
    return (
      <Field label={label} hint={t('We do not have a list for this country yet — type it as it is written officially.')}>
        <Input
          value={value.state ?? ''}
          onChange={(e) => onChange({ ...value, state: e.target.value })}
          maxLength={LIMITS.state}
        />
      </Field>
    );
  }

  return (
    <Field label={label} required>
      <Select value={value.state ?? ''} onChange={(e) => onChange({ ...value, state: e.target.value })} required>
        <option value="">{t('Choose…')}</option>
        {divisions.list.map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </Select>
    </Field>
  );
}

export function SchoolFields({ value, onChange }: { value: ProspectInput; onChange: (next: ProspectInput) => void }) {
  const t = useT();
  const set = (key: keyof ProspectInput) => (e: { target: { value: string } }) =>
    onChange({ ...value, [key]: key === 'pupils' ? (e.target.value ? Number(e.target.value) : undefined) : e.target.value });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t('School name')} required className="sm:col-span-2">
        <Input value={value.name} onChange={set('name')} maxLength={LIMITS.name} required autoFocus placeholder={t('Crestfort International School')} />
      </Field>
      {/*
        THE PLACE IS CHOSEN; THE ADDRESS IS TYPED.

        Country and division come from the catalogue in `lib/places.ts` —
        which is the whole point: six spellings of "Lagos" cannot be counted,
        filtered or put on a map, and nobody notices until somebody tries.
        What a list cannot hold is the street and the neighbourhood, so those
        stay free text under it.

        Changing the country clears the division rather than keeping it: a
        school in Kenya is not in Ogun, and silently carrying a stale value
        over is how a row ends up in two countries at once.
      */}
      <Field label={t('Country')} required>
        <Select
          value={value.countryCode ?? DEFAULT_PLACE_COUNTRY}
          onChange={(e) => onChange({ ...value, countryCode: e.target.value, state: '' })}
          required
        >
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <DivisionField value={value} onChange={onChange} />
      <Field label={t('Area or town')}>
        <Input value={value.area ?? ''} onChange={set('area')} maxLength={LIMITS.area} placeholder={t('Ikeja')} />
      </Field>
      <Field label={t('Street address')}>
        <Input value={value.address ?? ''} onChange={set('address')} maxLength={LIMITS.address} placeholder={t('Street and landmark')} />
      </Field>
      <Field label={t('School type')}>
        <Select value={value.category ?? ''} onChange={set('category')}>
          <option value="">Choose…</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('Pupils (roughly)')}>
        <Input type="number" inputMode="numeric" min={0} value={value.pupils ?? ''} onChange={set('pupils')} placeholder="250" />
      </Field>
      <Field label={t('Contact person')}>
        <Input value={value.contactName ?? ''} onChange={set('contactName')} maxLength={LIMITS.contactName} placeholder={t('Mrs Adebayo')} />
      </Field>
      <Field label={t('Their role')}>
        <Input value={value.contactRole ?? ''} onChange={set('contactRole')} maxLength={LIMITS.contactRole} list="crm-roles" placeholder={t('Proprietress')} />
        <datalist id="crm-roles">
          {ROLES.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
      </Field>
      <Field label={t('Contact phone')} className="sm:col-span-2">
        <Input type="tel" value={value.contactPhone ?? ''} onChange={set('contactPhone')} maxLength={LIMITS.contactPhone} placeholder="0803 000 0000" />
      </Field>
    </div>
  );
}

export function freshVisit(from?: Prospect): VisitInput {
  return {
    date: todayISO(),
    kind: 'visit',
    feedback: '',
    stage: from?.stage ?? 'new',
    interest: from?.interest ?? 'warm',
    nextStep: '',
    nextDate: '',
  };
}

export function VisitFields({ value, onChange, noteOnly }: { value: VisitInput; onChange: (next: VisitInput) => void; noteOnly?: boolean }) {
  const t = useT();
  const set = (key: keyof VisitInput) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t('Date')} required>
        <Input type="date" value={value.date} max={todayISO()} onChange={set('date')} required />
      </Field>
      <Field label={t('What was it')}>
        <Select value={value.kind} onChange={set('kind')}>
          {KINDS.filter((k) => !noteOnly || k.id === 'note' || k.id === 'call').map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('Feedback / comment')} required className="sm:col-span-2" hint={t('Who you met, what they said, what they need, any objection.')}>
        <Textarea
          value={value.feedback}
          onChange={set('feedback')}
          maxLength={LIMITS.feedback}
          rows={4}
          required
          placeholder={t('Met the proprietress. Liked the report cards; wants to see fees. Uses Excel today.')}
        />
        <Counter value={value.feedback} max={LIMITS.feedback} />
      </Field>
      <Field label={t('Stage')}>
        <Select value={value.stage} onChange={set('stage')}>
          {STAGES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('Prospect')} hint={t('Hot: likely to sign soon. Warm: interested, needs work. Cold: unlikely for now.')}>
        <div className="grid grid-cols-3 gap-1.5">
          {INTEREST.map((i) => (
            <button
              key={i.id}
              type="button"
              aria-pressed={value.interest === i.id}
              onClick={() => onChange({ ...value, interest: i.id })}
              className={cn(
                'flex h-11 items-center justify-center gap-1.5 rounded-xl border text-[13px] font-semibold transition-colors',
                value.interest === i.id
                  ? 'border-brand-500 bg-brand-50 text-brand-800 dark:bg-brand-900/40 dark:text-brand-200'
                  : 'border-hairline text-secondary hover:bg-[var(--surface-sunken)]',
              )}
            >
              <span className={cn('h-2.5 w-2.5 rounded-full', HEAT[i.id])} aria-hidden />
              {i.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t('Next step')}>
        <Input value={value.nextStep ?? ''} onChange={set('nextStep')} maxLength={LIMITS.nextStep} placeholder={t('Revisit with a demo')} />
      </Field>
      <Field label={t('Revisit / follow up on')}>
        <Input type="date" value={value.nextDate} min={todayISO()} onChange={set('nextDate')} />
      </Field>
      {!noteOnly && (
        <Field label={t('Trip expense (₦)')} hint={t('What this trip cost you — transport and the like. Usually ₦2,000 to ₦5,000. Leave empty if none.')}>
          <Input
            inputMode="numeric"
            value={value.expense ?? ''}
            onChange={(e) => {
              const digits = e.target.value.replace(/[^\d]/g, '');
              onChange({ ...value, expense: digits ? Number(digits) : undefined });
            }}
            placeholder={EXPENSE_HINT.toLocaleString('en-NG')}
            leading={<span className="text-[13px] font-bold">₦</span>}
          />
        </Field>
      )}
    </div>
  );
}

/* ---------------------------------------------- log a visit (from the top) */

/**
 * The one button field staff press after every visit: find the school if it
 * is already theirs, or add it, then say what happened.
 */
export function LogVisitDialog({
  open,
  onClose,
  me,
  prospects,
  onPickExisting,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  me: Me;
  /** Schools this person may add to (their own). */
  prospects: Prospect[];
  onPickExisting: (p: Prospect) => void;
  onSaved: (p: Prospect) => void;
}) {
  const t = useT();
  const toast = useToast();
  const [step, setStep] = useState<'find' | 'new'>('find');
  const [q, setQ] = useState('');
  const [school, setSchool] = useState<ProspectInput>(EMPTY_SCHOOL);
  const [visit, setVisit] = useState<VisitInput>(() => freshVisit());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setStep('find');
    setQ('');
    setSchool(EMPTY_SCHOOL);
    setVisit(freshVisit());
    setError('');
  }, [open]);

  const mine = useMemo(() => prospects.filter((p) => p.agentUid === me.uid), [prospects, me.uid]);
  const matches = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = term ? mine.filter((p) => p.nameLower.includes(term) || (p.area ?? '').toLowerCase().includes(term)) : mine;
    return list.slice(0, 8);
  }, [mine, q]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const clash = mine.find((p) => p.nameLower === school.name.trim().toLowerCase());
    if (clash) {
      setError(`${clash.name} is already in your schools. Open it from the list and add a visit there instead.`);
      return;
    }
    setBusy(true);
    try {
      const made = await createProspect(me, school, visit);
      toast.success(t('Visit saved'), `${made.name} is in your schools.`);
      onSaved(made);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      closeOnBackdrop={false}
      title={step === 'find' ? 'Log a visit' : 'New school'}
      description={step === 'find' ? 'Been here before? Pick the school. First time? Add it.' : 'The school, then what happened.'}
    >
      {step === 'find' ? (
        <div className="space-y-4">
          <Input
            autoFocus
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('Search your schools')}
            leading={<Search size={16} />}
            aria-label={t('Search your schools')}
          />
          {matches.length > 0 ? (
            <ul className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-hairline">
              {matches.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onPickExisting(p)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--surface-sunken)]"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-bold text-primary">{p.name}</span>
                      <span className="block truncate text-[12px] text-muted">
                        {[p.area, stageLabel(p.stage), `last ${prettyDay(p.lastVisitDate)}`].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            q.trim() && <p className="text-[13px] text-muted">{t('None of your schools match “')}{q.trim()}”.</p>
          )}
          <Button
            full
            variant="outline"
            icon={<Plus size={16} />}
            onClick={() => {
              setSchool({ ...EMPTY_SCHOOL, name: q.trim() });
              setStep('new');
            }}
          >
            {q.trim() ? `Add “${q.trim()}” as a new school` : 'Add a new school'}
          </Button>
        </div>
      ) : (
        <form onSubmit={(e) => void save(e)} className="space-y-6">
          <section>
            <p className="mb-3 text-[12px] font-bold uppercase tracking-[0.08em] text-muted">{t('The school')}</p>
            <SchoolFields value={school} onChange={setSchool} />
          </section>
          <section className="border-t border-hairline pt-5">
            <p className="mb-3 text-[12px] font-bold uppercase tracking-[0.08em] text-muted">{t('This visit')}</p>
            <VisitFields value={visit} onChange={setVisit} />
          </section>
          {error && <Alert tone="critical">{error}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep('find')}>
              {t('Back')}
            </Button>
            <Button type="submit" loading={busy}>
              {t('Save visit')}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------ one school */

export function InfoLine({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-[13.5px] text-secondary">
      <span className="mt-0.5 shrink-0 text-muted">{icon}</span>
      <span className="min-w-0">{children}</span>
    </p>
  );
}

