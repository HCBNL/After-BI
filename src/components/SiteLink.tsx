/**
 * A link to a website page. On app.getschool.app it is a plain link to
 * getschool.app (the other front door, see lib/hosts); everywhere else it is
 * an ordinary in-app link, so localhost and previews behave as before.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { siteUrl, split } from '@/lib/hosts';
import { useLang } from '@/lib/i18n';
import { localePath } from '@/lib/i18n/locale';

export function SiteLink({ to, className, children, ...rest }: { to: string; className?: string; children: ReactNode; 'aria-label'?: string; onClick?: () => void }) {
  const { lang } = useLang();
  if (split()) {
    return (
      <a href={siteUrl(localePath(lang, to))} className={className} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link to={to} className={className} {...rest}>
      {children}
    </Link>
  );
}
