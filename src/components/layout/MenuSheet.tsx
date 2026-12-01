import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, ChevronRight, House, LogOut, PanelsTopLeft, Search, UserRound, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAnnouncements } from '@/hooks/useAnnouncements';
import { UnreadDot } from './UnreadDot';
import { ActionDot } from './ActionDot';
import {
  actionsForRole,
  resolveTo,
  PORTAL_ROOT,
  type AppAction,
} from '@/lib/tiles';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LangToggle } from '@/components/LangToggle';
import { PersonalColourPicker } from '@/components/ColourPicker';
import { Avatar } from '@/components/ui';
import { Squares } from '@/components/home/HomeArt';
import { ROLE_LABEL, type Role } from '@/types';
import { useT } from '@/lib/i18n';
import { useCompactLandscape } from '@/hooks/useCompactLandscape';

/**
 * Everything, in one sheet — as plain as a banking app's menu.
 *
 * The `Menu` slot in the bottom bar. It is the completeness guarantee behind
 * the home screen: whatever the home shows, every action the role has is here.
 *
 * WHAT CHANGED
 *
 * It was a long list with a sentence under every row, which made the most
 * common thing a person does here — find a screen by its name — a job of
 * reading. It now looks like the menu people already use every day in their
 * bank's app:
 *
 *   • the red panel at the top, with the cubes and the curve, the person with
 *     a sign-out button beside them, the search, and three quick tiles
 *     (profile, notices, home screen);
 *   • every section open, as a highlighted heading that stays pinned while
 *     its screens scroll under it, and every screen a clean row with a round
 *     chevron and no description — no dropdowns, nothing to open first;
 *   • typing in the search skips the sections and lists what matches.
 *
 * The descriptions still exist; they are what the search matches against.
 *
 * Full height on a phone, because a menu is a destination rather than a peek;
 * a centred dialog from 640px.
 */

function ActionRow({ action, role, onClose }: { action: AppAction; role: Role; onClose: () => void }) {
  const t = useT();
  const Icon = action.icon;
  return (
    <li className="px-2">
      <Link
        to={resolveTo(action, role)}
        onClick={onClose}
        className="group flex items-center gap-3.5 rounded-2xl px-3 py-2.5 transition-colors hover:bg-[var(--surface-sunken)] active:bg-[var(--surface-sunken)]"
      >
        <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-brand-50 text-brand-800 transition-colors group-hover:bg-brand-600 group-hover:text-white dark:bg-brand-500/15 dark:text-brand-200">
          <Icon size={18} strokeWidth={1.9} aria-hidden />
          <ActionDot id={action.id} className="-right-1 -top-1" />
        </span>
        <span className="min-w-0 flex-1 truncate text-[15.5px] font-semibold text-primary">{t(action.label)}</span>
        {action.soon && (
          <span className="shrink-0 rounded-md bg-gold-100 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-gold-800 dark:bg-gold-900/40 dark:text-gold-300">
            {t('Soon')}
          </span>
        )}
        <span
          aria-hidden
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-transform group-hover:translate-x-0.5"
        >
          <ChevronRight size={16} />
        </span>
      </Link>
    </li>
  );
}

