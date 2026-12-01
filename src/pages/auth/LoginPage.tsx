/**
 * `/login` — signing in.
 *
 * THE LOOK
 *
 * Laid out like a bank's own sign-in screen on a phone: the wordmark at the
 * top, the heading in the middle, two filled fields with their icons, one big
 * button, and the ways out underneath. Behind it, large and faint, the same
 * cubes as the app's home panel, the way a bank carries its pattern behind the
 * form. The four-square mark and the floating icons are gone; they were the
 * old brand, and this is the first screen of the new one after the website.
 *
 * It follows the visitor's theme, light or dark, with the switch at the top.
 * On a laptop a navy panel on the left says hello and the form sits on the
 * right, on the same cubes.
 *
 * ONE LINE UNDER THE FORM, NOT FOUR
 *
 * The fields are ones everybody understands. The only things worth offering
 * under them are the way in for somebody with no school yet, and the check for
 * somebody whose sign-in is not working.
 */

import { Lockup } from '@/components/brand/Lockup';
import { Art } from '@/components/marketing/art';
import { useState, type FormEvent } from 'react';
import { SiteLink } from '@/components/SiteLink';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LangToggle } from '@/components/LangToggle';
import { Squares } from '@/components/home/HomeArt';
import { Alert } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useBootDone } from '@/lib/boot';
import { useAuth, HOME_FOR_ROLE } from '@/context/AuthContext';
import { ModePicker, shouldAskMode } from '@/components/ModePicker';
import { useT } from '@/lib/i18n';


