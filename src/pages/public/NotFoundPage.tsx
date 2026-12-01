import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { useAuth, HOME_FOR_ROLE } from '@/context/AuthContext';
import { useBootDone } from '@/lib/boot';
import { useT } from '@/lib/i18n';

/**
 * A wrong address.
 *
 * Two versions of the same page, because the two situations are different.
 * Inside the portal the shell is already drawn — the header, the bar, the rail
 * — so this is just the content region, and the way out is home. Outside it,
 * there is nothing on screen at all, so it draws its own.
 */
export default function NotFoundPage({ inPortal = false }: { inPortal?: boolean }) {
  useBootDone();
  const { user } = useAuth();
  const navigate = useNavigate();
  const t = useT();

  const home = user ? HOME_FOR_ROLE[user.role] : '/login';

  const body = (
    <div className="mx-auto max-w-sm py-16 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full surface-sunken text-muted">
        <Compass size={22} aria-hidden />
      </span>
      <h1 className="mt-4 text-[20px] font-bold text-primary">{t('There is nothing here')}</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-secondary">
        {t('That address does not match anything in GetSchool. It may have been renamed, or the link may be from an older version.')}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-[14px] font-semibold text-secondary transition-colors hover:bg-[var(--surface-sunken)] hover:text-primary"
        >
          <ArrowLeft size={15} aria-hidden />
          {t('Go back')}
        </button>
        <Link
          to={home}
          className="inline-flex h-11 items-center rounded-xl bg-brand-600 px-4 text-[14px] font-semibold text-white transition-colors hover:bg-brand-700 dark:bg-brand-500 dark:hover:bg-brand-400"
        >
          {user ? t('Home') : t('Sign in')}
        </Link>
      </div>
    </div>
  );

  if (inPortal) return body;

  return (
    <div className="flex min-h-dvh items-center justify-center surface-page px-4">
      <Seo title={t('Not found')} description={t('That page does not exist.')} path="/404" noindex />
      {body}
    </div>
  );
}
