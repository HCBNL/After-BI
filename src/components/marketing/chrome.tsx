/**
 * The public site's header, phone menu and footer, in the Contoric style.
 *
 * Header: white, one-ink logo, plain links, language, a dark "Create your
 * school" and an outlined "Log in". On a phone, the logo and a thick
 * three-bar menu button only. Footer: charcoal, flowing on from the closing
 * band, with dashed rules between its columns. Red appears only as the full
 * stop in the logo and on the buttons that matter.
 */
import { Lockup } from '@/components/brand/Lockup';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useBootDone } from '@/lib/boot';
import { SUPPORT_EMAIL } from '@/lib/constants';
import { HOME_LINK, NAV, SOCIAL_DEFAULTS, type SocialKey } from '@/lib/marketing';
import type { SocialLink } from '@/lib/site';
import { featureBySlug, featurePath } from '@/lib/features';
import { useT } from '@/lib/i18n';
import { LangMenu } from '@/components/LangMenu';
import { SocialIcon, socialIconFor } from './SocialIcon';
import { btn, container } from './tokens';

/** "GetSchool" with the mark as its G. */
export function SiteWordmark({ onNight, className }: { onNight?: boolean; className?: string }) {
  return <Lockup height={onNight ? 32 : 29} className={cn(onNight ? 'text-white' : 'text-[#161618]', className)} />;
}

