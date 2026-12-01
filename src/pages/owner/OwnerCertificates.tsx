/**
 * `/portal/owner/certificates` — the certificate studio.
 *
 * Pick a pattern (Undergraduate, Masters or Certification), type who it is
 * for, and export it as a PDF or PNG. The institution's name, place, crest,
 * signatures and signatories are saved once and open Locked, like every other
 * sensitive owner screen; unlock to change them, and they lock again on save.
 *
 * The drawing is `src/lib/certificate.ts`. Nothing here is uploaded anywhere:
 * the crest and signatures are scaled down and kept in the saved profile.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Download, FileDown, ImagePlus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card, Field, Input, Select, Textarea, useToast } from '@/components/ui';
import { LockButton, useEditLock } from '@/components/lock/EditLock';
import { Loading } from '@/components/brand/Loader';
import { useAsync } from '@/hooks/useAsync';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import {
  composeBody,
  drawCertificate,
  EMPTY_PROFILE,
  exportPdf,
  exportPng,
  getCertProfile,
  H,
  loadImage,
  PATTERNS,
  saveCertProfile,
  shrinkPicture,
  W,
  type CertDetails,
  type CertImages,
  type CertKind,
  type CertProfile,
  type CertStyle,
  type Signatory,
} from '@/lib/certificate';

const KINDS: CertKind[] = ['undergraduate', 'masters', 'certification'];

const BORDERS: { name: string; line: string; ink: string; wm: string }[] = [
  { name: 'Maroon', line: '#8a1f3a', ink: '#1c1b22', wm: '#7a5c2e' },
  { name: 'Navy', line: '#1f2f5c', ink: '#141a2e', wm: '#8a6a2a' },
  { name: 'Green', line: '#1d5e4a', ink: '#1b1d1f', wm: '#6b7f5e' },
  { name: 'Charcoal', line: '#2c2c2e', ink: '#161618', wm: '#6e6e73' },
  { name: 'Gold', line: '#9a6b12', ink: '#231c0f', wm: '#9a7a3a' },
];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function detailsFor(kind: CertKind, date: string): CertDetails {
  const p = PATTERNS[kind];
  return { kind, ...p.sample, date, bodyOverride: '' };
}

export default function OwnerCertificates() {
  const t = useT();
  const { data, loading, error, reload } = useAsync(getCertProfile, [], { handleError: true });
  if (loading && !data) return <Loading />;
  return (
    <>
      <PageHeader title={t('Certificates')} description={t('Design a degree or certificate, then export it as a PDF or a picture.')} />
      {error && !data && (
        <Card className="mb-5 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-body text-secondary">{t('The saved institution details did not load, so the defaults are shown.')}</p>
          <Button variant="outline" size="sm" onClick={() => void reload()}>
            <RefreshCw size={15} aria-hidden /> {t('Try again')}
          </Button>
        </Card>
      )}
      <Studio key={data ? 'saved' : 'default'} initial={data ?? EMPTY_PROFILE} />
    </>
  );
}

function Studio({ initial }: { initial: CertProfile }) {
  const t = useT();
  const toast = useToast();
  const { locked, lock, toggle } = useEditLock(true);
  const [profile, setProfile] = useState<CertProfile>(initial);
  const [saving, setSaving] = useState(false);
  const [details, setDetails] = useState<CertDetails>(() => detailsFor('undergraduate', today()));
  const [style, setStyle] = useState<CertStyle>(PATTERNS.undergraduate.style);
  const [images, setImages] = useState<CertImages>({ logo: null, left: null, right: null });
  const [drawing, setDrawing] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ticket = useRef(0);

  const pattern = PATTERNS[details.kind];

  /* Pictures become images once, whenever they change. */
  useEffect(() => {
    let live = true;
    void Promise.all([loadImage(profile.logo), loadImage(profile.left.image), loadImage(profile.right.image)]).then(([logo, left, right]) => {
      if (live) setImages({ logo, left, right });
    });
    return () => {
      live = false;
    };
  }, [profile.logo, profile.left.image, profile.right.image]);

  /* Redraw a moment after the last change. */
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const mine = ++ticket.current;
    setDrawing(true);
    const timer = window.setTimeout(() => {
      void drawCertificate(el, style, details, profile, images, () => mine !== ticket.current).finally(() => {
        if (mine === ticket.current) setDrawing(false);
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [style, details, profile, images]);

  const set = <K extends keyof CertDetails>(key: K, value: CertDetails[K]) => setDetails((d) => ({ ...d, [key]: value }));
  const setSide = (side: 'left' | 'right', patch: Partial<Signatory>) => setProfile((p) => ({ ...p, [side]: { ...p[side], ...patch } }));

  const choosePattern = (kind: CertKind) => {
    setDetails((d) => ({ ...detailsFor(kind, d.date), recipient: d.recipient || PATTERNS[kind].sample.recipient }));
    setStyle(PATTERNS[kind].style);
  };

  const [year, month, day] = details.date.split('-');
  const setDate = (y: string, m: string, d: string) => {
    const last = new Date(Number(y), Number(m), 0).getDate();
    set('date', `${y}-${m}-${String(Math.min(Number(d), last)).padStart(2, '0')}`);
  };
  const years = useMemo(() => {
    const now = new Date().getFullYear();
    return Array.from({ length: 12 }, (_, i) => String(now + 1 - i));
  }, []);

  const fileName = `${(details.recipient || 'certificate').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase()}-${details.kind}`;

  const onSave = async () => {
    setSaving(true);
    try {
      await saveCertProfile(profile);
      toast.success(t('Saved'));
      lock();
    } catch {
      toast.error(t('That did not save. Check the connection and try again.'));
    } finally {
      setSaving(false);
    }
  };

  const pick = async (file: File | undefined, apply: (url: string) => void, max: number) => {
    if (!file) return;
    try {
      apply(await shrinkPicture(file, max));
    } catch {
      toast.error(t('That file is not a picture.'));
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start">
      <div className="flex min-w-0 flex-col gap-5">
        {/* ---------------------------------------------- this certificate */}
        <Card className="p-5 sm:p-6">
          <h2 className="text-title font-bold text-primary">{t('This certificate')}</h2>
          <div className="mt-4 grid gap-4">
            <Field label={t('Pattern')}>
              <Select value={details.kind} onChange={(e) => choosePattern(e.target.value as CertKind)}>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(PATTERNS[k].label)}
                  </option>
                ))}
              </Select>
            </Field>
            {pattern.titles.length > 0 && (
            <Field label={t('Title')}>
                <Select value={details.title} onChange={(e) => set('title', e.target.value)}>
                  {pattern.titles.map((title) => (
                    <option key={title} value={title}>
                      {title}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label={t('Awarded to')}>
              <Input value={details.recipient} onChange={(e) => set('recipient', e.target.value)} placeholder={t('Surname, First names')} />
            </Field>
            {pattern.degrees.length > 0 && (
              <Field label={t('Degree')}>
                <Select value={details.degree} onChange={(e) => set('degree', e.target.value)}>
                  {pattern.degrees.map((degree) => (
                    <option key={degree} value={degree}>
                      {degree}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label={details.kind === 'certification' ? t('Course or programme') : t('Course of study')}>
              <Input value={details.course} onChange={(e) => set('course', e.target.value)} />
            </Field>
            <Field label={t(pattern.standingLabel)}>
              <Select value={details.standing} onChange={(e) => set('standing', e.target.value)}>
                {pattern.standings.map((standing) => (
                  <option key={standing} value={standing}>
                    {standing}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('Date awarded')}>
              <div className="grid grid-cols-[0.8fr_1.4fr_1fr] gap-2">
                <Select value={day} onChange={(e) => setDate(year, month, e.target.value)} aria-label={t('Day')}>
                  {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map((d) => (
                    <option key={d} value={d}>
                      {Number(d)}
                    </option>
                  ))}
                </Select>
                <Select value={month} onChange={(e) => setDate(year, e.target.value, day)} aria-label={t('Month')}>
                  {MONTHS.map((m, i) => (
                    <option key={m} value={String(i + 1).padStart(2, '0')}>
                      {t(m)}
                    </option>
                  ))}
                </Select>
                <Select value={year} onChange={(e) => setDate(e.target.value, month, day)} aria-label={t('Year')}>
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </Select>
              </div>
            </Field>
            <Field label={t('Wording')} hint={t('The paragraph under the name. The degree, course, class and date are filled in below it on their own lines.')}>
              <Textarea
                rows={6}
                value={details.bodyOverride || composeBody(details)}
                onChange={(e) => set('bodyOverride', e.target.value)}
              />
              {details.bodyOverride && (
                <button type="button" onClick={() => set('bodyOverride', '')} className="mt-2 text-caption font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  {t('Use the standard wording')}
                </button>
              )}
            </Field>
          </div>
        </Card>

        {/* -------------------------------------------------------- the look */}
        <Card className="p-5 sm:p-6">
          <h2 className="text-title font-bold text-primary">{t('Border and colour')}</h2>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {BORDERS.map((b) => {
              const on = style.line === b.line;
              return (
                <button
                  key={b.name}
                  type="button"
                  onClick={() => setStyle((s) => ({ ...s, line: b.line, ink: b.ink, wmColour: b.wm }))}
                  aria-pressed={on}
                  title={t(b.name)}
                  className={cn('flex items-center gap-2 rounded-full border px-3 py-1.5 text-caption font-semibold transition-colors', on ? 'border-[var(--text-primary)] text-primary' : 'border-hairline text-secondary hover:text-primary')}
                >
                  <span className="h-4 w-4 rounded-full" style={{ background: b.line }} aria-hidden />
                  {t(b.name)}
                </button>
              );
            })}
          </div>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => setStyle((s) => ({ ...s, seed: 1 + Math.floor(Math.random() * 98) }))}>
            <RefreshCw size={14} aria-hidden /> {t('New border pattern')}
          </Button>
        </Card>

        {/* ------------------------------------ institution and signatories */}
        <Card className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-title font-bold text-primary">{t('Institution and signatures')}</h2>
            <LockButton locked={locked} onToggle={toggle} />
          </div>
          <fieldset disabled={locked} className={cn('m-0 mt-4 grid min-w-0 gap-4 border-0 p-0', locked && 'ab-locked')}>
            <Field label={t('Name of the institution')}>
              <Input value={profile.institution} onChange={(e) => setProfile((p) => ({ ...p, institution: e.target.value }))} />
            </Field>
            <Field label={t('Where it is given')} hint={t('Printed as "Given at …".')}>
              <Input value={profile.place} onChange={(e) => setProfile((p) => ({ ...p, place: e.target.value }))} />
            </Field>
            <PictureRow
              label={t('Crest or logo')}
              value={profile.logo}
              onPick={(file) => void pick(file, (url) => setProfile((p) => ({ ...p, logo: url })), 520)}
              onClear={() => setProfile((p) => ({ ...p, logo: '' }))}
            />
            {(['left', 'right'] as const).map((side) => (
              <div key={side} className="rounded-2xl border border-hairline p-4">
                <p className="text-label font-bold text-primary">{side === 'left' ? t('Left signature') : t('Right signature')}</p>
                <div className="mt-3 grid gap-3">
                  <Field label={t('Name of signatory')} hint={t('Optional. Left empty, only the role is printed.')}>
                    <Input value={profile[side].name} onChange={(e) => setSide(side, { name: e.target.value })} placeholder={t('e.g. Prof. A. Bello')} />
                  </Field>
                  <Field label={t('Role')}>
                    <Input value={profile[side].role} onChange={(e) => setSide(side, { role: e.target.value })} placeholder={pattern.defaultRoles[side === 'left' ? 0 : 1]} />
                  </Field>
                  <PictureRow
                    label={t('Signature')}
                    hint={t('A picture of the signature, ideally on a clear or white background.')}
                    value={profile[side].image}
                    wide
                    onPick={(file) => void pick(file, (url) => setSide(side, { image: url }), 600)}
                    onClear={() => setSide(side, { image: '' })}
                  />
                </div>
              </div>
            ))}
            <Button onClick={() => void onSave()} disabled={saving}>
              <Save size={16} aria-hidden /> {saving ? t('Saving…') : t('Save')}
            </Button>
          </fieldset>
        </Card>
      </div>

      {/* ------------------------------------------------------- the preview */}
      <div className="min-w-0 lg:sticky lg:top-6">
        <div className="relative overflow-hidden rounded-[22px] bg-[var(--surface-sunken)] p-3 ring-1 ring-inset ring-[var(--border-hairline)] sm:p-5">
          <canvas ref={canvas} width={W} height={H} className="mx-auto block h-auto w-full max-w-[40rem] rounded-md shadow-[0_18px_50px_-24px_rgba(0,0,0,0.5)]" aria-label={t('Certificate preview')} role="img" />
          {drawing && (
            <span className="absolute right-5 top-5 rounded-full bg-[var(--surface-card)] px-3 py-1 text-caption font-semibold text-secondary shadow-sm">{t('Drawing…')}</span>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button onClick={() => canvas.current && void exportPdf(canvas.current, fileName)} disabled={drawing}>
            <FileDown size={16} aria-hidden /> {t('Export PDF')}
          </Button>
          <Button variant="outline" onClick={() => canvas.current && exportPng(canvas.current, fileName)} disabled={drawing}>
            <Download size={16} aria-hidden /> {t('Export PNG')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PictureRow({
  label,
  hint,
  value,
  wide,
  onPick,
  onClear,
}: {
  label: string;
  hint?: string;
  value: string;
  wide?: boolean;
  onPick: (file: File | undefined) => void;
  onClear: () => void;
}): ReactNode {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  return (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-3">
        <span className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-hairline bg-white', wide ? 'h-16 w-36' : 'h-20 w-20')}>
          {value ? <img src={value} alt="" className="max-h-full max-w-full object-contain" /> : <ImagePlus size={20} className="text-muted" aria-hidden />}
        </span>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => input.current?.click()}>
            {value ? t('Change') : t('Choose a picture')}
          </Button>
          {value && (
            <Button variant="ghost" size="sm" onClick={onClear} aria-label={t('Remove')}>
              <Trash2 size={15} aria-hidden />
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            onPick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
    </Field>
  );
}
