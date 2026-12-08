/**
 * Your profile.
 *
 * What you can change about yourself, and what only an administrator can.
 * Showing the second group as read-only rather than hiding it is deliberate: "I
 * am on the wrong price tier" needs somebody to be able to see what tier they
 * are on before they can say so.
 */

import { cn } from '@/lib/cn';
import { getAppIcon, setAppIcon, type AppIcon } from '@/lib/appIcon';
import { useSelfPhoto } from '@/lib/selfPhoto';
import { useRef, useState } from 'react';
import {
  Camera,
  KeyRound,
  LayoutGrid,
  Languages,
  Lock,
  LockOpen,
  Monitor,
  Moon,
  Palette,
  Sun,
  Timer,
  Trash2,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useShell } from '@/components/layout/ShellContext';
import {
  Avatar,
  Badge,
  Button,
  Hint,
  Select,
  SettingsCard,
  SettingsRow,
  Spinner,
  useToast,
} from '@/components/ui';
import { PinSetup } from '@/components/lock/PinSetup';
import { useLock } from '@/components/lock/useLock';
import { DEFAULT_MINUTES, LOCK_CHOICES, setLockMinutes } from '@/lib/pinLock';
import { getStoredTheme, setStoredTheme, type ThemeChoice } from '@/lib/theme';
import { LANGS, getLang, setLang, type Lang } from '@/lib/i18n';
import { AccentPicker } from '@/components/AccentPicker';
import { useAuth } from '@/context/AuthContext';
import { useOptionalOrg } from '@/context/OrgContext';
import { updateProfile } from '@/lib/db';
import { cloudinaryConfigured, deleteImages, imageUrl, shrinkImage, uploadImage } from '@/lib/cloudinary';
import { refreshCardPhoto } from '@/lib/idCards';
import { useBrand } from '@/lib/brand';
import { fullName, partnerScope } from '@/lib/roles';
import { formatDate } from '@/lib/format';
import { ROLE_LABEL, TIER_LABEL } from '@/types';
import { OrgPlanBadge, PlanPill } from '@/components/brand/PlanBadge';
import { PhotoViewer } from '@/components/PhotoViewer';
import { useEntitlements } from '@/lib/plans';

