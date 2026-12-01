import { useState, type ReactNode } from 'react';
import { useT } from '@/lib/i18n';
import { useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Bell,
  ChevronDown,
  Clock3,
  KeyRound,
  LogOut,
  Mail,
  PanelsTopLeft,
  Phone,
  Save,
  UserRound,
} from 'lucide-react';
import { PagePanel } from '@/components/layout/PagePanel';
import { FoldRow, Group, Plate, RoundChevron, ROW } from '@/components/ui/SettingsRows';
import { Button, Field, Input, Switch, useToast } from '@/components/ui';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LangToggle } from '@/components/LangToggle';
import { PersonalColourPicker } from '@/components/ColourPicker';
import { useShell } from '@/components/layout/ShellContext';
import { HOME_LAYOUTS, useHomeLayout } from '@/hooks/useHomeLayout';
import { AvatarUpload } from '@/components/AvatarUpload';
import { useAuth } from '@/context/AuthContext';
import { useSchoolBrand } from '@/context/BrandContext';
import { formatDateTime, formatPhone } from '@/lib/format';
import { cn } from '@/lib/cn';
import { ROLE_LABEL } from '@/types';

/**
 * Your profile, laid out like a banking app's.
 *
 * The red panel carries the person: a large photograph (tap it to change it),
 * the name, the role, and "Show details" for the email, phone, staff ID and
 * last sign-in. Under the curve, everything else is a short list of rows in
 * labelled groups, each with a round chevron:
 *
 *   Account        Personal details, Password — each opens in place
 *   Notifications  a switch
 *   General        Home screen (Tiles or Cards) — opens the chooser
 *   Appearance     light, dark or the phone's own setting
 *   Sign out       red, last
 *
 * WHY THE FORMS FOLD AWAY
 *
 * The page used to be every form at once, which on a phone was a long scroll
 * of fields most people never change. A row that opens in place keeps the page
 * to one screen and still puts every field one tap away. Only one opens at a
 * time, so the page never grows longer than it needs to.
 */

type Fold = 'details' | 'password' | null;

function Detail({ icon, label, value, mono = false }: { icon: ReactNode; label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 items-start gap-2.5 rounded-xl px-2 py-1.5">
      <span className="mt-0.5 shrink-0 text-white/60" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-[11.5px] font-semibold text-white/60">{label}</dt>
        <dd className={cn('truncate text-[13.5px] font-semibold text-white', mono && 'font-mono')}>{value}</dd>
      </div>
    </div>
  );
}

