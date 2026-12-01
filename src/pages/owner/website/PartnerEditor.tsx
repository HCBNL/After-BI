/**
 * Owner → Website: everything on the Partners page.
 *
 * The Partners page card for `OwnerWebsite`. Both edit the same draft of `site/home` the
 * rest of that screen edits, so one "Save the website" saves all of it.
 */

import { useT } from '@/lib/i18n';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button, Card, Field, Input, Textarea, HintFooter } from '@/components/ui';
import { cn } from '@/lib/cn';
import type { SiteHome } from '@/lib/site';
import {
  DEFAULT_PACKAGES,
  PARTNER_DEFAULTS,
  type PartnerPackage,
  type PartnerSettings,
  type PartnerTestimony,
  type TeacherComment,
} from '@/lib/partners';

type Set = (patch: Partial<SiteHome>) => void;

/* -------------------------------------------------------- the programme */

export function PartnerCard({ media, set }: { media: SiteHome; set: Set }) {
  const t = useT();
  const partners: PartnerSettings = media.partners ?? {};
  const update = (patch: Partial<PartnerSettings>) => set({ partners: { ...partners, ...patch } });
  const packages = partners.packages ?? DEFAULT_PACKAGES;
  const testimonies = partners.testimonies ?? [];
  const comments = partners.comments ?? [];

  const setPackage = (index: number, patch: Partial<PartnerPackage>) =>
    update({ packages: packages.map((p, i) => (i === index ? { ...p, ...patch } : p)) });
  const movePackage = (index: number, by: -1 | 1) => {
    const next = [...packages];
    const target = index + by;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    update({ packages: next });
  };

  const number = (key: 'reward' | 'minPupils' | 'payDays') => ({
    type: 'number' as const,
    min: 0,
    inputMode: 'numeric' as const,
    value: partners[key] ?? PARTNER_DEFAULTS[key],
    onChange: (event: { target: { value: string } }) => update({ [key]: Number(event.target.value) || 0 }),
  });

  return (
    <Card>
      <h2 className="text-[16px] font-bold text-primary">{t('Partner Programme page')}</h2>
      <HintFooter label={t('What is this?')}>
        {t('Everything on getschool.app/partners. The numbers start from the partner proposal’s defaults. Testimonies and teachers’ comments start empty: add real people’s words only, with their permission. A section with nothing in it is not shown.')}
      </HintFooter>

      {/* The numbers */}
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <Field label={t('Reward, up to (% of what the school pays)')}>
          <Input {...number('reward')} />
        </Field>
        <Field label={t('Minimum pupils to qualify')}>
          <Input {...number('minPupils')} />
        </Field>
        <Field label={t('Paid within (working days)')}>
          <Input {...number('payDays')} />
        </Field>
      </div>

      {/* Packages */}
      <h3 className="mt-8 text-[14px] font-bold text-primary">{t('The four ways in')}</h3>
      <p className="mt-1 text-[13px] text-muted">
        {t('Shown as cards beside the artwork. Up to four. The reward is the same for all of them and is set above.')}
      </p>
      <div className="mt-4 space-y-4">
        {packages.map((pack, index) => (
          <div key={pack.id || index} className="rounded-2xl border border-hairline surface-sunken p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12px] font-bold uppercase tracking-[0.09em] text-muted">{t('Way in')} {index + 1}</p>
              <div className="flex items-center gap-1">
                <IconButton label={t('Move up')} onClick={() => movePackage(index, -1)} disabled={index === 0}>
                  <ArrowUp size={15} />
                </IconButton>
                <IconButton label={t('Move down')} onClick={() => movePackage(index, 1)} disabled={index === packages.length - 1}>
                  <ArrowDown size={15} />
                </IconButton>
                <IconButton
                  label={t('Remove')}
                  danger
                  onClick={() => update({ packages: packages.filter((_, i) => i !== index) })}
                >
                  <Trash2 size={15} />
                </IconButton>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('Name')}>
                <Input value={pack.name} onChange={(e) => setPackage(index, { name: e.target.value })} maxLength={28} />
              </Field>
              <Field label={t('Who it is for (one short line)')}>
                <Input value={pack.audience} onChange={(e) => setPackage(index, { audience: e.target.value })} maxLength={60} />
              </Field>
            </div>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {packages.length < 4 && (
          <Button
            variant="outline"
            icon={<Plus size={16} />}
            onClick={() =>
              update({
                packages: [
                  ...packages,
                  { id: `p-${Date.now().toString(36)}`, name: '', audience: '', blurb: '', perks: ['Up to {reward} of what each school pays'] },
                ],
              })
            }
          >
            {t('Add a way in')}
          </Button>
          )}
          {partners.packages && (
            /* Written out in full rather than removed: a merge write cannot
               delete a key by leaving it out, and Firestore refuses undefined. */
            <Button variant="ghost" onClick={() => update({ packages: DEFAULT_PACKAGES.map((p) => ({ ...p })) })}>
              {t('Restore the starting four')}
            </Button>
          )}
        </div>
      </div>

      {/* Testimonies */}
      <h3 className="mt-8 text-[14px] font-bold text-primary">{t('Partner testimonies')}</h3>
      <p className="mt-1 text-[13px] text-muted">{t('The first one is shown large, with its photo.')}</p>
      <PeopleList<PartnerTestimony>
        items={testimonies}
        onChange={(next) => update({ testimonies: next })}
        blank={{ quote: '', name: '', role: '' }}
        rolePlaceholder="Education consultant, Enugu"
        addLabel="Add a testimony"
      />

      {/* Teachers' comments */}
      <h3 className="mt-8 text-[14px] font-bold text-primary">{t('Teachers’ comments')}</h3>
      <p className="mt-1 text-[13px] text-muted">{t('These drift slowly from left to right across the page. Short ones read best.')}</p>
      <PeopleList<TeacherComment>
        items={comments}
        onChange={(next) => update({ comments: next })}
        blank={{ quote: '', name: '', role: '' }}
        rolePlaceholder="Class teacher, Primary 4 · Lagos"
        addLabel="Add a comment"
      />
    </Card>
  );
}

function PeopleList<T extends { quote: string; name: string; role: string; photo?: string }>({
  items,
  onChange,
  blank,
  rolePlaceholder,
  addLabel,
}: {
  items: T[];
  onChange: (next: T[]) => void;
  blank: T;
  rolePlaceholder: string;
  addLabel: string;
}) {
  const t = useT();
  const setItem = (index: number, patch: Partial<T>) => onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  return (
    <div className="mt-4 space-y-4">
      {items.map((item, index) => (
        <div key={index} className="rounded-2xl border border-hairline surface-sunken p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('What they said')} className="sm:col-span-2">
              <Textarea rows={2} value={item.quote} onChange={(e) => setItem(index, { quote: e.target.value } as Partial<T>)} maxLength={400} />
            </Field>
            <Field label={t('Name')}>
              <Input value={item.name} onChange={(e) => setItem(index, { name: e.target.value } as Partial<T>)} maxLength={60} />
            </Field>
            <Field label={t('Role and place')}>
              <Input
                value={item.role}
                placeholder={rolePlaceholder}
                onChange={(e) => setItem(index, { role: e.target.value } as Partial<T>)}
                maxLength={80}
              />
            </Field>
            <button
              type="button"
              onClick={() => onChange(items.filter((_, i) => i !== index))}
              className="inline-flex items-center gap-1.5 justify-self-start text-[12.5px] font-semibold text-status-critical hover:underline"
            >
              <Trash2 size={14} aria-hidden />
              {t('Remove')}
            </button>
          </div>
        </div>
      ))}
      <Button variant="outline" icon={<Plus size={16} />} onClick={() => onChange([...items, { ...blank }])}>
        {addLabel}
      </Button>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  danger,
  active,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--surface-card)] disabled:opacity-30',
        danger ? 'text-status-critical' : active ? 'text-gold-500' : 'text-secondary',
      )}
    >
      {children}
    </button>
  );
}