export default function ProfilePage() {
  const { user, resetPassword } = useAuth();
  const photo = useSelfPhoto(user);
  const [appIcon, setAppIconState] = useState<AppIcon>(() => getAppIcon());
  /* Optional, because this screen is also the platform console's profile, and
     that shell mounts no OrgProvider. See `useOptionalOrg`. */
  const org = useOptionalOrg();
  const brand = useBrand();
  const toast = useToast();
  const { openHomeChooser } = useShell();
  const { plan } = useEntitlements();

  const [uploading, setUploading] = useState(false);
  const [viewing, setViewing] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState<ThemeChoice>(() => getStoredTheme());
  const [settingPin, setSettingPin] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const lock = useLock(user?.id);

  if (!user) return null;

  const distributor =
    user.role === 'distributor' && user.distributorId ? org?.distributorById(user.distributorId) : undefined;
  const managed = user.role === 'sales_rep' ? (partnerScope(user) ?? []).length : 0;

  /* Tap the picture: choose a photo, it is shrunk, uploaded and saved at once. */
  const changePhoto = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage(await shrinkImage(file, 640), 'avatar');
      const before = user.photoURL;
      await updateProfile(user.id, { photoURL: url });
      await refreshCardPhoto(user.id, url);
      deleteImages([before], [url]);
      toast.success('Picture updated');
    } catch (err) {
      toast.error('Picture not updated', err instanceof Error ? err.message : undefined);
    } finally {
      setUploading(false);
      if (photoInput.current) photoInput.current.value = '';
    }
  };

  const removePhoto = async () => {
    setUploading(true);
    try {
      const before = user.photoURL;
      await updateProfile(user.id, { photoURL: '' });
      await refreshCardPhoto(user.id, '');
      deleteImages([before]);
      toast.success('Picture removed');
    } catch (err) {
      toast.error('Not removed', err instanceof Error ? err.message : undefined);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <PageHeader title="Profile" />

      {/*
        Two columns on a computer, ending on one line: each column is a stack
        and its last card stretches to meet the other column's bottom (the
        Contoric pattern: no ragged ends, no gap under one side). Signing out
        lives in the menu, not at the foot of this page.
      */}
      <div className="grid gap-5 lg:grid-cols-2 lg:items-stretch">
        <div className="flex flex-col gap-5">
        <section className="rounded-[22px] border border-hairline surface-card p-5 shadow-card">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              {/* The picture opens it larger; only the camera changes it. */}
              <button
                type="button"
                disabled={!user.photoURL}
                onClick={() => setViewing(true)}
                aria-label="View your picture"
                title={user.photoURL ? 'View your picture' : undefined}
                className="block rounded-full enabled:cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <Avatar
                  name={`${user.firstName} ${user.lastName}`}
                  src={photo}
                  size="lg"
                />
              </button>
              <button
                type="button"
                disabled={uploading || !cloudinaryConfigured}
                onClick={() => photoInput.current?.click()}
                aria-label="Change your picture"
                title={cloudinaryConfigured ? 'Change your picture' : 'Picture uploads are not set up on this deployment'}
                className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--surface-card)] bg-brand-600 text-white shadow-sm transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-60"
              >
                {uploading ? <Spinner size={13} /> : <Camera size={14} aria-hidden />}
              </button>
              {viewing && user.photoURL && (
                <PhotoViewer
                  src={imageUrl(user.photoURL, { width: 960 })}
                  alt={`${user.firstName} ${user.lastName}`}
                  onClose={() => setViewing(false)}
                />
              )}
              <input
                ref={photoInput}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void changePhoto(e.target.files?.[0])}
              />
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-title font-semibold text-primary">
                <span className="truncate">{fullName(user)}</span>
                <OrgPlanBadge size={19} />
              </p>
              <p className="truncate text-label text-muted">{user.email}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge tone="brand">{ROLE_LABEL[user.role]}</Badge>
                {distributor && <Badge tone="neutral">{distributor.company}</Badge>}
                {user.photoURL && (
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => void removePhoto()}
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption font-medium text-muted transition-colors hover:text-primary"
                  >
                    <Trash2 size={12} aria-hidden /> Remove picture
                  </button>
                )}
                {managed > 0 && (
                  <Badge tone="neutral">
                    {managed === 1 ? '1 distributor' : `${managed} distributors`}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/*
            Read only. Name, employee code and phone are set by an administrator
            and locked to the person (firestore.rules): the audit log names who
            did what by these, so nobody may rename themselves.
          */}
          <dl className="mt-4 border-t border-hairline">
            <Row label="Name" value={fullName(user)} />
            {user.role !== 'distributor' && <Row label="Employee code" value={user.employeeCode || 'Not set'} />}
            {user.position && <Row label="Position" value={user.position} />}
            <Row label="Phone" value={user.phone || 'Not set'} />
            {user.location && <Row label="Location" value={user.location} />}
          </dl>

        </section>

        <SettingsCard
          title="Security"
          description="Your password signs you in. Your PIN keeps the app locked when you step away."
        >
          <SettingsRow
            icon={lock.set ? Lock : LockOpen}
            art="security-pin"
            tone="purple"
            label="Personal PIN"
            hint={
              lock.set
                ? 'Six digits, asked for after the app sits idle or your screen locks.'
                : 'Not set. Add a second lock on top of your password.'
            }
            right={
              <Button size="sm" variant={lock.set ? 'outline' : 'primary'} onClick={() => setSettingPin(true)}>
                {lock.set ? 'Change' : 'Set up'}
              </Button>
            }
          />
          {lock.set && (
            <SettingsRow
              icon={Timer}
              art="security-timer"
              tone="orange"
              label="Lock after"
              hint="Idle this long, and AfterBI asks for your PIN."
              right={
                <Select
                  aria-label="Lock after"
                  className="w-36"
                  value={String(lock.local.minutes ?? DEFAULT_MINUTES)}
                  disabled={pinBusy}
                  onChange={async (e) => {
                    setPinBusy(true);
                    try {
                      await setLockMinutes(user.id, Number(e.target.value));
                    } catch (err) {
                      toast.error('Not changed', err instanceof Error ? err.message : undefined);
                    } finally {
                      setPinBusy(false);
                    }
                  }}
                >
                  {LOCK_CHOICES.map((m) => (
                    <option key={m} value={String(m)}>
                      {m === 60 ? '1 hour' : `${m} minutes`}
                    </option>
                  ))}
                </Select>
              }
            />
          )}
          <SettingsRow
            icon={KeyRound}
            art="security-password"
            tone="blue"
            label="Password"
            hint="We email you a link to choose a new one."
            right={
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await resetPassword(user.email);
                    toast.success('Check your email', `A link to change your password was sent to ${user.email}.`);
                  } catch (err) {
                    toast.error('Not sent', err instanceof Error ? err.message : undefined);
                  }
                }}
              >
                Change
              </Button>
            }
          />
        </SettingsCard>

        <SettingsCard className="lg:flex-1" title="Appearance" description="How AfterBI looks on this device.">
          {(
            [
              { value: 'system', label: 'Automatic', hint: 'Follows your device', icon: Monitor, tone: 'sky' },
              { value: 'light', label: 'Light', hint: 'Bright white cards', icon: Sun, tone: 'gold' },
              { value: 'dark', label: 'Dark', hint: 'Easy on the eyes at night', icon: Moon, tone: 'purple' },
            ] as const
          ).map((option) => (
            <SettingsRow
              key={option.value}
              icon={option.icon}
              art={`theme-${option.value}`}
              tone={option.tone}
              label={option.label}
              hint={option.hint}
              selected={theme === option.value}
              onClick={() => {
                setStoredTheme(option.value);
                setTheme(option.value);
              }}
            />
          ))}
        </SettingsCard>
        </div>
        <div className="flex flex-col gap-5">
        <SettingsCard
          title="App icon"
          description="The round badge on your home screen or desktop, black or blue. Remove the app and add it again to see a new choice."
        >
          <div className="grid grid-cols-2 gap-3 py-3">
            {(
              [
                { value: 'white', label: 'Black' },
                { value: 'blue', label: 'Blue' },
              ] as const
            ).map((option) => {
              const on = appIcon === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setAppIcon(option.value);
                    setAppIconState(option.value);
                    toast.success(`${option.label} icon chosen`, 'Remove AfterBI from your home screen and add it again to see it.');
                  }}
                  className={cn(
                    'flex flex-col items-center gap-2.5 rounded-2xl border p-3 transition-colors',
                    on ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-hairline hover:bg-[var(--surface-sunken)]',
                  )}
                >
                  <img src={`/appicon/${option.value}-192.png`} alt="" width={64} height={64} className="h-16 w-16 rounded-[18px] shadow-card ring-1 ring-black/5" />
                  <span className={cn('text-label font-semibold', on ? 'text-brand-800 dark:text-brand-200' : 'text-primary')}>{option.label}</span>
                </button>
              );
            })}
          </div>
        </SettingsCard>

        <SettingsCard title="Personalise">
          <SettingsRow
            icon={Palette}
            art="colour"
            tone="pink"
            label="Colour"
            below={<AccentPicker />}
          />
          <SettingsRow
            icon={Languages}
            art="language"
            tone="teal"
            label="Language"
            right={
              <Select
                aria-label="Language"
                className="w-36"
                value={getLang()}
                onChange={(e) => {
                  const next = e.target.value as Lang;
                  if (next !== getLang()) setLang(next);
                }}
              >
                {LANGS.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </Select>
            }
          />
          <SettingsRow
            icon={LayoutGrid}
            art="home-screen"
            tone="green"
            label="Home screen"
            right={
              <Button variant="outline" size="sm" onClick={openHomeChooser}>
                Change
              </Button>
            }
          />
        </SettingsCard>

        <SettingsCard
          className="lg:flex-1"
          title="Your account"
          aside={
            <Hint label="About these details">
              Set by your administrator. If any of this is wrong, ask them to change it. It decides what you can see.
            </Hint>
          }
        >
          <dl className="py-2">
            <Row label="Organisation" value={brand.name} />
            {plan && (
              <div className="flex items-center justify-between gap-4 border-b border-hairline py-3">
                <dt className="text-label text-muted">Plan</dt>
                <dd>
                  <PlanPill plan={plan} />
                </dd>
              </div>
            )}
            <Row label="Role" value={ROLE_LABEL[user.role]} />
            {distributor && (
              <>
                <Row label="Account" value={distributor.company} />
                <Row label="Price tier" value={`${distributor.category} (${TIER_LABEL[distributor.category]})`} />
              </>
            )}
            <Row label="Account created" value={formatDate(user.createdAt)} />
          </dl>
        </SettingsCard>
        </div>
      </div>

      <PinSetup
        open={settingPin}
        uid={user.id}
        minutes={lock.local.minutes}
        changing={lock.set}
        onClose={() => setSettingPin(false)}
      />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-hairline py-3 last:border-0">
      <dt className="text-label text-muted">{label}</dt>
      <dd className="text-label font-semibold text-primary">{value}</dd>
    </div>
  );
}