export default function SharedProfile() {
  const t = useT();
  const { user, patchProfile, resetPassword, signOut } = useAuth();
  const { openHomeChooser } = useShell();
  const [homeLayout] = useHomeLayout(user?.id);
  const homeScreen = HOME_LAYOUTS.find((option) => option.id === homeLayout) ?? HOME_LAYOUTS[0];
  const brand = useSchoolBrand();
  const navigate = useNavigate();
  const toast = useToast();

  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [showDetails, setShowDetails] = useState(false);
  const [fold, setFold] = useState<Fold>(null);

  if (!user) return null;

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (key: string) => (form.get(key) as string | null)?.trim() || undefined;
    setSaving(true);
    try {
      await patchProfile({
        firstName: text('firstName') ?? user.firstName,
        lastName: text('lastName') ?? user.lastName,
        title: text('title'),
        phone: text('phone'),
        address: text('address'),
        occupation: text('occupation'),
        qualification: text('qualification'),
      });
      toast.success(t('Your details are updated'), t('You can change them again whenever you like.'));
      setFold(null);
    } catch (error) {
      toast.error(t('Could not save'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const savePhoto = async (photoURL: string) => {
    await patchProfile({ photoURL });
    toast.success(photoURL ? 'Photograph updated' : 'Photograph removed');
  };

  const sendReset = async () => {
    setResetting(true);
    try {
      await resetPassword(user.email);
      toast.success(t('Reset link sent'), `Check ${user.email} for a link to set a new password.`);
    } catch (error) {
      toast.error(t('Could not send reset link'), error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setResetting(false);
    }
  };

  const toggle = (next: Exclude<Fold, null>) => setFold((current) => (current === next ? null : next));
  const name = [user.title, user.firstName, user.lastName].filter(Boolean).join(' ');

  return (
    <>
      <PagePanel title={t('Profile')} className="mb-3">
        <div className="flex flex-col items-center text-center lg:flex-row lg:gap-6 lg:text-left">
          {/* Tap the face to change it. The camera badge is the only instruction. */}
          {/*
            `flex`, not a plain block: the photo component is inline-block, and
            inside a block it sits on a line of text, which made this ring taller
            than the face and pushed the face up inside it.
          */}
          <div className="flex shrink-0 rounded-full border-2 border-white/45 p-[3px]">
            <AvatarUpload name={`${user.firstName} ${user.lastName}`} value={user.photoURL} onChange={savePhoto} size={104} />
          </div>
          <div className="mt-4 w-full min-w-0 lg:mt-0 lg:w-auto">
            <h2 className="break-words font-display text-[20px] font-bold uppercase leading-tight tracking-[0.02em] lg:text-[28px] lg:normal-case lg:tracking-[-0.02em]">
              {name}
            </h2>
            <p className="mt-1 text-[13px] text-white/70">
              {t(ROLE_LABEL[user.role])}, {brand.name}
            </p>
            <button
              type="button"
              onClick={() => setShowDetails((open) => !open)}
              aria-expanded={showDetails}
              className="mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13.5px] font-bold text-white transition-colors hover:bg-white/10"
            >
              {showDetails ? 'Hide details' : 'Show details'}
              <ChevronDown size={15} className={cn('transition-transform duration-200', showDetails && 'rotate-180')} aria-hidden />
            </button>
          </div>
        </div>

        {showDetails && (
          <dl className="animate-fade-in mx-auto mt-4 grid max-w-xl gap-1 rounded-[20px] border border-white/[0.14] bg-white/[0.09] p-3 text-left backdrop-blur-md sm:grid-cols-2 lg:mx-0">
            <Detail icon={<Mail size={15} />} label={t('Email')} value={user.email} />
            {user.phone && <Detail icon={<Phone size={15} />} label={t('Phone')} value={formatPhone(user.phone)} />}
            {user.staffId && <Detail icon={<BadgeCheck size={15} />} label={t('Staff ID')} value={user.staffId} mono />}
            <Detail icon={<Clock3 size={15} />} label={t('Last signed in')} value={formatDateTime(user.lastLoginAt)} />
          </dl>
        )}
      </PagePanel>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="space-y-6">
          <Group title={t('Account')}>
            <FoldRow
              icon={<UserRound size={19} />}
              title={t('Personal details')}
              open={fold === 'details'}
              onToggle={() => toggle('details')}
            >
              <form onSubmit={save}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('Title')}>
                    <Input name="title" defaultValue={user.title ?? ''} placeholder={t('Mr.')} />
                  </Field>
                  <Field label={t('Phone number')}>
                    <Input name="phone" type="tel" defaultValue={user.phone ?? ''} placeholder="0803 000 0000" />
                  </Field>
                  <Field label={t('First name')} required>
                    <Input name="firstName" defaultValue={user.firstName} required />
                  </Field>
                  <Field label={t('Surname')} required>
                    <Input name="lastName" defaultValue={user.lastName} required />
                  </Field>
                  <Field label={t('Email address')} className="sm:col-span-2">
                    <Input defaultValue={user.email} disabled />
                  </Field>
                  {user.role === 'pg' && (
                    <>
                      <Field label={t('Home address')} className="sm:col-span-2">
                        <Input name="address" defaultValue={user.address ?? ''} />
                      </Field>
                      <Field label={t('Occupation')} className="sm:col-span-2">
                        <Input name="occupation" defaultValue={user.occupation ?? ''} placeholder={t('Civil Engineer')} />
                      </Field>
                    </>
                  )}
                  {(user.role === 'teacher' || user.role === 'admin' || user.role === 'superadmin') && (
                    <Field label={t('Qualification')} className="sm:col-span-2">
                      <Input
                        name="qualification"
                        defaultValue={user.qualification ?? ''}
                        placeholder={t('B.Ed Mathematics, M.Sc Mathematics')}
                      />
                    </Field>
                  )}
                </div>
                <div className="mt-5 flex justify-end">
                  <Button type="submit" loading={saving} icon={<Save size={16} />}>
                    {t('Save changes')}
                  </Button>
                </div>
              </form>
            </FoldRow>

            <FoldRow
              icon={<KeyRound size={19} />}
              title={t('Password')}
              open={fold === 'password'}
              onToggle={() => toggle('password')}
            >
              <p className="text-[13.5px] text-secondary">
                {t('Reset link goes to')} <span className="font-semibold text-primary">{user.email}</span>
              </p>
              <Button className="mt-4" variant="outline" onClick={sendReset} loading={resetting} icon={<KeyRound size={15} />}>
                {t('Send reset link')}
              </Button>
            </FoldRow>
          </Group>

          <Group title={t('Notifications')}>
            <div className="flex items-center gap-4 px-4 py-3">
              <Plate>
                <Bell size={19} />
              </Plate>
              <div className="min-w-0 flex-1">
                <Switch checked={emailAlerts} onChange={setEmailAlerts} label={t('Email me about results and announcements')} />
              </div>
            </div>
          </Group>
        </div>

        <div className="space-y-6">
          <Group title={t('General')}>
            <button type="button" onClick={openHomeChooser} className={ROW}>
              <Plate>
                <PanelsTopLeft size={19} />
              </Plate>
              <span className="min-w-0 flex-1 text-[15.5px] font-medium text-primary">{t('Home screen')}</span>
              <span className="text-[14px] font-semibold text-brand-700 dark:text-brand-400">{homeScreen.name}</span>
              <RoundChevron />
            </button>
          </Group>

          <Group title={t('Appearance')}>
            <div className="space-y-4 p-4">
              <PersonalColourPicker />
              <ThemeToggle full />
              <LangToggle full label className="pt-1" />
            </div>
          </Group>

          {/* Last, and red, because it is the one row that ends something. */}
          <Group>
            <button type="button" onClick={() => void handleSignOut()} className={ROW}>
              <Plate danger>
                <LogOut size={19} />
              </Plate>
              <span className="min-w-0 flex-1 text-[15.5px] font-medium text-[#b3261e]">{t('Sign out')}</span>
            </button>
          </Group>
        </div>
      </div>
    </>
  );
}
