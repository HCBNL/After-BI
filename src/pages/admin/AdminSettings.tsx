/**
 * Settings that actually save.
 *
 * The previous version of this screen was a row of uncontrolled inputs and a
 * button that waited seven hundred milliseconds and said "Settings saved".
 * Nothing was written. Every field here now reads from `settings/school` and
 * writes back through the audited data layer.
 *
 * Two things live here that the school could not do at all before:
 *
 *   • **Move to the next term.** The current term used to be a constant in the
 *     demo data, so a school seeded in Third Term stayed in Third Term for ever.
 *   • **Take its records out.** Students, staff, marks and results as CSV, plus
 *     one JSON file holding everything — so nothing the school owns is trapped
 *     in software it does not control.
 */

import { useT } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import { LockButton, useEditLock } from '@/components/lock/EditLock';
import { useState, type FormEvent } from 'react';
import {
  Building2,
  CalendarClock,
  Database,
  GraduationCap,
  Download,
  KeyRound,
  Save,
  Sparkles,
  Palette,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Button,
  Card,
  CardHeader,
  Select,
  Field,
  Input,
  Switch,
  Tabs,
  useToast,
  HintFooter,
} from '@/components/ui';
import { ImagePicker } from '@/components/ImagePicker';
import { saveSettings } from '@/lib/db';
import { AppearanceSettings } from '@/components/admin/AppearanceSettings';
import { AcademicCalendar } from '@/components/admin/AcademicCalendar';
import { exportStudents } from '@/lib/backup';
import { useSchool } from '@/context/SchoolContext';
import { useAuth } from '@/context/AuthContext';
import { isSuperAdmin } from '@/lib/permissions';
import { gradingPolicy, scaleFor } from '@/lib/grading';
import type { GradeBand, GradeGroup, GradingPolicy, SectionGrading } from '@/types';

