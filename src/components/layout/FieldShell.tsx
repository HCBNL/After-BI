/**
 * The field staff portal's frame.
 *
 * Field staff (role `agent`) are GetSchool's own people showing the product
 * to schools. They belong to no school, so nothing here reads a school: every
 * screen is built from the sample content in `src/lib/demo/data.ts`, plus
 * their own ID card and business card.
 *
 * Navy rail on a laptop, the same as the owner's. On a phone, a bar at the
 * bottom (Home, HR, CRM, Menu, Profile) and a menu sheet with everything else,
 * the colour picker and light/dark — the same shape as every other portal.
 */

import { Lockup } from '@/components/brand/Lockup';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { InlineLoader } from '@/components/brand/Loader';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  FileSignature,
  FileText,
  BriefcaseBusiness,
  Handshake,
  Home,
  Landmark,
  IdCard,
  LogOut,
  ChevronRight,
  Menu as MenuIcon,
  UserCircle2,
  UserRound,
  X,
  NotebookPen,
  ChevronLeft,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Avatar } from '@/components/ui';
import { Squares } from '@/components/home/HomeArt';
import { PersonalColourPicker } from '@/components/ColourPicker';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LangToggle } from '@/components/LangToggle';
import { useAccentSync } from '@/hooks/useAccent';
import { Mark } from '@/components/brand/Mark';
import { IconArt } from '@/components/ui/IconArt';
import { QuickDial } from './QuickDial';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useRailCollapsed } from '@/hooks/useRailCollapsed';
import { useCompactLandscape } from '@/hooks/useCompactLandscape';
import { cn } from '@/lib/cn';
import { PageHeadingProvider, usePageHeading } from './PageHeading';
import { useT } from '@/lib/i18n';

export const FIELD_ROOT = '/portal/field';

export type FieldGroup = 'Office' | 'Showcase';

/**
 * Two sections, like the owner's Platform / Content:
 *   Office    — the staff member's own work: HR, CRM, company details, cards.
 *   Showcase  — sample report cards, notes and tests to show a school.
 */
export const FIELD_NAV: { to: string; label: string; icon: ReactNode; Icon: LucideIcon; end?: boolean; group?: FieldGroup }[] = [
  { to: FIELD_ROOT, label: 'Home', icon: <Home size={17} aria-hidden />, Icon: Home, end: true },
  { to: `${FIELD_ROOT}/hr`, label: 'HR', icon: <BriefcaseBusiness size={17} aria-hidden />, Icon: BriefcaseBusiness, group: 'Office' },
  { to: `${FIELD_ROOT}/crm`, label: 'CRM', icon: <Handshake size={17} aria-hidden />, Icon: Handshake, group: 'Office' },
  { to: `${FIELD_ROOT}/company`, label: 'Company info', icon: <Landmark size={17} aria-hidden />, Icon: Landmark, group: 'Office' },
  { to: `${FIELD_ROOT}/cards`, label: 'My cards', icon: <IdCard size={17} aria-hidden />, Icon: IdCard, group: 'Office' },
  { to: `${FIELD_ROOT}/results`, label: 'Report cards', icon: <FileText size={17} aria-hidden />, Icon: FileText, group: 'Showcase' },
  { to: `${FIELD_ROOT}/lesson-notes`, label: 'Lesson notes', icon: <NotebookPen size={17} aria-hidden />, Icon: NotebookPen, group: 'Showcase' },
  { to: `${FIELD_ROOT}/tests`, label: 'Test papers', icon: <ClipboardList size={17} aria-hidden />, Icon: ClipboardList, group: 'Showcase' },
  { to: `${FIELD_ROOT}/proposals`, label: 'Proposals', icon: <FileSignature size={17} aria-hidden />, Icon: FileSignature, group: 'Showcase' },
];

export const FIELD_GROUPS: FieldGroup[] = ['Office', 'Showcase'];


export default function FieldShell() {
  /* Screens name themselves through PageHeader; this shell prints the name. */
  return (
    <PageHeadingProvider>
      <FieldFrame />
    </PageHeadingProvider>
  );
}