export function MenuSheet({
  role,
  open,
  onClose,
  onSignOut,
  schoolName,
  personName,
  focusSearch = false,
  photoURL,
  onChooseHome,
}: {
  role: Role;
  open: boolean;
  onClose: () => void;
  onSignOut: () => void;
  schoolName: string;
  personName: string;
  /** Open with the caret in the search box: the Cards home screen's search button. */
  focusSearch?: boolean;
  /** The person's photograph, beside their name at the top. */
  photoURL?: string;
  /** Opens "Choose your home screen". Portals without that choice leave it out. */
  onChooseHome?: () => void;
}) {
  const t = useT();
  /* A phone on its side. See the note on the sheet's own class list. */
  const landscape = useCompactLandscape();
  const [query, setQuery] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const root = PORTAL_ROOT[role];
  const actions = useMemo(() => actionsForRole(role), [role]);

  /* Shared with the header's bell and the Menu button, under one cache key. */
  const unread = useAnnouncements(role === 'owner').unread.length;

  /*
   * One list, A to Z.
   *
   * It used to be grouped, with each section's name pinned while its screens
   * scrolled under it. On a phone those pinned headings stacked and covered
   * the row you were reading, and "Academics" or "Daily" is not how anybody
   * looks for a screen anyway: they look for its name. So the names are the
   * only thing left, in the order a name is looked for.
   */
  const sorted = useMemo(() => [...actions].sort((a, b) => a.label.localeCompare(b.label)), [actions]);

  const needle = query.trim().toLowerCase();
  const matches = useMemo(
    () =>
      needle
        ? actions.filter((a) => a.label.toLowerCase().includes(needle) || a.description.toLowerCase().includes(needle))
        : [],
    [actions, needle],
  );

  /* Fresh each time it opens: no search, focus inside. */
  useEffect(() => {
    if (!open) return;
    setQuery('');
    if (focusSearch) searchRef.current?.focus();
    else closeRef.current?.focus();
  }, [open, focusSearch]);

  /* Escape closes; the page behind must not scroll while it is up. */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  /*
   * Keep Tab inside the sheet. Without this a keyboard user tabs straight out
   * of the dialog into the page underneath and drives a screen they cannot see.
   */
  useEffect(() => {
    if (!open) return;
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onTab);
    return () => document.removeEventListener('keydown', onTab);
  }, [open]);

  if (!open) return null;

  const tile =
    'flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-white/[0.1] px-2 py-3 text-center text-[12.5px] font-semibold text-white ring-1 ring-inset ring-white/[0.08] transition-colors hover:bg-white/[0.16] active:bg-white/20';

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-6 sm:backdrop-blur-sm',
        /* The notch is on one of the side edges once the phone is turned. */
        landscape && 'px-[max(1rem,var(--safe-left))] py-3',
      )}
      role="dialog"
      aria-modal="true"
      aria-label={t('Menu')}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'flex h-dvh w-full flex-col surface-card',
          'sm:h-auto sm:max-h-[88dvh] sm:max-w-lg sm:overflow-hidden sm:rounded-3xl sm:shadow-pop',
          /*
            TWO COLUMNS WHEN THE PHONE IS ON ITS SIDE, BECAUSE ONE DID NOT FIT.

            Stacked, this sheet is a red panel of about 200px, a list, and a
            footer of about 150px. At 844x390 the `sm:` rules already applied —
            844px is well past that breakpoint — so it became a centred dialog
            capped at 88dvh, which is 343px: less than the panel and the footer
            need between them, before a single menu row. The list was squeezed
            to nothing and the footer was clipped off the bottom.

            Side by side it fits with room to spare, and it spends the 844px of
            width the stacked layout was leaving empty. The panel keeps the
            person, the search and the three tiles; the list and the footer
            share the column beside it and scroll on their own.
          */
          landscape &&
            'h-auto max-h-full w-full max-w-3xl flex-row overflow-hidden rounded-2xl shadow-pop',
          'animate-[slide-up_0.24s_cubic-bezier(0.16,1,0.3,1)_both]',
        )}
      >
        {/* ------------------------------------------------ the red panel */}
        <div
          className={cn(
            'gs-hero relative isolate shrink-0 overflow-hidden px-4 pt-2 text-white',
            landscape
              ? 'w-[19rem] max-w-[45%] overflow-y-auto scrollbar-none pb-4'
              : 'pb-11',
          )}
        >
          <Squares className="pointer-events-none absolute -right-16 -top-14 -z-10 h-60 w-60 rotate-[14deg] text-white/[0.05]" />
          <div aria-hidden className="app-top-inset sm:hidden" />

          <div className="relative flex h-11 items-center justify-center">
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label={t('Close menu')}
              /*
                SMALLER TO LOOK AT, THE SAME SIZE TO HIT.

                This was a bare 21px glyph in a 44px box, and the sheet gives
                it focus as it opens — so what a reader actually saw was a
                44px focus ring with a large X loose inside it, reading as the
                biggest control on the panel when it is the least important
                thing on it. The ring is also drawn in brand red by the global
                `:focus-visible` rule, which on this red panel is nearly
                invisible as a ring and merely makes the button look bigger.

                The fix keeps the 44px target — it is a corner control on a
                phone and Apple's floor is not negotiable — and puts a 32px
                glass circle inside it, cut from the same cloth as the sign-out
                button opposite. An 18px X sits in that. The focus ring is
                moved onto the circle and painted white, so a keyboard user
                gets a ring they can actually see and a mouse user gets a
                control the size of its job.
              */
              className="tap group absolute -left-1 flex items-center justify-center rounded-full outline-none"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.12] text-white/90 transition-colors group-hover:bg-white/20 group-hover:text-white group-active:bg-white/25 group-focus-visible:outline group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-white">
                <X size={18} strokeWidth={2.2} aria-hidden />
              </span>
            </button>
            <p className="text-[16px] font-bold">{t('Menu')}</p>
          </div>

          <div className="mt-2 flex items-center gap-3 px-1">
            <span className="flex shrink-0 rounded-full border-2 border-white/45 p-[2px]">
              <Avatar name={personName} src={photoURL} size="sm" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold leading-tight">{personName}</p>
              <p className="mt-0.5 truncate text-[12px] text-white/60">
                {t(ROLE_LABEL[role])}, {schoolName}
              </p>
            </div>
            {/*
              Sign out, as an icon beside the person it signs out. It used to be
              the last row of the list, which put it in the middle of the sheet
              whenever the list was short.
            */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              aria-label={t('Sign out')}
              title={t('Sign out')}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.12] text-white transition-colors hover:bg-white/20 active:bg-white/25"
            >
              <LogOut size={18} aria-hidden />
            </button>
          </div>

          <div className="relative mt-4">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8a8a8f]"
              aria-hidden
            />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('Search')}
              aria-label={t('Search the menu')}
              className="h-11 w-full rounded-xl border-0 bg-white pl-10 pr-3 text-[14.5px] text-[#141414] outline-none placeholder:text-[#8a8a8f]"
            />
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2.5">
            <Link to={`${root}/profile`} onClick={onClose} className={tile}>
              <UserRound size={20} strokeWidth={1.8} aria-hidden />
              {t('Profile')}
            </Link>
            <Link
              to={`${root}/notices`}
              onClick={onClose}
              className={cn(tile, 'relative')}
              aria-label={unread ? `Notices — ${unread} unread` : 'Notices'}
            >
              <Bell size={20} strokeWidth={1.8} aria-hidden />
              {t('Notices')}
              {unread > 0 && (
                /* Ringed in the tile's own colour rather than the card's, so
                   it separates from the plate it sits on. */
                <UnreadDot className="absolute right-2.5 top-2.5" ring="ring-[var(--surface-sunken)]" />
              )}
            </Link>
            {onChooseHome ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onChooseHome();
                }}
                className={tile}
              >
                <PanelsTopLeft size={20} strokeWidth={1.8} aria-hidden />
                {t('Home screen')}
              </button>
            ) : (
              <Link to={root} onClick={onClose} className={tile}>
                <House size={20} strokeWidth={1.8} aria-hidden />
                {t('Home')}
              </Link>
            )}
          </div>

          {/* The curve: the list rising over the panel. Nothing rises over it
              side by side, so it is not drawn there. */}
          {!landscape && (
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-7 rounded-t-[28px] surface-card" />
          )}
        </div>

        {/* The list and the footer: a column beside the panel in landscape,
            and simply the rest of the sheet when stacked. */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col phone-landscape:overflow-y-auto phone-landscape:scrollbar-thin">

        {/* ------------------------------------------------------ the list */}
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin phone-landscape:flex-none phone-landscape:overflow-visible">
          {needle ? (
            matches.length ? (
              <ul className="py-1">
                {matches.map((action) => (
                  <ActionRow key={action.id} action={action} role={role} onClose={onClose} />
                ))}
              </ul>
            ) : (
              <p className="px-5 py-10 text-center text-[14px] text-muted">
                {t('Nothing here matches &ldquo;')}{query.trim()}&rdquo;.
              </p>
            )
          ) : (
            <ul className="pb-4">
              {sorted.map((action) => (
                <ActionRow key={action.id} action={action} role={role} onClose={onClose} />
              ))}
            </ul>
          )}
        </div>

        {/* ---------------------------------------------------- the footer */}
        {/*
          PINNED UPRIGHT, SCROLLED SIDEWAYS.

          These three controls are about 190px stacked. Upright that is a small
          share of the sheet, and pinning them under the list is right. In the
          two-column landscape layout the same 190px is more than half the
          column, and the list of every screen in the app — the thing the menu
          is for — was down to three visible rows.

          Setting them side by side was tried first and clipped: the theme has
          three segments, the language two by name, and neither will shrink
          below about 230px. So in landscape the footer stops being pinned and
          scrolls with the list instead. The list gets the height; the controls
          are still there, at the bottom of one scroll.
        */}
        <div className="shrink-0 space-y-3 border-t border-hairline px-4 py-3 pb-safe-4">
          {/* The interface colour, then light or dark — together, like the reference menus. */}
          <PersonalColourPicker />
          <ThemeToggle full />
          {/*
            The language, last and full width.

            This is the switch a logged-in reader was missing entirely: the
            only other one is on the public site, which they left at sign-in.
            It sits in the footer with the theme because it answers the same
            question — how the app is presented to me — and because the menu
            is one tap from the bottom bar on every screen in the app.
          */}
          <LangToggle full onNavigate={onClose} />
        </div>
        </div>
      </div>
    </div>
  );
}