export default function AdminSettings() {
  const t = useT();
  const { settings, reload } = useSchool();
  const { user } = useAuth();
  const toast = useToast();

  // `?tab=term` opens straight on a tab — the home screen's "term has ended" row links here.
  const [tab, setTab] = useState<string>(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab');
    return wanted === 'term' || wanted === 'results' || wanted === 'backup' ? wanted : 'school';
  });
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  /* The school's record opens locked, as in every Contoric app: readable, unchangeable until asked. */
  const { locked, lock, toggle } = useEditLock();

  /*
   * The logo is not a form field, so it is held here.
   *
   * `ImagePicker` uploads the moment a file is chosen — a 2 MB photograph is a
   * real wait on mobile data and it deserves its own spinner — and hands back
   * a URL. That URL rides along with the rest of the School tab when Save is
   * pressed, so choosing a picture and then changing your mind costs nothing.
   */
  const [logoURL, setLogoURL] = useState(settings.logoURL ?? '');

  /*
   * THE PRINCIPAL'S SIGNATURE, WHICH HAD NOWHERE TO BE SET.
   *
   * `principalSignatureURL` has been on `SchoolSettings` all along and is read
   * in three places — the ID card, the sealed report card and the receipt —
   * but nothing in the app ever wrote it. So every one of those documents
   * printed a blank line above the principal's name, forever, with no setting
   * anybody could find to fix it. This is that setting.
   *
   * Held beside the logo and uploaded the same way, for the same reason: it is
   * a file, not a form field, and `ImagePicker` sends it the moment it is
   * chosen so a slow upload has its own spinner rather than freezing Save.
   */
  const [principalSignatureURL, setPrincipalSignatureURL] = useState(settings.principalSignatureURL ?? '');

  /*
   * How this school grades and ranks, per half of the school.
   *
   * Held here rather than as form fields because both controls are toggles and
   * a toggle has no natural place in a `FormData` read — and because a school
   * running only a primary section should still be able to see, and change,
   * what the secondary half would do if they opened one.
   */
  const [grading, setGrading] = useState<GradingPolicy>(() => gradingPolicy(settings));

  const setHalf = (half: GradeGroup, patch: Partial<SectionGrading>) =>
    setGrading((current) => ({ ...current, [half]: { ...current[half], ...patch } }));

  /** The ladder in force for one half — the school's own, or the built-in. */
  const bandsFor = (half: GradeGroup) =>
    grading[half].bands?.length ? grading[half].bands! : scaleFor(grading[half].scale);

  const setBand = (half: GradeGroup, index: number, patch: Partial<GradeBand>) =>
    setHalf(half, {
      bands: bandsFor(half).map((b, i) => (i === index ? { ...b, ...patch } : b)),
    });

  /*
   * A ladder with a hole in it silently mis-grades whatever falls in the hole,
   * and the fault shows up on a report card weeks later. Say so while it is
   * still being typed — as a warning, not a block, because a half-edited
   * ladder is a normal state to pass through.
   */
  const gapIn = (bands: GradeBand[]): string | null => {
    const sorted = [...bands].sort((a, b) => a.min - b.min);
    if (sorted[0]?.min > 0) return `Nothing covers 0 to ${sorted[0].min - 1}.`;
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].min > sorted[i - 1].max + 1) {
        return `Nothing covers ${sorted[i - 1].max + 1} to ${sorted[i].min - 1}.`;
      }
      if (sorted[i].min <= sorted[i - 1].max) {
        return `${sorted[i - 1].grade} and ${sorted[i].grade} overlap.`;
      }
    }
    if (sorted[sorted.length - 1]?.max < 100) return 'Nothing covers marks up to 100.';
    return null;
  };

  // Toggles need local state so they respond to the tap immediately.
  const [aiLessonNotes, setAiLessonNotes] = useState(settings.aiLessonNotes !== false);

  const saveSchool = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? '').trim();

    setSaving(true);
    try {
      await saveSettings(
        {
          name: text('name'),
          shortName: text('shortName').toUpperCase(),
          motto: text('motto'),
          address: text('address'),
          city: text('city'),
          state: text('state'),
          email: text('email'),
          phone: text('phone').split(',').map((p) => p.trim()).filter(Boolean),
          principalName: text('principalName'),
          proprietorName: text('proprietorName'),
          established: Number(text('established')) || settings.established,
          // Only a super administrator sees the control, so only their save
          // can carry a change; an admin's save writes back what is there.
          logoURL,
          principalSignatureURL,
          /*
            All four read together, so clearing the three required ones clears
            the block rather than leaving a half-account on file. `undefined`
            rather than an empty object: `hasBankDetails` then has one thing to
            test and every surface stays silent instead of printing blanks.
          */
          bank: (() => {
            const bankName = text('bankName');
            const accountName = text('accountName');
            const accountNumber = text('accountNumber');
            const instructions = text('bankInstructions');
            if (!bankName && !accountName && !accountNumber) return undefined;
            return { bankName, accountName, accountNumber, instructions: instructions || undefined };
          })(),
          grading,
        },
        user,
      );
      toast.success(t('Saved'));
      reload();
      lock();
    } catch (error) {
      toast.error(t('Could not save'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const saveResults = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    try {
      await saveSettings(
        {
          aiLessonNotes,
        },
        user,
      );
      toast.success(t('Saved'));
      reload();
      lock();
    } catch (error) {
      toast.error(t('Could not save'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };


  const runExport = async (name: string, job: () => Promise<void>) => {
    setBusy(name);
    try {
      await job();
      toast.success(t('Download ready'));
    } catch (error) {
      toast.error(t('Export failed'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader title={t('Settings')} actions={tab === 'school' || tab === 'results' ? <LockButton locked={locked} onToggle={toggle} /> : undefined} />

      <Tabs
        className="mb-6"
        active={tab}
        onChange={setTab}
        items={[
          { id: 'school', label: t('School'), icon: <Building2 size={14} /> },
          { id: 'term', label: t('Term'), icon: <CalendarClock size={14} /> },
          { id: 'results', label: t('Results'), icon: <KeyRound size={14} /> },
          { id: 'appearance', label: t('Appearance'), icon: <Palette size={14} /> },
          { id: 'backup', label: t('Backup'), icon: <Database size={14} /> },
        ]}
      />

      {/* ------------------------------------------------------------- brand */}
      {/*
        The Brand tab was here, and it is gone on purpose.

        It let each school upload a crest and pick two colours that repainted
        the whole app. Three things were wrong with that. It made every
        deployment look like a different product, so nothing anybody saw was
        recognisably GetSchool. It shipped a *drawn placeholder* crest — a
        shield reading "SCH 2026" — which every school that had not uploaded
        anything saw as if it were their own badge, which is worse than no
        badge at all. And eleven colour steps generated from one arbitrary hex
        cannot be guaranteed readable over both a light and a dark surface, so
        a school could pick a colour that made its own text unreadable.

        The app carries one identity now. A school's own name still appears
        wherever it should — on its report cards, its receipts and its printed
        papers — as text, which is what a parent actually reads.
      */}

      {tab === 'school' && (
        <form onSubmit={saveSchool}>
          <fieldset disabled={locked} className={cn('m-0 min-w-0 border-0 p-0', locked && 'ab-locked')}>
          <Card>
            {/*
              The logo, and only the logo.

              This is what came back from the old Brand tab, and nothing else
              did: no colour pickers, no repainting the app. A school's logo
              belongs on its report cards, which is the one document a family
              keeps — the two arbitrary hex values that used to sit beside it
              could make a school's own text unreadable and made every
              deployment look like a different product.

              Super administrator only. This is the school's identity on every
              sheet it sends out; the head sets it once, and it is not
              something each office account should be able to change.
            */}
            {isSuperAdmin(user) && (
              <div className="mb-6 border-b border-hairline pb-6">
                <div className="grid gap-6 sm:grid-cols-2">
                  <ImagePicker
                    label={t('School logo')}
                    kind="logo"
                    value={logoURL}
                    onChange={setLogoURL}
                    size={88}
                    placeholder={t('No logo yet')}
                    hint={t('Printed on every report card, on screen and in the PDF. A square PNG with a transparent background looks best. Under 2 MB.')}
                  />
                  <ImagePicker
                    label={t("Principal's signature")}
                    kind="signature"
                    value={principalSignatureURL}
                    onChange={setPrincipalSignatureURL}
                    size={88}
                    placeholder={t('No signature yet')}
                    hint={t('Printed above the principal\u2019s name on ID cards, receipts and report cards. Sign on white paper, photograph it, and crop close. A PNG with a transparent background looks best.')}
                  />
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              {/*
                The school's name, short name and motto used to live on the
                Brand tab beside the crest and the colour pickers. The tab is
                gone; these are not branding, they are the school's identity on
                its own paper, so they moved here rather than out.
              */}
              <Field label={t('School name')} required className="sm:col-span-2">
                <Input name="name" required defaultValue={settings.name} maxLength={120} />
              </Field>
              <Field label={t('Short name')} hint={t('Used on report cards and admission numbers.')}>
                <Input name="shortName" defaultValue={settings.shortName} maxLength={12} />
              </Field>
              <Field label={t('Motto')}>
                <Input name="motto" defaultValue={settings.motto} maxLength={80} />
              </Field>
              <Field label={t('Established')}>
                <Input name="established" type="number" defaultValue={settings.established} />
              </Field>
              <Field label={t('Address')} className="sm:col-span-2">
                <Input name="address" defaultValue={settings.address} />
              </Field>
              <Field label={t('City')}>
                <Input name="city" defaultValue={settings.city} />
              </Field>
              <Field label={t('State')}>
                <Input name="state" defaultValue={settings.state} />
              </Field>
              <Field label={t('Phone')}>
                <Input name="phone" defaultValue={settings.phone.join(', ')} />
              </Field>
              <Field label={t('Email')}>
                <Input name="email" type="email" defaultValue={settings.email} />
              </Field>
              <Field label={t('Principal')}>
                <Input name="principalName" defaultValue={settings.principalName} />
              </Field>
              <Field label={t('Proprietor')}>
                <Input name="proprietorName" defaultValue={settings.proprietorName} />
              </Field>
            </div>

            {/*
              WHERE THE FEES ARE PAID.

              On the School tab rather than under Fees on purpose: it is the
              school's own identity on its paper, like the address and the
              principal's name above it, and it is set once by the person who
              knows the account — not per term by whoever enters payments.

              What it replaces is a bursar reading ten digits down the phone or
              writing them on the back of a receipt. Typed here once, the
              account prints on the fee statement and appears in every parent's
              own portal, where it can be copied rather than transcribed.
            */}
            <div className="mt-6 border-t border-hairline pt-6">
              <h3 className="text-[15px] font-bold text-primary">{t('Where parents pay')}</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">
                {t('Printed on the fee statement and shown to every parent in their own portal. Leave it empty if the school takes only cash.')}
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label={t('Bank')}>
                  <Input name="bankName" defaultValue={settings.bank?.bankName ?? ''} maxLength={60} />
                </Field>
                <Field label={t('Account name')}>
                  <Input name="accountName" defaultValue={settings.bank?.accountName ?? ''} maxLength={80} />
                </Field>
                <Field label={t('Account number')}>
                  {/*
                    Numeric keypad, but a text field: an account number has
                    leading zeros, is never arithmetic, and a `number` input
                    would drop the zero and offer a spinner for it.
                  */}
                  <Input
                    name="accountNumber"
                    inputMode="numeric"
                    autoComplete="off"
                    defaultValue={settings.bank?.accountNumber ?? ''}
                    maxLength={20}
                  />
                </Field>
                <Field
                  label={t('What parents should write')}
                  hint={t('One line, shown under the account. Most schools ask for the pupil’s admission number.')}
                >
                  <Input
                    name="bankInstructions"
                    defaultValue={settings.bank?.instructions ?? ''}
                    maxLength={120}
                  />
                </Field>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <Button type="submit" loading={saving} icon={<Save size={16} />}>
                {t('Save')}
              </Button>
            </div>
          </Card>
          </fieldset>
        </form>
      )}

      {/* -------------------------------------------------------------- term */}
      {tab === 'term' && <AcademicCalendar />}

      {/*
        The interface colour. Not the old Brand tab come back — that pasted a
        raw hex over the app and could make text unreadable; this builds a
        checked palette from it. See `src/lib/accent.ts`.
      */}
      {tab === 'appearance' && <AppearanceSettings />}

      {/* ----------------------------------------------------------- results */}
      {tab === 'results' && (
        <form onSubmit={saveResults}>
          <fieldset disabled={locked} className={cn('m-0 min-w-0 space-y-5 border-0 p-0', locked && 'ab-locked')}>
          {/*
            Where the scratch-card price used to be.

            Phase 1 removed the whole subsystem — pins, batches, the redeem
            gate and the PIN-derived PDF password — but this card was left
            behind with an empty heading and a price input bound to nothing:
            it had no `value`, no `onChange` and no field in `saveResults`, so
            a school could type a price into it every day and nothing would
            ever be saved. Results are free to every parent of every child on
            the roll; there is no price to set.
          */}

          {/*
            GRADING AND POSITION, DECIDED BY THE SCHOOL.
            
            Both of these used to be hard-coded. The scale was guessed from the
            class name, so a primary school naming its classes "Basic 4" had
            WAEC grades printed on nine-year-olds' report cards with no way to
            correct it. Position was always printed, whether or not the school
            wanted to rank its children.
            
            Two halves rather than one setting, because a school running both
            sections genuinely needs both — and a school that wants them the
            same simply sets them the same.
          */}
          <Card>
            <CardHeader
              icon={<GraduationCap size={17} />}
              title={t('Grading and position')}
              subtitle={t('Set separately for the two halves of the school.')}
            />

            <div className="space-y-5">
              {(['primary', 'secondary'] as GradeGroup[]).map((half) => (
                <div key={half} className="rounded-xl border border-hairline p-4">
                  <p className="mb-3 text-[13px] font-bold text-primary">
                    {half === 'primary' ? 'Nursery and Primary' : 'Junior and Secondary'}
                  </p>

                  <Field label={t('Grading scale')}>
                    <Select
                      value={grading[half].scale}
                      onChange={(e) =>
                        setHalf(half, { scale: e.target.value as SectionGrading['scale'] })
                      }
                      disabled={!isSuperAdmin(user)}
                    >
                      <option value="primary">{t('A to F · 80, 70, 60, 50, 40')}</option>
                      <option value="secondary">{t('A1 to F9 · the nine-point WAEC scale')}</option>
                    </Select>
                  </Field>

                  <div className="mt-4 space-y-3">
                    <Switch
                      checked={grading[half].showOverallPosition}
                      onChange={(v) => setHalf(half, { showOverallPosition: v })}
                      disabled={!isSuperAdmin(user)}
                      label={t('Show the child\'s overall position in the class')}
                    />
                    <Switch
                      checked={grading[half].showClassFigures ?? false}
                      onChange={(v) => setHalf(half, { showClassFigures: v })}
                      disabled={!isSuperAdmin(user)}
                      label={t('Show the class highest, average and lowest')}
                    />
                    <Switch
                      checked={grading[half].showStamp ?? false}
                      onChange={(v) => setHalf(half, { showStamp: v })}
                      disabled={!isSuperAdmin(user)}
                      label={t('Print the school stamp under the head\'s comment')}
                    />
                    {/*
                      THE BOUNDARIES, EDITABLE.
                      
                      There is no national primary scale — A is 80 in one
                      school's handbook and 70 in the next, and both are right.
                      Shipping only our own ladder meant a school whose
                      handbook disagreed had to either change its handbook or
                      distrust the card. Editing any figure here stores the
                      whole ladder against this half of the school and it wins
                      everywhere marks are read.
                    */}
                    <div className="rounded-xl border border-hairline p-3">
                      <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted">
                        {t('Mark ranges')}
                      </p>
                      <div className="space-y-1.5">
                        {bandsFor(half).map((b, i) => (
                          <div key={b.grade} className="flex items-center gap-2">
                            <span className="w-7 shrink-0 text-[12.5px] font-bold text-primary">
                              {b.grade}
                            </span>
                            <Input
                              type="number"
                              value={String(b.min)}
                              disabled={!isSuperAdmin(user)}
                              onChange={(e) => setBand(half, i, { min: Number(e.target.value) })}
                              className="w-16"
                              aria-label={`${b.grade} lowest mark`}
                            />
                            <span className="text-[12px] text-muted">{t('to')}</span>
                            <Input
                              type="number"
                              value={String(b.max)}
                              disabled={!isSuperAdmin(user)}
                              onChange={(e) => setBand(half, i, { max: Number(e.target.value) })}
                              className="w-16"
                              aria-label={`${b.grade} highest mark`}
                            />
                            <Input
                              value={b.remark}
                              disabled={!isSuperAdmin(user)}
                              onChange={(e) => setBand(half, i, { remark: e.target.value })}
                              className="min-w-0 flex-1"
                              aria-label={`${b.grade} remark`}
                            />
                          </div>
                        ))}
                      </div>
                      {gapIn(bandsFor(half)) && (
                        <p className="mt-2 text-[11.5px] font-semibold text-status-warning">
                          {gapIn(bandsFor(half))}
                        </p>
                      )}
                    </div>

                    <HintFooter label={t('What does this hide?')}>
                      {t('Position in each subject is always printed — it tells a parent where to put the extra lesson. This governs the single overall ranking only, the one that says a child came 20th of 24. Switching it off hides it from the report card and the parent portal; staff still see it on the broadsheet and the results screen, because the office needs it to run the school.')}
                    </HintFooter>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader icon={<Sparkles size={17} />} title={t('GetSchool AI notes')} />
            <div className="space-y-4">
              <Switch
                checked={aiLessonNotes}
                onChange={setAiLessonNotes}
                label={t('Let teachers draft lesson notes with GetSchool AI')}
              />
              {/*
                Enforced on the server, not here. Switching this off stops the
                spending; hiding a button would only stop the honest teachers.
              */}
              <HintFooter label={t('How are AI credits shared?')}>
                {t('Each teacher can draft a set number of notes a day, and the school has a monthly total. Both limits are set on the deployment, not here. Ask whoever set the site up to change them.')}
              </HintFooter>
            </div>

            <div className="mt-6 flex justify-end">
              <Button type="submit" loading={saving} icon={<Save size={16} />}>
                {t('Save')}
              </Button>
            </div>
          </Card>
          </fieldset>
        </form>
      )}


      {/* ------------------------------------------------------------ backup */}
      {tab === 'backup' && (
        <div className="space-y-5">
          <Card>
            <CardHeader
              icon={<Database size={17} />}
              title={t('Back up your pupils')}
              subtitle={t('Every pupil on record, with their class and their parents\' contact details, as one spreadsheet that opens in Excel. Keep a copy at the end of every term.')}
            />

            <Button
              icon={<Download size={16} />}
              loading={busy === 'students'}
              onClick={() => runExport('students', exportStudents)}
            >
              {t('Download pupils (spreadsheet)')}
            </Button>
          </Card>

        </div>
      )}
    </>
  );
}
