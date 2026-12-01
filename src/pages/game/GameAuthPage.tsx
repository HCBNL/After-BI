/**
 * Game mode's sign in and create account: game.getschool.app/login and
 * /create (or /game/login and /game/create on localhost and previews).
 *
 * Drawn exactly like the school's own sign in (LoginPage): the panel with the
 * turning artwork on a laptop, the form on the turning cubes, the language
 * and theme switches at the top. The difference you see is the colour: Game
 * mode is blue where School mode is charcoal and red (the logo's red square
 * stays red, as everywhere). The difference you do not see is the account:
 * game accounts live in the game's own sign in (see src/academy/lib/store.js),
 * so a learner and a school never share a login.
 */
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { Lockup } from '@/components/brand/Lockup';
import { Art } from '@/components/marketing/art';
import { SiteLink } from '@/components/SiteLink';
import { Seo } from '@/components/Seo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LangToggle } from '@/components/LangToggle';
import { Squares } from '@/components/home/HomeArt';
import { Alert } from '@/components/ui';
import { ModePicker } from '@/components/ModePicker';
import { cn } from '@/lib/cn';
import { useBootDone } from '@/lib/boot';
import { useT } from '@/lib/i18n';
import { PRESETS, STEPS } from '@/lib/accent';
import type { CSSProperties } from 'react';
import { LOCAL, gp, resetPassword, signIn, signUp, useApp } from '@/academy/bridge';

/* Game mode's colour: the app's own Blue preset, painted on this page only. */
const BLUE: CSSProperties = Object.fromEntries(
  STEPS.map((step, i) => [`--color-brand-${step}`, PRESETS.blue.scale[i]]),
) as CSSProperties;
const PANEL = 'linear-gradient(155deg, #1238e6 0%, #0f2fbf 38%, #0e173a 100%)';

function errorFor(t: (s: string) => string, error: unknown): string {
  const raw = String((error as { code?: string; message?: string })?.code || (error as Error)?.message || '');
  if (raw.includes('email-already')) return t('An account already uses this email. Sign in instead.');
  if (raw.includes('weak-password')) return t('Use a password of at least 8 characters.');
  if (raw.includes('invalid-email')) return t('That email address does not look right.');
  if (raw.includes('network')) return t('No connection. Check your internet and try again.');
  return t('Email or password is not correct.');
}

