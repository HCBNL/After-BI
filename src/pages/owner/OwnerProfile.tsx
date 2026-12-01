/**
 * The platform owner's own account.
 *
 * WHY THIS DID NOT EXIST
 *
 * Because the owner portal was one screen, and a profile is not a platform
 * function. The consequence was that the person who owns the whole thing was
 * the only person on it who could not change their own photograph — the
 * initials in the corner of every screen were the only face the account had.
 *
 * It is deliberately not `SharedProfile`. That screen is school-scoped: it
 * reads the term, the class list and the school's crest through `useSchool`,
 * and the owner belongs to no school and is refused every one of those
 * collections by `firestore.rules`. Rendering it here would throw before it
 * drew anything. So this is the same four fields with none of the school.
 *
 * WHAT IT DOES NOT DO
 *
 * Change the email address. That is the sign-in itself, it needs a fresh
 * password to re-authenticate, and getting it wrong locks the owner out of the
 * platform with no administrator above them to let them back in. Firebase's
 * console is the right place for that, once, deliberately.
 */

import { useT } from '@/lib/i18n';
import { useState, type FormEvent } from 'react';
import { KeyRound, Palette, Save } from 'lucide-react';
import { PersonalColourPicker } from '@/components/ColourPicker';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LangToggle } from '@/components/LangToggle';
import { AvatarUpload } from '@/components/AvatarUpload';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Button, Card, Field, Input, useToast,
  HintFooter,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { requireAuth } from '@/lib/firebase';

export default function OwnerProfile() {
  const t = useT();
  const { user, patchProfile } = useAuth();
  const toast = useToast();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  if (!user) return null;

  /**
   * The photograph saves the moment it is chosen, not on Save.
   *
   * It is already uploaded by then — `AvatarUpload` posts to Cloudinary before
   * it calls back — so holding the URL in a draft would mean a file on the
   * account and nothing pointing at it if the tab were closed.
   */
  const savePhoto = async (photoURL: string) => {
    await patchProfile({ photoURL });
  };

  const saveDetails = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await patchProfile({
        title: String(form.get('title') ?? '').trim(),
        firstName: String(form.get('firstName') ?? '').trim(),
        lastName: String(form.get('lastName') ?? '').trim(),
        phone: String(form.get('phone') ?? '').trim(),
      });
      toast.success(t('Saved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that.');
    } finally {
      setBusy(false);
    }
  };

  /**
   * Changing the password, with the current one typed in.
   *
   * Firebase requires a recent sign-in for this and refuses it otherwise with
   * `auth/requires-recent-login`, which is unreadable. Re-authenticating with
   * the old password first turns that into the ordinary thing every other app
   * does, and it is the right check anyway on an account that can delete a
   * school.
   */
  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const current = String(data.get('current') ?? '');
    const next = String(data.get('next') ?? '');

    if (next.length < 8) return setPwError('Use at least eight characters.');

    setPwBusy(true);
    setPwError(null);
    try {
      const { EmailAuthProvider, reauthenticateWithCredential, updatePassword } = await import(
        'firebase/auth'
      );
      const account = requireAuth().currentUser;
      if (!account?.email) throw new Error('You are signed out. Sign in again and retry.');

      await reauthenticateWithCredential(account, EmailAuthProvider.credential(account.email, current));
      await updatePassword(account, next);
      form.reset();
      toast.success(t('Password changed'), t('Use the new one next time you sign in.'));
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      setPwError(
        code.includes('wrong-password') || code.includes('invalid-credential')
          ? 'That is not your current password.'
          : code.includes('weak-password')
            ? 'That password is too easy to guess. Try a longer one.'
            : 'Could not change it. Check the connection and try again.',
      );
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <>
      <PageHeader title={t('Your account')} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="space-y-5">
          <Card>
            <h2 className="text-[16px] font-bold text-primary">{t('You')}</h2>
            <HintFooter>
              {t('The photograph shows in the corner of every screen and saves as soon as you choose it.')}
            </HintFooter>

            <div className="mt-5">
              <AvatarUpload
                name={`${user.firstName} ${user.lastName}`}
                value={user.photoURL}
                onChange={(url) => savePhoto(url)}
                size={104}
              />
            </div>

            <form onSubmit={saveDetails} className="mt-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-[7rem_1fr]">
                <Field label={t('Title')}>
                  <Input name="title" defaultValue={user.title ?? ''} placeholder={t('Mr.')} maxLength={12} />
                </Field>
                <Field label={t('First name')} required>
                  <Input name="firstName" defaultValue={user.firstName} required maxLength={60} />
                </Field>
              </div>
              <Field label={t('Surname')} required>
                <Input name="lastName" defaultValue={user.lastName} required maxLength={60} />
              </Field>
              <Field label={t('Phone')} hint={t('Only you see this.')}>
                <Input name="phone" type="tel" defaultValue={user.phone ?? ''} maxLength={40} />
              </Field>

              {error && <Alert tone="critical" title={t('Could not save')}>{error}</Alert>}

              <Button type="submit" loading={busy} icon={<Save size={16} />}>
                {t('Save')}
              </Button>
            </form>
          </Card>
        </div>

        <div className="space-y-5 lg:sticky lg:top-20">
        <Card>
          <h2 className="flex items-center gap-2 text-[16px] font-bold text-primary">
            <Palette size={16} className="text-brand-700 dark:text-brand-400" aria-hidden />
            {t('Appearance')}
          </h2>
          <HintFooter>{t('The colour of your screens and light or dark. Only you see it, on every device you sign in on.')}</HintFooter>
          <div className="mt-4 space-y-3">
            <PersonalColourPicker />
            <ThemeToggle full />
            <LangToggle full label className="pt-1" />
          </div>
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 text-[16px] font-bold text-primary">
            <KeyRound size={16} className="text-brand-700 dark:text-brand-400" aria-hidden />
            {t('Password')}
          </h2>
          <HintFooter>
            {user.role === 'owner'
              ? 'This account can create and remove schools. It is worth a password nothing else uses.'
              : 'Use a password nothing else uses, and keep it to yourself.'}
          </HintFooter>

          <form onSubmit={changePassword} className="mt-5 space-y-4">
            <Field label={t('Your current password')} required>
              <Input name="current" type="password" required autoComplete="current-password" />
            </Field>
            <Field label={t('New password')} required hint={t('Eight characters at least.')}>
              <Input name="next" type="password" required autoComplete="new-password" minLength={8} />
            </Field>

            {pwError && <Alert tone="critical" title={t('Not changed')}>{pwError}</Alert>}

            <Button type="submit" variant="outline" full loading={pwBusy}>
              {t('Change it')}
            </Button>
          </form>

          <HintFooter>
            {user.role === 'owner'
              ? 'Your email address is what you sign in with, and there is no administrator above this account to let you back in if it goes wrong. Change it in the Firebase console.'
              : 'Your email address is what you sign in with. Forgotten your password? The office can send you a reset link.'}
          </HintFooter>
        </Card>
        </div>
      </div>
    </>
  );
}
