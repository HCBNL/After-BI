import { useState, type FormEvent } from 'react';
import { Seo } from '@/components/Seo';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, MailCheck, Send } from 'lucide-react';
import { Mark } from '@/components/brand/Mark';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LangToggle } from '@/components/LangToggle';
import { Alert, Button, Card, Field, Input } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useSchoolBrand } from '@/context/BrandContext';
import { useBootDone } from '@/lib/boot';
import { useT } from '@/lib/i18n';

export default function ForgotPasswordPage() {
  const t = useT();
  useBootDone();
  const school = useSchoolBrand();
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await resetPassword(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the reset link.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Seo title={t('Reset your password')} description={t('Send yourself a password reset link for the school portal.')} path="/forgot-password" noindex />
    <div className="flex min-h-screen flex-col surface-page">
      <div className="flex items-center justify-between p-5 sm:p-6">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted transition-colors hover:text-primary"
        >
          <ArrowLeft size={15} />
          {t('Back to sign in')}
        </Link>
        <LangToggle compact />
        <ThemeToggle compact />
      </div>

      <div className="flex flex-1 items-center justify-center px-5 pb-16">
        <div className="w-full max-w-md">
          {/*
            GetSchool's mark, not the school's crest — the same reasoning as
            the sign-in screen. Nobody is signed in here, so `settings/school`
            is unreadable and `<Crest/>` could only ever draw its placeholder
            shield, which reads as a broken image rather than as a brand.
          */}
          <Mark size={42} className="mx-auto" />

          {sent ? (
            <Card className="mt-8 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                <MailCheck size={26} />
              </span>
              <h1 className="mt-5 font-display text-xl font-bold text-primary">{t('Check your email')}</h1>
              <p className="mt-3 text-[14.5px] leading-relaxed text-secondary">
                {t('If {email} belongs to an account here, a reset link is on its way. It expires in one hour.', { email })}
              </p>
              <p className="mt-5 text-[13px] text-muted">
                {t('Nothing arrived? Check your spam folder, or call the school office on {phone}.', { phone: school.phone[0] })}
              </p>
              <Button variant="outline" className="mt-6" full onClick={() => setSent(false)}>
                {t('Try another email address')}
              </Button>
            </Card>
          ) : (
            <Card className="mt-8">
              <h1 className="font-display text-[1.6rem] font-bold leading-tight text-primary">
                {t('Reset your password')}
              </h1>
              <p className="mt-2 text-[14.5px] leading-relaxed text-secondary">
                {t('Enter the email address the school has on file and we will send you a link to set a new password.')}
              </p>

              <form onSubmit={submit} className="mt-6 space-y-4">
                {error && <Alert tone="critical">{error}</Alert>}

                <Field label={t('Email address')} required>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoFocus
                    autoComplete="email"
                    placeholder="you@example.com"
                    leading={<Mail size={16} />}
                  />
                </Field>

                <Button type="submit" size="lg" full loading={busy} icon={<Send size={16} />}>
                  {t('Send reset link')}
                </Button>
              </form>

              <p className="mt-5 text-center text-[13px] text-muted">
                {t('Remembered it?')}{' '}
                <Link to="/login" className="font-semibold text-brand-700 hover:underline dark:text-brand-400">
                  {t('Back to sign in')}
                </Link>
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
    </>
  );
}