export default function GameAuthPage({ mode }: { mode: 'login' | 'create' }) {
  const t = useT();
  useBootDone();
  const { authUser } = useApp();
  const navigate = useNavigate();
  const creating = mode === 'create';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState(false);

  if (authUser) return <Navigate to={gp('/app')} replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNote(null);
    if (creating && password.length < 8) {
      setError(t('Use a password of at least 8 characters.'));
      return;
    }
    setBusy(true);
    try {
      if (creating) await signUp(name.trim(), email, password);
      else await signIn(email, password);
      navigate(gp('/app'), { replace: true });
    } catch (err) {
      setError(errorFor(t, err));
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    setError(null);
    setNote(null);
    if (!email) {
      setError(t('Type your email address first, then tap Forgot password.'));
      return;
    }
    try {
      await resetPassword(email);
      setNote(LOCAL ? t('Local mode: there is no email to send. Create a new account instead.') : t('We sent a link to reset your password. Check your email.'));
    } catch (err) {
      setError(errorFor(t, err));
    }
  };

  const field =
    'h-14 w-full rounded-xl border bg-[var(--surface-card)] pl-11 pr-4 text-[16px] text-primary shadow-card outline-none transition-colors placeholder:text-muted focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20';
  const year = new Date().getFullYear();

  return (
    <>
      <Seo
        title={creating ? t('Create your game account') : t('Sign in to Game mode')}
        description={t('Learn business by running one. Start with a farm and earn a certificate.')}
        path={gp(creating ? '/create' : '/login')}
        icon="/icon.svg"
        siteName="GetSchool"
        noindex
      />

      <div style={BLUE} className="relative min-h-[100dvh] surface-page lg:grid lg:grid-cols-[1.05fr_1fr]">
        {/* --------------------------------------------- laptop: the blue panel */}
        <aside className="night relative isolate hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-14">
          <div aria-hidden className="absolute inset-0 -z-20" style={{ background: PANEL }} />
          <Art name="pinwheel" className="pointer-events-none absolute -right-24 -top-24 -z-10 h-[26rem] w-[26rem] opacity-30" />
          <img src="/art/business-launch.svg" alt="" aria-hidden className="pointer-events-none absolute right-[14%] top-[26%] -z-10 h-72 w-72 drop-shadow-[0_18px_40px_rgba(0,0,0,0.35)]" />

          <SiteLink to="/" aria-label={t('Back to the GetSchool home page')} className="w-fit">
            <Lockup height={38} className="text-white" />
          </SiteLink>

          <div className="pb-10">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1.5 text-[13px] font-semibold text-white/85">
              <span className="h-2 w-2 rounded-full bg-[#60a5fa]" aria-hidden />
              {t('Game mode')}
            </p>
            <h2 className="font-display text-[3.4rem] font-extrabold leading-[1.02] tracking-[-0.025em] text-white xl:text-[3.9rem]">
              {creating ? t('Learn business by running one') : t('Welcome back')}
            </h2>
            <p className="mt-4 max-w-sm text-[16px] leading-relaxed text-white/70">
              {t('Your farm kept growing while you were away. Come and see it.')}
            </p>
          </div>
        </aside>

        {/* --------------------------------------------- the form, on the cubes */}
        <main
          className="relative isolate flex min-h-[100dvh] flex-col overflow-hidden"
          style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <Squares style={{ color: 'rgba(37, 99, 235, 0.08)' }} className="pointer-events-none absolute -right-24 -top-16 -z-10 h-[26rem] w-[26rem] rotate-[14deg] lg:h-[30rem] lg:w-[30rem]" />
          <Squares style={{ color: 'rgba(37, 99, 235, 0.08)' }} className="pointer-events-none absolute -bottom-24 -left-28 -z-10 h-[24rem] w-[24rem] -rotate-12 lg:hidden" />

          <div className="flex items-center justify-between px-5 pt-4 sm:px-8 lg:justify-end">
            <SiteLink to="/" aria-label={t('Back to the GetSchool home page')} className="lg:hidden">
              <Lockup height={30} className="text-[var(--text-primary)]" />
            </SiteLink>
            <LangToggle compact />
            <ThemeToggle compact />
          </div>

          <div className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8">
            <div className="w-full max-w-[25rem]">
              <p className="mx-auto mb-3 flex w-fit items-center gap-2 rounded-full bg-[var(--surface-card)] px-3 py-1 text-[12.5px] font-bold text-secondary shadow-card">
                <span className="h-2 w-2 rounded-full bg-brand-600" aria-hidden />
                {t('Game mode')}
              </p>
              <h1 className="text-center font-display text-[1.9rem] font-extrabold leading-[1.1] tracking-[-0.025em] text-primary sm:text-[2.1rem]">
                {creating ? t('Create your game account') : t('Sign in to Game mode')}
              </h1>
              <p className="mt-2 text-center text-[14px] text-secondary">
                {creating ? t('Already playing?') : t('New here?')}{' '}
                <Link
                  to={gp(creating ? '/login' : '/create')}
                  className="font-bold text-brand-700 hover:underline dark:text-brand-400"
                >
                  {creating ? t('Sign in') : t('Create account')}
                </Link>
              </p>

              <form onSubmit={submit} className="mt-8 space-y-4">
                {error && (
                  <Alert tone="critical" title={creating ? t('Could not create the account') : t('Could not sign in')}>
                    {error}
                  </Alert>
                )}
                {note && (
                  <Alert tone="good" title={t('Check your email')}>
                    {note}
                  </Alert>
                )}

                {creating && (
                  <div className="relative">
                    <label htmlFor="game-name" className="sr-only">
                      {t('Full name')}
                    </label>
                    <User size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
                    <input
                      id="game-name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      required
                      autoComplete="name"
                      autoFocus
                      placeholder={t('Full name')}
                      className={cn(field, 'border-hairline')}
                    />
                  </div>
                )}

                <div className="relative">
                  <label htmlFor="game-email" className="sr-only">
                    {t('Email address')}
                  </label>
                  <Mail size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    id="game-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                    autoComplete="email"
                    autoFocus={!creating}
                    placeholder={t('Email address')}
                    className={cn(field, error ? 'border-status-critical' : 'border-hairline')}
                  />
                </div>

                <div className="relative">
                  <label htmlFor="game-password" className="sr-only">
                    {t('Password')}
                  </label>
                  <Lock size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    id="game-password"
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    autoComplete={creating ? 'new-password' : 'current-password'}
                    placeholder={creating ? t('Password (at least 8 characters)') : t('Password')}
                    className={cn(field, 'pr-12', error ? 'border-status-critical' : 'border-hairline')}
                  />
                  <button
                    type="button"
                    onClick={() => setShow((value) => !value)}
                    aria-label={show ? t('Hide password') : t('Show password')}
                    className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted transition-colors hover:text-primary"
                  >
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>

                {!creating && (
                  <div className="flex justify-end">
                    <button type="button" onClick={forgot} className="text-[14px] font-bold text-brand-700 hover:underline dark:text-brand-400">
                      {t('Forgot password?')}
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="tap inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-[16px] font-bold text-white shadow-card transition-all hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60"
                >
                  {busy ? (creating ? t('Creating') : t('Signing in')) : creating ? t('Create account') : t('Sign in')}
                  {!busy && <ArrowRight size={18} aria-hidden />}
                </button>
              </form>

              <p className="mt-6 text-center text-[14px] text-secondary">
                {t('Running a school?')}{' '}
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
            </nav>
            <p className="mt-3">© {year} {t('GetSchool Technology Ltd.')}</p>
          </footer>
        </main>
      </div>

      <ModePicker open={picker} onClose={() => setPicker(false)} />
    </>
  );
}