function isActive(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader({ onCreate, onBook }: { onCreate: () => void; onBook: () => void; overlay?: boolean }) {
  const [open, setOpen] = useState(false);
  const [lifted, setLifted] = useState(false);
  useBootDone();
  const { pathname } = useLocation();
  const t = useT();

  useEffect(() => {
    const onScroll = () => setLifted(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={cn(
        'sticky inset-x-0 top-0 z-50 border-b bg-white/92 text-[#161618] backdrop-blur-xl transition-[border-color,box-shadow] duration-300',
        lifted ? 'border-black/[0.07] shadow-[0_8px_24px_-18px_rgba(0,0,0,0.35)]' : 'border-transparent',
      )}
    >
      <div className="status-bar-fill" aria-hidden />
      <div className="mx-auto grid h-16 w-full max-w-7xl grid-cols-[1fr_auto] items-center gap-3 px-4 sm:h-[4.5rem] sm:px-8 lg:grid-cols-[1fr_auto_1fr] lg:gap-8">
        <Link to="/" aria-label={t('GetSchool home')} className="justify-self-start">
          <SiteWordmark />
        </Link>

        <nav aria-label={t('Main')} className="hidden items-center gap-1 lg:flex">
          {NAV.map((item) => {
            const active = isActive(item.href, pathname);
            return (
              <Link
                key={item.href}
                to={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative rounded-md px-3.5 py-2 text-[14.5px] font-semibold transition-colors',
                  active ? 'text-[#161618]' : 'text-[#161618]/65 hover:text-[#161618]',
                )}
              >
                {t(item.label)}
                {active && <span aria-hidden className="absolute inset-x-3.5 -bottom-1 h-[2px] rounded-full bg-[#161618]" />}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 justify-self-end sm:gap-2.5">
          <span className="hidden lg:inline-flex">
            <LangMenu tone="plain" phones={false} />
          </span>
          <Link
            to="/login"
            className="tap hidden h-11 items-center justify-center whitespace-nowrap rounded-full border border-black/15 px-5 text-[14px] font-bold transition-colors hover:bg-black/[0.04] lg:inline-flex"
          >
            {t('Log in')}
          </Link>
          <button
            type="button"
            onClick={onCreate}
            className="tap hidden h-11 items-center justify-center whitespace-nowrap rounded-full bg-[#161618] px-5 text-[14px] font-bold text-white transition-colors hover:bg-black lg:inline-flex"
          >
            {t('Create your school')}
          </button>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={t('Open the menu')}
            aria-expanded={open}
            aria-haspopup="dialog"
            className="tap inline-flex flex-col items-center justify-center gap-[5px] rounded-lg hover:bg-black/[0.05] lg:hidden"
          >
            <span className="block h-[3px] w-6 rounded-full bg-current" />
            <span className="block h-[3px] w-6 rounded-full bg-current" />
            <span className="block h-[3px] w-6 rounded-full bg-current" />
          </button>
        </div>
      </div>

      {open && <MenuSheet pathname={pathname} onClose={() => setOpen(false)} onCreate={onCreate} onBook={onBook} />}
    </header>
  );
}

/* ------------------------------------------------------------- phone menu */

function MenuSheet({
  pathname,
  onClose,
  onCreate,
  onBook,
}: {
  pathname: string;
  onClose: () => void;
  onCreate: () => void;
  onBook: () => void;
}) {
  const t = useT();
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const opener = document.activeElement;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('Menu')}
      className="fixed inset-0 z-[60] flex h-[100dvh] animate-fade-in flex-col overflow-hidden overscroll-none bg-white text-[#161618] lg:hidden"
    >
      <div className="status-bar-fill" aria-hidden />
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 sm:h-[4.5rem] sm:px-8">
        <SiteWordmark />
        <div className="flex items-center gap-2">
          <LangMenu tone="plain" onNavigate={onClose} />
          <button
            type="button"
            onClick={onClose}
            autoFocus
            aria-label={t('Close')}
            className="tap inline-flex items-center justify-center rounded-full bg-black/[0.05] transition-colors hover:bg-black/10"
          >
            <X size={20} aria-hidden />
          </button>
        </div>
      </div>

      <nav aria-label={t('Main')} className="mx-auto mt-2 flex min-h-0 w-full max-w-7xl flex-1 flex-col px-4 sm:px-8">
        {[HOME_LINK, ...NAV].map((item) => {
          const active = isActive(item.href, pathname);
          return (
            <Link
              key={item.href}
              to={item.href}
              onClick={onClose}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'site-heavy flex max-h-16 min-h-0 flex-1 items-center justify-between border-b border-dashed border-black/12 text-[1.7rem] transition-colors',
                active ? 'text-[#161618]' : 'text-[#161618]/45 hover:text-[#161618]',
              )}
            >
              {t(item.label)}
              <ArrowRight size={20} aria-hidden className={active ? 'text-brand-600' : 'opacity-30'} />
            </Link>
          );
        })}
      </nav>

      <div className="pb-safe-6 mx-auto grid w-full max-w-7xl shrink-0 gap-2.5 px-4 pt-5 sm:px-8">
        <button
          type="button"
          onClick={() => {
            onClose();
            onCreate();
          }}
          className={cn(btn.red, 'rounded-full')}
        >
          {t('Create your school')}
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          <Link to="/login" onClick={onClose} className={cn(btn.line, 'rounded-full')}>
            {t('Log in')}
          </Link>
          <button
            type="button"
            onClick={() => {
              onClose();
              onBook();
            }}
            className={cn(btn.line, 'rounded-full')}
          >
            {t('Book a walkthrough')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ---------------------------------------------------------------- footer */

const FOOTER_FEATURES = [
  { slug: 'getschool-ai', label: 'GetSchool AI' },
  { slug: 'report-cards', label: 'Report cards' },
  { slug: 'attendance', label: 'Attendance' },
  { slug: 'lesson-notes', label: 'Lesson notes' },
  { slug: 'cbt-exams', label: 'CBT exams' },
  { slug: 'id-cards', label: 'ID cards' },
];

export function SiteFooter({ social }: { social: SocialLink[] }) {
  const year = new Date().getFullYear();
  const t = useT();

  const configured = new Map(social.map((link) => [link.key as SocialKey, link.href]));
  const known = new Map(SOCIAL_DEFAULTS.map((item) => [item.key, item]));
  const order: SocialKey[] = [
    ...SOCIAL_DEFAULTS.map((item) => item.key),
    ...[...configured.keys()].filter((key) => !known.has(key)),
  ];
  const channels = order.flatMap((key) => {
    const href = (configured.get(key) ?? known.get(key)?.href ?? '').trim();
    if (!/^https?:\/\//i.test(href)) return [];
    return [{ key, label: known.get(key)?.label ?? key, href }];
  });

  const features = FOOTER_FEATURES.flatMap(({ slug, label }) => {
    const page = featureBySlug(slug);
    return page ? [{ label: t(label), to: featurePath(page) }] : [];
  });

  return (
    <footer className="bg-[#1c1c1e] text-white">
      <div className={cn(container, 'pb-safe-6 pt-4 sm:pb-12')}>
        <div className="grid grid-cols-2 border-t border-dashed border-white/15 lg:grid-cols-[2fr_1fr_1fr]">
          <div className="col-span-2 border-b border-dashed border-white/15 py-10 lg:col-span-1 lg:border-b-0 lg:border-r lg:pr-10">
            <Link to="/" aria-label={t('GetSchool home')}>
              <SiteWordmark onNight />
            </Link>
            <p className="mt-4 max-w-[27rem] text-[14.5px] leading-[1.65] text-white/60">
              {t('The operating system for African schools.')} {t('One platform for academics, administration, communication and growth.')}
            </p>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="mt-4 inline-block text-[14.5px] font-semibold text-white transition-colors hover:text-white/75">
              {SUPPORT_EMAIL}
            </a>
            {channels.length > 0 && (
              <ul className="mt-6 flex flex-wrap gap-2.5" aria-label={t('GetSchool on social media')}>
                {channels.map((channel) => {
                  const icon = socialIconFor(channel.key);
                  return (
                    <li key={channel.key}>
                      <a
                        href={channel.href}
                        target="_blank"
                        rel="noreferrer noopener"
                        aria-label={channel.label}
                        title={channel.label}
                        className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] text-white/80 ring-1 ring-inset ring-white/10 transition-colors hover:bg-white/[0.14] hover:text-white"
                      >
                        {icon ? <SocialIcon name={icon} size={17} /> : channel.label.slice(0, 2)}
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <FooterColumn title={t('Features')} items={features} className="border-r border-dashed border-white/15 lg:px-10" />
          <FooterColumn
            title={t('Company')}
            className="pl-6 lg:px-10"
            items={[
              { label: t('About'), to: '/about' },
              { label: t('Pricing'), to: '/pricing' },
              { label: t('Partner programme'), to: '/partners' },
              { label: t('Blog'), to: '/blog' },
              { label: t('Book a demo'), to: '/demo' },
              { label: t('Log in'), to: '/login' },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-dashed border-white/15 pt-6">
          <p className="text-[13.5px] text-white/45">
            © {year} {t('GetSchool Technology Ltd. · RC 9844441')}
          </p>
          <LangMenu tone="night" label />
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, items, className }: { title: string; items: { label: string; to: string }[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <div className={cn('py-10', className)}>
      <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-white/45">{title}</p>
      <ul className="mt-4 space-y-2.5">
        {items.map((item) => (
          <li key={item.label}>
            <Link to={item.to} className="text-[14.5px] text-white/75 transition-colors hover:text-white">
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
