/**
 * The front door's first question: School mode or Game mode.
 *
 * It opens once per visit (per browser tab session) on the home page and on
 * sign in, then sends the visitor to the right sign in or create account:
 *
 *   School mode   sign in  -> /login            (app.getschool.app)
 *                 create   -> /create          (getschool.app, Create your school)
 *   Game mode     sign in  -> /login            (game.getschool.app)
 *                 create   -> /create          (game.getschool.app)
 *
 * On localhost and Vercel previews there is one address, and the game sits
 * under /game (/game/login, /game/create).
 *
 * The choice rides in the address as ?mode=school or ?mode=game, so the page
 * it lands on (even on the other address) does not ask again.
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, LogIn, Sprout, UserPlus, X, type LucideIcon } from 'lucide-react';
import { Art } from '@/components/marketing/art';
import { Lockup } from '@/components/brand/Lockup';
import { appUrl, gameUrl, onAppHost, onGameHost, onSiteHost, siteUrl, split } from '@/lib/hosts';
import { localePath } from '@/lib/i18n/locale';
import { useLang, useT } from '@/lib/i18n';
import { cn } from '@/lib/cn';

export type Mode = 'school' | 'game';
const KEY = 'getschool.mode.picked';

/** True when this visit has not chosen yet (and the address does not say). */
export function shouldAskMode(): boolean {
  if (typeof window === 'undefined') return false;
  const said = new URLSearchParams(window.location.search).get('mode');
  if (said === 'school' || said === 'game') {
    remember(said);
    return false;
  }
  try {
    return !sessionStorage.getItem(KEY);
  } catch {
    return true;
  }
}

function remember(mode: Mode | 'closed') {
  try {
    sessionStorage.setItem(KEY, mode);
  } catch {
    /* storage blocked: it simply asks again next time */
  }
}

/** Go to a path on the right address (app or website), keeping the language. */
export function useGoTo() {
  const navigate = useNavigate();
  const { lang } = useLang();
  /* `path` is in that address's own terms: the game's sign in is '/login' on game.getschool.app. */
  return (path: string, where: 'app' | 'site' | 'game') => {
    if (split()) {
      const onRight = where === 'app' ? onAppHost() : where === 'game' ? onGameHost() : onSiteHost();
      if (!onRight) {
        const full = localePath(lang, path);
        window.location.assign(where === 'app' ? appUrl(full) : where === 'game' ? gameUrl(full) : siteUrl(full));
        return;
      }
      navigate(path);
      return;
    }
    navigate(where === 'game' ? `/game${path}` : path);
  };
}

const MODES: { id: Mode; title: string; line: string; art: string; petal: 'bloom' | 'pinwheel' }[] = [
  {
    id: 'school',
    title: 'School mode',
    line: 'Run your school: results, registers, report cards, fees and parents.',
    art: '/art/school-campus.svg',
    petal: 'bloom',
  },
  {
    id: 'game',
    title: 'Game mode',
    line: 'Learn business by running one. Start with a farm and earn a certificate.',
    art: '/art/business-launch.svg',
    petal: 'pinwheel',
  },
];