function RailItem({ item, collapsed }: { item: (typeof FIELD_NAV)[number]; collapsed: boolean }) {
  const t = useT();
  return (
    <NavLink
      to={item.to}
      end={item.end}
      title={collapsed ? t(item.label) : undefined}
      aria-label={collapsed ? t(item.label) : undefined}
      className={({ isActive }) =>
        cn(
          'group relative flex items-center gap-3 rounded-2xl py-1.5 text-[13.5px] font-semibold transition-colors duration-200',
          collapsed ? 'justify-center px-0' : 'pl-1.5 pr-3',
          isActive
            ? 'bg-[var(--surface-card)] text-primary shadow-[0_1px_2px_rgba(0,0,0,0.06),0_6px_16px_-10px_rgba(0,0,0,0.25)]'
            : 'text-secondary hover:bg-[var(--surface-card)] hover:text-primary',
        )
      }
    >
      {({ isActive }) => (
        <>
          <IconArt icon={item.Icon} id={item.to} variant={isActive ? 'color' : 'soft'} size={36} />
          {!collapsed && <span className="min-w-0 truncate">{t(item.label)}</span>}
        </>
      )}
    </NavLink>
  );
}

function FieldFrame() {
  const t = useT();
  const { heading } = usePageHeading();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, toggle] = useRailCollapsed();
  /* A field officer works from a phone and reads a pipeline sideways. Same
     bargain as the other two shells — see `useCompactLandscape`. */
  const landscape = useCompactLandscape();
  const folded = landscape || collapsed;
  const [menuOpen, setMenuOpen] = useState(false);
  /* Their own interface colour, chosen in the menu or on their profile. */
  useAccentSync();
  useEffect(() => setMenuOpen(false), [location.pathname]);
  const atHome = location.pathname === FIELD_ROOT;

  /* Ctrl B (Cmd B) folds or opens the menu. */
  useEffect(() => {
    if (landscape) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'b') {
        const el = e.target as HTMLElement | null;
        if (el && (el.isContentEditable || /^(INPUT|TEXTAREA)$/.test(el.tagName))) return;
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [landscape, toggle]);

  const leave = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const name = user ? `${user.firstName} ${user.lastName}` : '';

  return (
    <div className="flex min-h-dvh surface-page">
      {/* ------------------------------------------------ laptop rail */}
      <nav
        aria-label={t('Main')}
        className={cn(
          'sticky top-0 z-30 h-dvh shrink-0 flex-col border-r border-hairline surface-card transition-[width] duration-200',
          landscape ? 'flex' : 'hidden lg:flex',
          landscape
            ? 'w-[calc(var(--rail-landscape-w)+var(--safe-left))] pl-[var(--safe-left)]'
            : collapsed
              ? 'w-[72px]'
              : 'w-[244px]',
        )}
      >
        <div className={cn('flex h-14 shrink-0 items-center px-2.5', landscape ? 'pt-2' : 'pt-3', folded ? 'justify-center' : 'pl-4')}>
          <Link to={FIELD_ROOT} className="rounded-lg transition-opacity hover:opacity-80" aria-label={t('Home')} title={t('Home')}>
            {folded ? <Mark size={34} className="text-[var(--text-primary)]" /> : <Lockup height={27} className="text-[var(--text-primary)]" />}
          </Link>
        </div>
        <div className="scrollbar-none flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain px-2.5 pb-2 pt-2">
          {FIELD_GROUPS.map((group, index) => (
            <div
              key={group}
              aria-label={t(group)}
              className={cn(index > 0 && 'mt-1.5', 'flex flex-col gap-0.5 rounded-[20px] bg-[var(--surface-sunken)] ring-1 ring-inset ring-[var(--border-hairline)]', folded ? 'p-1' : 'p-1.5')}
            >
              {index === 0 && <RailItem item={FIELD_NAV[0]} collapsed={folded} />}
              {FIELD_NAV.filter((item) => item.group === group).map((item) => (
                <RailItem key={item.to} item={item} collapsed={folded} />
              ))}
            </div>
          ))}
        </div>
        <div className="shrink-0 border-t border-hairline px-2.5 py-3">
          <div className={cn('flex items-center gap-2.5 rounded-2xl surface-sunken', folded ? 'flex-col px-1 py-2' : 'px-2.5 py-2')}>
            <Link to={`${FIELD_ROOT}/profile`} title={t('Profile & appearance')} className="flex min-w-0 flex-1 items-center gap-2.5">
              <Avatar name={name || 'Staff'} src={user?.photoURL} size="sm" />
              {!folded && (
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-[13px] font-bold text-primary">{name}</span>
                  <span className="block truncate text-[11.5px] text-muted">{t('Field staff')}</span>
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => void leave()}
              title={t('Sign out')}
              aria-label={t('Sign out')}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-[var(--surface-card)] hover:text-[#b3261e]"
            >
              <LogOut size={16} aria-hidden />
            </button>
          </div>
        </div>
        {!landscape && (
          <div className="group/edge absolute inset-y-0 -right-3 hidden w-6 lg:block">
            <span aria-hidden className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[var(--text-primary)] opacity-0 transition-opacity group-hover/edge:opacity-[0.12]" />
            <button
              type="button"
              onClick={toggle}
              aria-label={collapsed ? t('Open menu') : t('Fold menu')}
              title={collapsed ? t('Open menu') : t('Fold menu')}
              className="absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-hairline surface-card text-muted opacity-0 shadow-sm transition-opacity hover:text-primary focus-visible:opacity-100 group-hover/edge:opacity-100"
            >
              {collapsed ? <ChevronRight size={14} aria-hidden /> : <ChevronLeft size={14} aria-hidden />}
            </button>
          </div>
        )}
      </nav>

      {/* ------------------------------------------------- the page */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Phone: a slim title bar off the home screen. On home the panel is the header. */}
        {!atHome && (
          <header className="gs-hero sticky top-0 z-30 text-white lg:hidden" style={{ paddingTop: 'var(--safe-top)' }}>
            <div className={cn('flex items-center gap-3 px-4', 'pr-[calc(1rem+var(--safe-right))]', landscape ? 'h-11' : 'h-14')}>
              <Link to={FIELD_ROOT} aria-label={t('Home')} className="shrink-0">
                <Mark size={24} className="text-white" />
              </Link>
              <p className="min-w-0 flex-1 truncate text-[16px] font-bold">{heading ?? 'GetSchool'}</p>
            </div>
          </header>
        )}

        {/* Same padding, width and size container as the owner's, so the home panel meets the edges the same way. */}
        <main className="@container landscape-tight min-w-0 flex-1 px-3 py-4 pb-bottom-bar pr-[calc(0.75rem+var(--safe-right))] sm:px-5 sm:py-6 sm:pr-[calc(1.25rem+var(--safe-right))] lg:px-8 lg:pb-12 lg:pr-8">
          <div className="mx-auto w-full min-w-0 max-w-[1400px]">
            {heading && (
              <h1 className="mb-1 hidden font-display lg:block text-[1.6rem] font-extrabold tracking-[-0.03em] text-primary sm:text-[1.9rem]">
                {heading}
                <span className="text-brand-600">.</span>
              </h1>
            )}
            <ErrorBoundary resetOn={location.pathname} home={FIELD_ROOT}>
              <Suspense fallback={<InlineLoader />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>

      {/* The rail has it in landscape; two main navigations is one too many. */}
      {!landscape && <FieldBottomBar menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />}
      <FieldMenu open={menuOpen} onClose={() => setMenuOpen(false)} name={name} photoURL={user?.photoURL} onSignOut={() => void leave()} />
      <QuickDial homeChooser={false} />

    </div>
  );
}

/* ------------------------------------------------------------ phone nav */

const BAR: { to: string; label: string; icon: ReactNode; end?: boolean }[] = [
  { to: FIELD_ROOT, label: 'Home', icon: <Home size={21} aria-hidden />, end: true },
  { to: `${FIELD_ROOT}/hr`, label: 'HR', icon: <BriefcaseBusiness size={21} aria-hidden /> },
  { to: `${FIELD_ROOT}/crm`, label: 'CRM', icon: <Handshake size={21} aria-hidden /> },
];

/** The phone's bar: Home, HR, CRM, Menu, Profile — the same shape as every other portal's. */
function FieldBottomBar({ menuOpen, onOpenMenu }: { menuOpen: boolean; onOpenMenu: () => void }) {
  const t = useT();
  const item = (active: boolean) =>
    cn(
      'relative flex h-full w-full flex-col items-center justify-center gap-1 px-1 text-[10.5px] font-semibold leading-none transition-colors',
      active ? 'text-brand-700 dark:text-brand-400' : 'text-muted hover:text-primary',
    );
  return (
    <nav
      aria-label={t('Main')}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline surface-card pb-safe lg:hidden"
      style={{ height: 'calc(var(--bottom-bar-h) + var(--safe-bottom))' }}
    >
      <ul className="mx-auto flex h-[var(--bottom-bar-h)] max-w-lg items-stretch">
        {BAR.map((b) => (
          <li key={b.to} className="flex-1">
            <NavLink to={b.to} end={b.end} className={({ isActive }) => item(isActive && !menuOpen)}>
              {({ isActive }) => (
                <>
                  {isActive && !menuOpen && <span aria-hidden className="absolute top-0 h-[3px] w-8 rounded-b-full bg-brand-600" />}
                  {b.icon}
                  {t(b.label)}
                </>
              )}
            </NavLink>
          </li>
        ))}
        <li className="flex-1">
          <button type="button" onClick={onOpenMenu} aria-expanded={menuOpen} aria-haspopup="dialog" className={item(menuOpen)}>
            {menuOpen && <span aria-hidden className="absolute top-0 h-[3px] w-8 rounded-b-full bg-brand-600" />}
            <MenuIcon size={21} aria-hidden />
            {t('Menu')}
          </button>
        </li>
        <li className="flex-1">
          <NavLink to={`${FIELD_ROOT}/profile`} className={({ isActive }) => item(isActive && !menuOpen)}>
            {({ isActive }) => (
              <>
                {isActive && !menuOpen && <span aria-hidden className="absolute top-0 h-[3px] w-8 rounded-b-full bg-brand-600" />}
                <UserCircle2 size={21} aria-hidden />
                {t('Profile')}
              </>
            )}
          </NavLink>
        </li>
      </ul>
    </nav>
  );
}

/** Everything, the colour and light/dark — the phone's full menu. */
function FieldMenu({
  open,
  onClose,
  name,
  photoURL,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  photoURL?: string;
  onSignOut: () => void;
}) {
  const t = useT();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  const tile =
    'flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-white/[0.1] px-2 py-3 text-center text-[12.5px] font-semibold text-white ring-1 ring-inset ring-white/[0.08] transition-colors hover:bg-white/[0.16] active:bg-white/20';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 lg:hidden" role="dialog" aria-modal="true" aria-label={t('Menu')} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-dvh w-full flex-col surface-card animate-[slide-up_0.24s_cubic-bezier(0.16,1,0.3,1)_both]"
      >
        <div className="gs-hero relative isolate shrink-0 overflow-hidden px-4 pb-11 pt-2 text-white">
          <Squares className="pointer-events-none absolute -right-16 -top-14 -z-10 h-60 w-60 rotate-[14deg] text-white/[0.05]" />
          <div aria-hidden className="app-top-inset" />
          <div className="relative flex h-11 items-center justify-center">
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Close menu')}
              className="tap absolute -left-1 flex items-center justify-center rounded-full text-white/85 hover:bg-white/10 hover:text-white"
            >
              <X size={21} aria-hidden />
            </button>
            <p className="text-[16px] font-bold">{t('Menu')}</p>
          </div>
          <div className="mt-2 flex items-center gap-3 px-1">
            <span className="flex shrink-0 rounded-full border-2 border-white/45 p-[2px]">
              <Avatar name={name || 'Staff'} src={photoURL} size="sm" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold leading-tight">{name}</p>
              <p className="mt-0.5 truncate text-[12px] text-white/60">{t('Staff, GetSchool')}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              aria-label={t('Sign out')}
              title={t('Sign out')}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.12] text-white hover:bg-white/20"
            >
              <LogOut size={18} aria-hidden />
            </button>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <Link to={`${FIELD_ROOT}/profile`} onClick={onClose} className={tile}>
              <UserRound size={20} strokeWidth={1.8} aria-hidden />
              {t('Profile')}
            </Link>
            <Link to={FIELD_ROOT} onClick={onClose} className={tile}>
              <Home size={20} strokeWidth={1.8} aria-hidden />
              {t('Home')}
            </Link>
            <Link to={`${FIELD_ROOT}/company`} onClick={onClose} className={tile}>
              <Landmark size={20} strokeWidth={1.8} aria-hidden />
              {t('Company')}
            </Link>
          </div>
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-7 rounded-t-[28px] surface-card" />
        </div>

        <div className="scrollbar-none min-h-0 flex-1 overflow-y-auto pb-2">
          <ul className="space-y-1 px-2 pt-2">
            {FIELD_NAV.slice(1).map((i) => (
              <li key={i.to}>
                <NavLink
                  to={i.to}
                  onClick={onClose}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-3.5 rounded-2xl px-3 py-2.5 text-[15.5px] font-semibold transition-colors',
                      isActive ? 'bg-gradient-to-r from-brand-50 to-transparent text-brand-900 dark:from-brand-500/15 dark:text-brand-100' : 'text-primary hover:bg-[var(--surface-sunken)]',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] transition-colors',
                          isActive ? 'bg-brand-600 text-white shadow-[0_6px_16px_-6px_var(--color-brand-600)]' : 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300',
                        )}
                      >
                        {i.icon}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{t(i.label)}</span>
                      <ChevronRight size={17} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div className="shrink-0 space-y-3 border-t border-hairline px-4 py-3 pb-safe-4">
          <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-muted">{t('Appearance')}</p>
          <PersonalColourPicker />
          <ThemeToggle full />
          <LangToggle full label className="pt-1" />
        </div>
      </div>
    </div>
  );
}
