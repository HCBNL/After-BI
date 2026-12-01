/**
 * What the school holds about your child, and the part of it you own.
 *
 * WHY A FAMILY NEEDS THIS SCREEN
 *
 * Because the two things the office is most often wrong about are the two
 * things only the family knows: how to reach them, and what would happen if
 * the child collapsed in the yard. A phone number written down once at
 * admission three years ago is the number the school will ring in an
 * emergency, and nobody at the school has any way of knowing it has changed.
 *
 * WHAT IS EDITABLE, AND WHY IT IS SO LITTLE
 *
 * Four fields on the child — photograph, blood group, genotype, allergies —
 * and four on the family's contact record. Not class, not admission number,
 * not name, not date of birth: those are the school's record of the child and
 * a parent who could edit them could move their child into a different class
 * or change the age on a WAEC registration.
 *
 * The same two lists are enforced three times over — here, in
 * `updateStudent(..., PARENT_EDITABLE_STUDENT_FIELDS)`, and in
 * `firestore.rules` with `affectedKeys().hasOnly([...])`. The rules are the
 * only one that matters; the other two exist so the screen never offers
 * something the server will refuse.
 */

import { useT } from '@/lib/i18n';
import { Loading } from '@/components/brand/Loader';
import { useState, type FormEvent } from 'react';
import { HeartPulse, Phone, Save, ShieldAlert } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { AvatarUpload } from '@/components/AvatarUpload';
import { ChildSwitcher } from '@/components/ChildSwitcher';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Select,
  useToast,
  HintFooter,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useChildren } from '@/hooks/useChildren';
import { useAsync } from '@/hooks/useAsync';
import { qk } from '@/lib/queryCache';
/*
 * The four contact inputs below mirror `PARENT_EDITABLE_GUARDIAN_FIELDS` in
 * `db.ts`, which mirrors the `hasOnly([...])` list on the `guardians` rule.
 * The rule is the one that decides; these two exist so the form never offers
 * something the server will refuse.
 */
import { getGuardian, saveOwnFamilyContact, updateStudent } from '@/lib/db';
import { DocumentsPanel } from '@/components/DocumentsPanel';
import { PARENT_EDITABLE_STUDENT_FIELDS } from '@/lib/permissions';
import { formatDate } from '@/lib/format';
import { classLabelFor } from '@/lib/classLabel';
import { useSchool } from '@/context/SchoolContext';

const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const GENOTYPES = ['', 'AA', 'AS', 'AC', 'SS', 'SC'];