export default function LoginPage() {
  const t = useT();
  useBootDone();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /* School mode or Game mode: asked once per visit, unless the address already says. */
  const [picker, setPicker] = useState(shouldAskMode);

  const redirectTo = (location.state as { from?: string } | null)?.from;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);

    try {
      const profile = await signIn(email, password);
      navigate(redirectTo ?? HOME_FOR_ROLE[profile.role], { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const field =
    'h-14 w-full rounded-xl border bg-[var(--surface-card)] pl-11 pr-4 text-[16px] text-primary shadow-card outline-none transition-colors placeholder:text-muted focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20';
  const year = new Date().getFullYear();

  return (
    <>
      <Seo
        title={t('Sign in')}
        description={t('Sign in to your school portal.')}
        path="/login"
        icon="/icon.svg"
        siteName="GetSchool"
        noindex
      />

      <div className="relative min-h-[100dvh] surface-page lg:grid lg:grid-cols-[1.05fr_1fr]">
        {/* ------------------------------------------ laptop: the navy panel */}
        <aside className="night relative isolate hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-14">
          <div aria-hidden className="absolute inset-0 -z-20 bg-[#1c1c1e]" />
          <Art name="bloom" className="pointer-events-none absolute -right-24 -top-24 -z-10 h-[26rem] w-[26rem] opacity-30" />
          <img src="/art/graduation.svg" alt="" aria-hidden className="pointer-events-none absolute right-[14%] top-[26%] -z-10 h-72 w-72" />

          <SiteLink to="/" aria-label={t('Back to the GetSchool home page')} className="w-fit">
            <Lockup height={38} className="text-white" />
          </SiteLink>

          <div className="pb-10">
            <h2 className="font-display text-[3.4rem] font-extrabold leading-[1.02] tracking-[-0.025em] text-white xl:text-[3.9rem]">
              {t('Welcome back')}
            </h2>
            <p className="mt-4 max-w-sm text-[16px] leading-relaxed text-white/60">
              {t('Marks, registers and report cards, exactly where you left them.')}
            </p>
          </div>
        </aside>

        {/* --------------------------------------------- the form, on the cubes */}
        <main
          className="relative isolate flex min-h-[100dvh] flex-col overflow-hidden"
          style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <Squares className="login-cubes pointer-events-none absolute -right-24 -top-16 -z-10 h-[26rem] w-[26rem] rotate-[14deg] lg:h-[30rem] lg:w-[30rem]" />
          <Squares className="login-cubes pointer-events-none absolute -bottom-24 -left-28 -z-10 h-[24rem] w-[24rem] -rotate-12 lg:hidden" />

          <div className="flex items-center justify-between px-5 pt-4 sm:px-8 lg:justify-end">
            <SiteLink to="/" aria-label={t('Back to the GetSchool home page')} className="lg:hidden">
              <Lockup height={30} className="text-[var(--text-primary)]" />
            </SiteLink>
            <LangToggle compact />
            <ThemeToggle compact />
          </div>

          <div className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8">
            <div className="w-full max-w-[25rem]">
              <h1 className="text-center font-display text-[1.9rem] font-extrabold leading-[1.1] tracking-[-0.025em] text-primary sm:text-[2.1rem]">
                {t('Sign in to your school')}
              </h1>
              <p className="mt-2 text-center text-[14px] text-secondary">
                {t('New here?')}{' '}
                <SiteLink to="/create" className="font-bold text-brand-700 hover:underline dark:text-brand-400">
                  {t('Create your school')}
                </SiteLink>
              </p>

              <form onSubmit={submit} className="mt-8 space-y-4">
                {error && (
                  <Alert tone="critical" title={t('Could not sign in')}>
                    {error}
                  </Alert>
                )}

                <div className="relative">
                  <label htmlFor="login-email" className="sr-only">
                    {t('Email address')}
                  </label>
                  <Mail size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                    autoComplete="email"
                    autoFocus
                    placeholder={t('Email address')}
                    className={cn(field, error ? 'border-status-critical' : 'border-hairline')}
                  />
                </div>

                <div className="relative">
                  <label htmlFor="login-password" className="sr-only">
                    {t('Password')}
                  </label>
                  <Lock size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    autoComplete="current-password"
                    placeholder={t('Password')}
                    className={cn(field, 'pr-12', error ? 'border-status-critical' : 'border-hairline')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? t('Hide password') : t('Show password')}
                    className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted transition-colors hover:text-primary"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>

                <div className="flex justify-end">
                  <Link to="/forgot-password" className="text-[14px] font-bold text-brand-700 hover:underline dark:text-brand-400">
                    {t('Forgot password?')}
                  </Link>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="tap inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-[16px] font-bold text-white shadow-card transition-all hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60"
                >
                  {busy ? t('Signing in') : t('Sign in')}
                  {!busy && <ArrowRight size={18} aria-hidden />}
                </button>
              </form>

              <p className="mt-6 text-center text-[14px] text-secondary">
                {t('Can’t sign in?')}{' '}
                <Link to="/check" className="font-bold text-primary underline decoration-brand-500 decoration-2 underline-offset-4">
                  {t('Check my sign-in')}
                </Link>
              </p>
              <p className="mt-3 text-center text-[14px] text-secondary">
                {t('Here to play?')}{' '}
                <button
                  type="button"
                  onClick={() => setPicker(true)}
                  className="font-bold text-primary underline decoration-brand-500 decoration-2 underline-offset-4"
                >
                  {t('Switch mode')}
                </button>
              </p>
            </div>
          </div>

          <footer className="px-5 pb-5 text-center text-[12.5px] text-muted sm:px-8">
            <nav aria-label={t('GetSchool')} className="flex items-center justify-center gap-5 font-semibold">
              <SiteLink to="/" className="transition-colors hover:text-primary">
                {t('Home')}
              </SiteLink>
              <SiteLink to="/blog" className="transition-colors hover:text-primary">
                {t('Blog')}
              </SiteLink>
              <SiteLink to="/demo" className="transition-colors hover:text-primary">
                {t('Book a demo')}
              </SiteLink>
            </nav>
            <p className="mt-3">© {year} {t('GetSchool Technology Ltd.')}</p>
          </footer>
        </main>
      </div>

      <ModePicker open={picker} onClose={() => setPicker(false)} />
    </>
  );
}