export function ModePicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const go = useGoTo();
  const [mode, setMode] = useState<Mode | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(null);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', key);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener('keydown', key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  function close() {
    remember('closed');
    onClose();
  }

  function pick(next: Mode, action: 'signin' | 'create') {
    remember(next);
    onClose();
    if (next === 'school') {
      if (action === 'signin') go('/login?mode=school', 'app');
      else go('/create?mode=school', 'site');
    } else {
      go(action === 'signin' ? '/login?mode=game' : '/create?mode=game', 'game');
    }
  }

  const chosen = MODES.find((m) => m.id === mode);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('Choose a mode')}
      className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center"
    >
      <button
        type="button"
        aria-label={t('Close')}
        onClick={close}
        className="absolute inset-0 animate-fade-in bg-[#161618]/55 backdrop-blur-[6px]"
      />

      <div className="relative max-h-[94dvh] w-full max-w-[44rem] animate-fade-up overflow-y-auto overflow-x-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]">
        {/* The site's own artworks, turning slowly behind the question. */}
        <Art name="bloom" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 opacity-[0.12]" />
        <Art name="daisy" shift={2} className="pointer-events-none absolute -bottom-14 -left-12 h-44 w-44 opacity-[0.1]" />

        <div className="relative flex items-center justify-between px-6 pt-5 sm:px-8 sm:pt-7">
          {chosen ? (
            <button
              type="button"
              onClick={() => setMode(null)}
              className="tap inline-flex h-10 items-center gap-2 rounded-xl px-2 text-[14px] font-bold text-[#161618]/70 hover:text-[#161618]"
            >
              <ArrowLeft size={18} aria-hidden /> {t('Back')}
            </button>
          ) : (
            <Lockup height={28} className="text-[#161618]" />
          )}
          <button
            type="button"
            onClick={close}
            aria-label={t('Close')}
            className="tap flex h-10 w-10 items-center justify-center rounded-xl text-[#161618]/60 hover:bg-[#f3f4f6] hover:text-[#161618]"
          >
            <X size={20} aria-hidden />
          </button>
        </div>

        {!chosen ? (
          <div className="relative px-6 pb-7 pt-4 sm:px-8 sm:pb-9">
            <h2 className="font-display text-[1.8rem] font-extrabold leading-[1.1] tracking-[-0.025em] text-[#161618] sm:text-[2.1rem]">
              {t('How will you use GetSchool?')}
            </h2>
            <p className="mt-2 text-[15px] text-[#161618]/65">{t('Choose a mode. You can switch at any time.')}</p>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {MODES.map((m, i) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  style={{ animationDelay: `${120 + i * 90}ms` }}
                  className="group relative isolate flex animate-fade-up flex-col overflow-hidden rounded-[22px] bg-[#f3f4f6] p-5 text-left ring-1 ring-black/5 transition-all duration-300 hover:-translate-y-1 hover:bg-[#161618] hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                >
                  <Art
                    name={m.petal}
                    shift={i * 2}
                    className="pointer-events-none absolute -right-8 -top-8 -z-10 h-32 w-32 opacity-25 transition-opacity duration-300 group-hover:opacity-60"
                  />
                  <img src={m.art} alt="" aria-hidden className="h-20 w-20 sm:h-28 sm:w-28 transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-3" />
                  <span className="mt-4 font-display text-[1.25rem] font-extrabold text-[#161618] transition-colors group-hover:text-white">
                    {t(m.title)}
                  </span>
                  <span className="mt-1 text-[14px] leading-relaxed text-[#161618]/65 transition-colors group-hover:text-white/70">
                    {t(m.line)}
                  </span>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-bold text-brand-600 transition-colors group-hover:text-white">
                    {t('Continue')} <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-1" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div key={chosen.id} className="relative animate-fade-up px-6 pb-7 pt-4 sm:px-8 sm:pb-9">
            <div className="flex items-center gap-4">
              <img src={chosen.art} alt="" aria-hidden className="h-20 w-20 shrink-0" />
              <div>
                <p className="inline-flex items-center gap-2 rounded-full bg-[#f3f4f6] px-3 py-1 text-[12.5px] font-semibold text-[#161618]/75">
                  {chosen.id === 'game' ? <Sprout size={14} aria-hidden /> : <span className="h-2 w-2 rounded-full bg-brand-600" aria-hidden />}
                  {t(chosen.title)}
                </p>
                <h2 className="mt-2 font-display text-[1.6rem] font-extrabold leading-[1.1] tracking-[-0.025em] text-[#161618] sm:text-[1.9rem]">
                  {chosen.id === 'school' ? t('Sign in to your school, or create one.') : t('Sign in to play, or create an account.')}
                </h2>
              </div>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <Choice
                icon={LogIn}
                label={t('Sign in')}
                hint={chosen.id === 'school' ? t('I already have a school account') : t('I already have a game account')}
                onClick={() => pick(chosen.id, 'signin')}
                delay={80}
                dark
              />
              <Choice
                icon={UserPlus}
                label={chosen.id === 'school' ? t('Create your school') : t('Create account')}
                hint={chosen.id === 'school' ? t('Four questions, then we call you') : t('Free to start, in a minute')}
                onClick={() => pick(chosen.id, 'create')}
                delay={160}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Choice({
  icon: Icon,
  label,
  hint,
  onClick,
  delay,
  dark,
}: {
  icon: LucideIcon;
  label: string;
  hint: string;
  onClick: () => void;
  delay: number;
  dark?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ animationDelay: `${delay}ms` }}
      className={cn(
        'tap group flex animate-fade-up items-center gap-4 rounded-[18px] p-4 text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600',
        dark ? 'bg-[#161618] text-white' : 'bg-[#f3f4f6] text-[#161618] ring-1 ring-black/5',
      )}
    >
      <span
        className={cn(
          'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl',
          dark ? 'bg-brand-600 text-white' : 'bg-white text-[#161618]',
        )}
      >
        <Icon size={20} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-extrabold">{label}</span>
        <span className={cn('block text-[13px]', dark ? 'text-white/65' : 'text-[#161618]/60')}>{hint}</span>
      </span>
      <ArrowRight size={18} aria-hidden className="shrink-0 transition-transform group-hover:translate-x-1" />
    </button>
  );
}