export default function FamilyChildren() {
  const t = useT();
  const { user } = useAuth();
  const toast = useToast();
  const { children, selected, selectedId, select, loading, error } = useChildren();
  /* Only for the class label: a pupil record stores the canonical level, and
   * the school's own name for it lives on the class document. */
  const { classes } = useSchool();

  const [savingChild, setSavingChild] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const [childError, setChildError] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);

  /*
   * The contact record is a separate document from the child on purpose: a
   * teacher can read `students` and cannot read `guardians`, so a parent's
   * home address is not visible to every member of staff who opens a register.
   */
  /*
   * `key` on the child.
   *
   * The `key={selected.id}` on the form below was supposed to handle this and
   * could not: it remounts at the moment of the switch, so the uncontrolled
   * inputs read `defaultValue` off the PREVIOUS child's guardian record, and
   * because the key does not change again the correct record arriving a moment
   * later is never applied. Pressing Save then wrote one child's name, phone
   * and home address onto their sibling's contact record — silently, and it
   * stuck until a full reload.
   *
   * With the key here, `guardian` is `undefined` until it is the right child's,
   * and the skeleton below covers the gap.
   */
  const { data: guardian, loading: loadingGuardian, reload: reloadGuardian } = useAsync(
    async () => (selectedId ? getGuardian(selectedId) : null),
    [selectedId],
    { cache: qk.guardian(selectedId ?? ''), handleError: true },
  );

  const savePhoto = async (photoURL: string) => {
    if (!selected) return;
    await updateStudent(selected.id, { photoURL }, user, PARENT_EDITABLE_STUDENT_FIELDS);
  };

  const saveMedical = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    setSavingChild(true);
    setChildError(null);
    try {
      await updateStudent(
        selected.id,
        {
          /*
           * Empty string, never `undefined`. `updateStudent` strips
           * `undefined` before it writes — so sending it for a cleared field
           * makes the save a no-op while the screen says "Saved", and the
           * audit log records a change that did not happen. A parent
           * correcting a wrongly recorded allergy to "none" has to be able to
           * empty the box.
           */
          bloodGroup: String(form.get('bloodGroup') ?? '').trim(),
          genotype: String(form.get('genotype') ?? '').trim(),
          allergies: String(form.get('allergies') ?? '').trim(),
        },
        user,
        PARENT_EDITABLE_STUDENT_FIELDS,
      );
      toast.success(t('Saved'), `The school office can see this on ${selected.firstName}'s record.`);
    } catch (err) {
      setChildError(err instanceof Error ? err.message : 'Could not save that.');
    } finally {
      setSavingChild(false);
    }
  };

  const saveContact = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    setSavingContact(true);
    setContactError(null);
    try {
      /*
       * Every child on this account, not just the one being looked at.
       *
       * This used to write the selected child's record alone, which meant a
       * parent with three children here changed their phone number for one of
       * them and had no way of knowing. There is no reading of "my number"
       * that is true of one child and false of another.
       */
      const touched = await saveOwnFamilyContact(
        {
          guardianName: String(form.get('guardianName') ?? '').trim(),
          guardianPhone: String(form.get('guardianPhone') ?? '').trim(),
          /* Empty rather than `undefined`, for the same reason as above. */
          guardianEmail: String(form.get('guardianEmail') ?? '').trim().toLowerCase(),
          address: String(form.get('address') ?? '').trim(),
        },
        user,
      );
      reloadGuardian();
      toast.success(
        t('Saved'),
        touched > 1
          ? `This is where the school will reach you, on all ${touched} of your children.`
          : 'This is where the school will reach you.',
      );
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Could not save that.');
    } finally {
      setSavingContact(false);
    }
  };

  if (error) {
    return (
      <>
        <PageHeader title={t('My children')} />
        <Alert tone="critical" title={t('Could not load your children')}>
          {error instanceof Error ? error.message : 'Check your connection and try again.'}
        </Alert>
      </>
    );
  }

  return (
    <>
      <PageHeader title={t('My children')} />

      <div className="mb-5">
        <ChildSwitcher
          children={children}
          selectedId={selectedId}
          onSelect={select}
          loading={loading}
        />
      </div>

      {loading ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Loading label={t('Loading')} />
        </div>
      ) : !selected ? (
        <EmptyState
          icon={<ShieldAlert size={22} />}
          title={t('No child is linked to this account')}
          description={t('Ask the school office to link your children to your sign-in. It takes them a minute.')}
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
          {/* ------------------------------------------------------- the child */}
          <Card>
            <div className="flex items-start gap-4">
              <AvatarUpload
                name={`${selected.firstName} ${selected.lastName}`}
                value={selected.photoURL}
                onChange={(url) => savePhoto(url)}
                size={88}
              />
              <div className="min-w-0 flex-1">
                <h2 className="text-[17px] font-bold leading-tight text-primary">
                  {selected.firstName} {selected.middleName ? `${selected.middleName} ` : ''}
                  {selected.lastName}
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Badge tone="neutral">{classLabelFor(selected.className, classes)}</Badge>
                  <Badge tone="neutral">{selected.admissionNo}</Badge>
                  {selected.house && <Badge tone="neutral">{selected.house} {t('House')}</Badge>}
                </div>
                <p className="mt-2 text-[12.5px] text-muted">{t('Admitted')} {formatDate(selected.admittedOn)}</p>
              </div>
            </div>

            <form onSubmit={saveMedical} className="mt-6 space-y-4 border-t border-hairline pt-5">
              <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-primary">
                <HeartPulse size={16} className="text-brand-700 dark:text-brand-400" aria-hidden />
                {t('Health')}
              </h3>
              <HintFooter label={t('Who can see this?')}>
                {t('The school nurse and the class teacher see this. It is the only place they will look if something happens on the field.')}
              </HintFooter>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('Blood group')}>
                  <Select name="bloodGroup" defaultValue={selected.bloodGroup ?? ''}>
                    {BLOOD_GROUPS.map((g) => (
                      <option key={g || 'none'} value={g}>{g || 'Not known'}</option>
                    ))}
                  </Select>
                </Field>
                <Field label={t('Genotype')}>
                  <Select name="genotype" defaultValue={selected.genotype ?? ''}>
                    {GENOTYPES.map((g) => (
                      <option key={g || 'none'} value={g}>{g || 'Not known'}</option>
                    ))}
                  </Select>
                </Field>
              </div>

              <Field
                label={t('Allergies and conditions')}
                hint={t('Anything a teacher must know in a hurry. Asthma, peanuts, a medicine they cannot take.')}
              >
                <Input
                  name="allergies"
                  defaultValue={selected.allergies ?? ''}
                  maxLength={200}
                  placeholder={t('None')}
                />
              </Field>

              {childError && <Alert tone="critical" title={t('Not saved')}>{childError}</Alert>}

              <Button type="submit" loading={savingChild} icon={<Save size={16} />}>
                {t('Save')}
              </Button>
            </form>
          </Card>

          {/* ----------------------------------------------------- the contact */}
          <Card className="lg:sticky lg:top-20">
            <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-primary">
              <Phone size={16} className="text-brand-700 dark:text-brand-400" aria-hidden />
              {t('How the school reaches you')}
            </h3>
            <HintFooter>
              {t('Results notices, fee reminders and the call nobody wants to make all go here. Teachers cannot see this page — only the office can.')}
            </HintFooter>
            {children.length > 1 && (
              <p className="mt-2 text-[12.5px] text-muted">{t('Saving updates all')} {children.length} of your children</p>
            )}

            {loadingGuardian || guardian === undefined ? (
              <div className="mt-5 space-y-3">
                <Loading label={t('Loading')} />
              </div>
            ) : (
              <form
                onSubmit={saveContact}
                /*
                 * Keyed on the child so switching children refills the fields.
                 * They are uncontrolled — `defaultValue` only reads on mount —
                 * so without this the second child's form shows the first
                 * child's guardian.
                 */
                key={selected.id}
                className="mt-5 space-y-4"
              >
                <Field label={t('Your name')} required>
                  <Input
                    name="guardianName"
                    defaultValue={guardian?.guardianName ?? selected.guardianName ?? ''}
                    required
                    maxLength={80}
                  />
                </Field>
                <Field label={t('Phone')} required hint={t('The one that is actually switched on.')}>
                  <Input
                    name="guardianPhone"
                    type="tel"
                    defaultValue={guardian?.guardianPhone ?? ''}
                    required
                    maxLength={40}
                    placeholder="0803 000 0000"
                  />
                </Field>
                <Field label={t('Email')} hint={t('How the school can reach you.')}>
                  <Input
                    name="guardianEmail"
                    type="email"
                    defaultValue={guardian?.guardianEmail ?? ''}
                    maxLength={120}
                  />
                </Field>
                <Field label={t('Home address')}>
                  <Input name="address" defaultValue={guardian?.address ?? ''} maxLength={160} />
                </Field>

                {contactError && <Alert tone="critical" title={t('Not saved')}>{contactError}</Alert>}

                <Button type="submit" loading={savingContact} icon={<Save size={16} />} full>
                  {t('Save')}
                </Button>

                <HintFooter label={t('Does this change my other child?')}>
                  {t('Changing this here changes it for')} {selected.firstName} {t('only. If you have another child at the school, switch to them above and change it there too — the school keeps a contact record per child so that a guardian can differ between them.')}
                </HintFooter>
              </form>
            )}
          </Card>

          {/*
            Papers, in the family's own hands.
            
            The office is otherwise ringing round for birth certificates and
            immunisation cards. The parent is the one holding them, so they
            upload them here — the same argument that already applies to the
            child's photograph on this page.
            
            Spans both columns: a list of files reads badly in a half-width
            column, where every filename truncates.
          */}
          <div className="lg:col-span-2">
            <h3 className="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              {t('Documents')}
            </h3>
            <DocumentsPanel
              studentId={selected.id}
              user={user}
              studentName={selected.firstName}
            />
          </div>
        </div>
      )}
    </>
  );
}
