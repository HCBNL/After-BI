import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, House, LogOut, PanelsTopLeft, Search, UserRound, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { IconArt } from '@/components/ui/IconArt';
import { actionsForRole, menuSections, resolveTo, PORTAL_ROOT, type AppAction, type MenuSection } from '@/lib/tiles';
import { Avatar } from '@/components/ui';
import { BrandBars } from '@/components/home/HomeArt';
import { ROLE_LABEL, type Role } from '@/types';
import { useEntitlements } from '@/lib/plans';
import { OrgPlanBadge } from '@/components/brand/PlanBadge';

/**
 * Everything, in one sheet: as plain as a banking app's menu: the coloured
 * panel with the person, a search and three quick tiles, then every section
 * open with its screens as clean rows. Typing in the search lists matches.
 */
/* search */

/** Lower case, accents dropped, so "finance", "Finance" and "Fínance" all find the same row. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Every word typed must appear somewhere in the text: "stock count" finds "Stock count", "count stock" too. */
function hits(text: string, words: string[]): boolean {
  const hay = fold(text);
  return words.every((w) => hay.includes(w));
}

/** Lower is better: the label starting with what was typed, then containing it, then only the description. */
function score(action: AppAction, needle: string, words: string[]): number {
  const label = fold(action.label);
  if (label === needle) return 0;
  if (label.startsWith(needle)) return 1;
  if (words.every((w) => label.includes(w))) return 2;
  return 3;
}

/** One block of results: a section (its own page row when it has one) and the screens in it that match. */
interface ResultGroup {
  key: string;
  /** Shown as a small heading when the section has no page of its own. */
  heading?: string;
  /** The row that opens the section's sub-menu page (Finance, Sales, Stock...). */
  page?: AppAction;
  /** How many screens the section holds, for the page row's caption. */
  total?: number;
  items: AppAction[];
  rank: number;
}

function searchMenu(sections: MenuSection[], loose: AppAction[], query: string): ResultGroup[] {
  const needle = fold(query.trim());
  const words = needle.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const groups: ResultGroup[] = [];

  for (const section of sections) {
    /* Typing the section's name ("fin", "finance") shows the section itself and every screen under it. */
    const sectionHit = hits(section.group, words);
    const items = sectionHit
      ? section.all
      : section.all
          .filter((a) => hits(`${a.label} ${a.description}`, words))
          .sort((x, y) => score(x, needle, words) - score(y, needle, words));
    if (!sectionHit && !items.length) continue;
    const best = sectionHit ? -1 : Math.min(...items.map((a) => score(a, needle, words)));
    groups.push({
      key: section.group,
      page: section.page,
      heading: section.page ? undefined : section.group,
      total: section.all.length,
      items,
      rank: best,
    });
  }

  /* Reminders (and anything else outside the sections) as rows of their own. */
  const extra = loose.filter((a) => hits(`${a.label} ${a.description}`, words));
  if (extra.length) groups.push({ key: 'more', items: extra, rank: Math.min(...extra.map((a) => score(a, needle, words))) });

  return groups.sort((a, b) => a.rank - b.rank);
}

/** The typed words picked out in a label. */
function Highlight({ text, query }: { text: string; query: string }) {
  const words = fold(query.trim()).split(/\s+/).filter(Boolean);
  if (!words.length) return <>{text}</>;
  const folded = fold(text);
  /* fold() keeps length for ordinary text, so positions map back onto the label. */
  if (folded.length !== text.length) return <>{text}</>;
  const marks = new Array<boolean>(text.length).fill(false);
  for (const w of words) {
    let at = folded.indexOf(w);
    while (at !== -1) {
      for (let i = at; i < at + w.length; i++) marks[i] = true;
      at = folded.indexOf(w, at + w.length);
    }
  }
  const parts: ReactNode[] = [];
  let i = 0;
  while (i < text.length) {
    const on = marks[i];
    let j = i;
    while (j < text.length && marks[j] === on) j++;
    const chunk = text.slice(i, j);
    parts.push(on ? <mark key={i} className="rounded-sm bg-[color-mix(in_oklab,var(--ground-a)_22%,transparent)] px-px text-inherit">{chunk}</mark> : chunk);
    i = j;
  }
  return <>{parts}</>;
}

function ActionRow({
  action,
  role,
  onClose,
  query = '',
  nested = false,
  caption,
  section = false,
  active = false,
  rowId,
}: {
  action: AppAction;
  role: Role;
  onClose: () => void;
  query?: string;
  /** Sits under a section row, set in a little with a guide line, the way the sidebar draws it. */
  nested?: boolean;
  /** A second line, e.g. "9 screens" under a section. */
  caption?: string;
  /** Opens a section's own page with its sub-menu. */
  section?: boolean;
  /** The row Enter will open while searching. */
  active?: boolean;
  rowId?: string;
}) {
  const Icon = action.icon;
  return (
    <li
      className={cn(
        /* Plain rows are ruled; a section and the screens set in under it read as one block, divided from the next by a line above. */
        nested ? '' : section ? 'border-t border-hairline first:border-t-0' : 'border-b border-hairline last:border-b-0',
      )}
    >
      <Link
        id={rowId}
        to={resolveTo(action, role)}
        onClick={onClose}
        aria-current={active ? 'true' : undefined}
        className={cn(
          'flex items-center gap-3.5 py-3 pr-5 transition-colors hover:bg-[var(--surface-sunken)] active:bg-[var(--surface-sunken)]',
          nested ? 'ml-[39px] border-l border-hairline pl-4' : 'pl-5',
          active && 'bg-[var(--surface-sunken)]',
        )}
      >
        <IconArt icon={Icon} id={action.id} size={nested ? 34 : 40} />
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-body text-primary', section ? 'font-semibold' : 'font-medium')}>
            <Highlight text={action.label} query={query} />
          </span>
          {caption && <span className="block truncate text-caption text-muted">{caption}</span>}
        </span>
        <span
          aria-hidden
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-secondary',
            section ? 'bg-[color-mix(in_oklab,var(--ground-a)_14%,transparent)] text-primary' : active ? 'surface-card' : 'bg-[var(--surface-sunken)]',
          )}
        >
          <ChevronRight size={16} />
        </span>
      </Link>
    </li>
  );
}

const screensCaption = (n?: number) => (n ? `${n} screen${n === 1 ? '' : 's'} inside` : undefined);

export function MenuSheet({
  role,
  open,
  onClose,
  onSignOut,
  orgName,
  personName,
  focusSearch = false,
  photoURL,
  onChooseHome,
}: {
  role: Role;
  open: boolean;
  onClose: () => void;
  onSignOut: () => void;
  orgName: string;
  personName: string;
  focusSearch?: boolean;
  photoURL?: string;
  onChooseHome?: () => void;
}) {
  const [query, setQuery] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const root = PORTAL_ROOT[role];
  const entitlements = useEntitlements();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const actions = useMemo(() => actionsForRole(role).filter((a) => !a.soon), [role, entitlements]);

  /* The same shape as the sidebar: a long section is one row opening its page, with its two most used under it. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sections = useMemo(() => menuSections(role), [role, entitlements]);
  const loose = useMemo(() => actions.filter((a) => a.id === 'reminders'), [actions]);

  const navigate = useNavigate();
  const [cursor, setCursor] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const searching = query.trim().length > 0;
  const results = useMemo(() => searchMenu(sections, loose, query), [sections, loose, query]);
  /* Every row in the results, top to bottom, for the arrow keys and Enter. */
  const flat = useMemo(() => results.flatMap((g) => (g.page ? [g.page, ...g.items] : g.items)), [results]);
  const resultCount = useMemo(() => results.reduce((n, g) => n + g.items.length, 0), [results]);

  /* A new search starts at the top result. */
  useEffect(() => setCursor(0), [query]);

  /* Keep the highlighted row in view as the arrows move it. */
  useEffect(() => {
    if (!searching) return;
    document.getElementById(`menu-row-${cursor}`)?.scrollIntoView({ block: 'nearest' });
  }, [cursor, searching]);

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!flat.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursor((c) => (c + 1) % flat.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor((c) => (c - 1 + flat.length) % flat.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flat[Math.min(cursor, flat.length - 1)];
      onClose();
      navigate(resolveTo(target, role));
    }
  };

  useEffect(() => {
    if (!open) return;
    setQuery('');
    if (focusSearch) searchRef.current?.focus();
    else panelRef.current?.focus();
  }, [open, focusSearch]);

  /* Escape clears a search first, then closes the sheet: one slip of the key should not lose the menu. */
  const queryRef = useRef(query);
  queryRef.current = query;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (queryRef.current) {
          setQuery('');
          searchRef.current?.focus();
          return;
        }
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    /*
     * iPhone: overflow hidden on <body> alone does not stop Safari from
     * rubber-banding the page behind a fixed sheet (the green showing below
     * the white, the sheet "dragging"). Pinning <html> and <body> does.
     */
    const html = document.documentElement;
    const before = { body: document.body.style.overflow, html: html.style.overflow, touch: document.body.style.touchAction };
    document.body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = before.body;
      html.style.overflow = before.html;
      document.body.style.touchAction = before.touch;
    };
  }, [open, onClose]);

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
    'flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-white/[0.1] px-2 py-3 text-center text-label font-semibold text-white ring-1 ring-inset ring-white/[0.08] transition-colors hover:bg-white/[0.16] active:bg-white/20';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overscroll-none bg-black/50 sm:items-center sm:p-6 sm:backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Menu"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        tabIndex={-1}
        className={cn(
          /* A phone: pinned to all four edges (not a height), so Safari's toolbar coming and going never leaves a gap. */
          'absolute inset-0 flex w-full flex-col overscroll-none surface-card outline-none sm:relative sm:inset-auto',
          'sm:h-auto sm:max-h-[88dvh] sm:max-w-lg sm:overflow-hidden sm:rounded-3xl sm:shadow-pop',
          'animate-[slide-up_0.24s_cubic-bezier(0.16,1,0.3,1)_both]',
        )}
      >
        <div className="ab-hero relative isolate shrink-0 touch-none overflow-hidden px-4 pb-11 pt-2 text-white">
          <BrandBars className="pointer-events-none absolute -right-12 -top-10 -z-10 h-56 w-56 text-white/[0.05]" />
          <div aria-hidden className="sm:hidden" style={{ height: 'var(--safe-top)' }} />

          <div className="relative flex h-11 items-center justify-center">
            {/* Back to the screen the menu was opened over. */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Go back"
              title="Go back"
              className="absolute -left-1 flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.12] text-white transition-colors hover:bg-white/20 active:bg-white/25"
            >
              <ArrowLeft size={20} aria-hidden />
            </button>
            <p className="text-title font-semibold">Menu</p>
          </div>

          <div className="mt-2 flex items-center gap-3 px-1">
            <span className="flex shrink-0 rounded-full border-2 border-white/45 p-[2px]">
              <Avatar name={personName} src={photoURL} size="sm" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-lead font-semibold leading-tight">{personName}</p>
              <p className="mt-0.5 flex items-center gap-1 truncate text-caption text-white/60">
                <span className="truncate">
                  {ROLE_LABEL[role]}, {orgName}
                </span>
                <OrgPlanBadge size={15} />
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              aria-label="Sign out"
              title="Sign out"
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
              onKeyDown={onSearchKey}
              placeholder="Search screens or sections, e.g. Finance"
              aria-label="Search the menu"
              aria-controls="menu-results"
              aria-activedescendant={searching && flat.length ? `menu-row-${cursor}` : undefined}
              autoComplete="off"
              enterKeyHint="go"
              className="h-11 w-full rounded-xl border-0 bg-white pl-10 pr-10 text-body text-[#141414] outline-none placeholder:text-[#8a8a8f] [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
                aria-label="Clear search"
                title="Clear search"
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#8a8a8f] transition-colors hover:bg-black/5 hover:text-[#141414]"
              >
                <X size={16} aria-hidden />
              </button>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <Link to={`${root}/profile`} onClick={onClose} className={tile}>
              <UserRound size={20} strokeWidth={1.8} aria-hidden />
              Profile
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
                Home screen
              </button>
            ) : (
              <Link to={root} onClick={onClose} className={tile}>
                <House size={20} strokeWidth={1.8} aria-hidden />
                Home
              </Link>
            )}
          </div>

          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-7 rounded-t-[28px] surface-card" />
        </div>

        {/* Colour, light/dark and language live on Profile: the list gets the room, at least three results in view. */}
        <div ref={listRef} id="menu-results" className="min-h-[15rem] flex-1 overflow-y-auto overscroll-contain pb-safe-4 scrollbar-thin">
          {/* Read out by screen readers as the results change. */}
          <p className="sr-only" aria-live="polite">
            {searching ? (flat.length ? `${resultCount || flat.length} results` : 'No results') : ''}
          </p>
          {searching ? (
            flat.length ? (
              /*
                Results keep their section: a match under Finance shows the
                Finance row first (it opens the Finance page with every screen
                in it), then the matching screens set in under it. Typing a
                section's own name lists all of its screens.
              */
              <ul className="py-1 pb-4">
                {(() => {
                  let n = 0;
                  return results.map((g) => (
                    <Fragment key={g.key}>
                      {g.heading && (
                        <li aria-hidden className="px-5 pb-1 pt-3 text-micro font-semibold uppercase tracking-[0.08em] text-muted">
                          {g.heading}
                        </li>
                      )}
                      {g.page && (() => {
                        const i = n++;
                        return (
                          <ActionRow
                            key={g.page.id}
                            rowId={`menu-row-${i}`}
                            active={i === cursor}
                            action={g.page}
                            role={role}
                            onClose={onClose}
                            query={query}
                            caption={screensCaption(g.total)}
                            section
                          />
                        );
                      })()}
                      {g.items.map((action) => {
                        const i = n++;
                        return (
                          <ActionRow
                            key={`${g.key}-${action.id}`}
                            rowId={`menu-row-${i}`}
                            active={i === cursor}
                            action={action}
                            role={role}
                            onClose={onClose}
                            query={query}
                            nested={Boolean(g.page)}
                          />
                        );
                      })}
                    </Fragment>
                  ));
                })()}
              </ul>
            ) : (
              <div className="px-5 py-10 text-center">
                <p className="text-body text-muted">{`Nothing here matches “${query.trim()}”.`}</p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                  className="mt-3 text-label font-semibold text-primary underline underline-offset-4"
                >
                  Show the whole menu
                </button>
              </div>
            )
          ) : (
            /*
              One plain list, no section headings.

              The headings (Company, Finance, Stock and the rest) were sticky
              bars between every few rows. On a phone they ate a third of the
              sheet, slid over the first row of each group as it scrolled, and
              told nobody anything the rows themselves do not: "Invoices" does
              not need "Finance" above it. The sidebar keeps its groups, where
              the room exists; this sheet is for finding a thing fast.
            */
            <ul className="py-1 pb-4">
              {loose.map((action) => (
                <ActionRow key={action.id} action={action} role={role} onClose={onClose} />
              ))}
              {/* A section row says how much is inside; its two quick screens sit set in under it, as in the sidebar. */}
              {sections.map((s) => (
                <Fragment key={s.group}>
                  {s.page && <ActionRow action={s.page} role={role} onClose={onClose} caption={screensCaption(s.all.length)} section />}
                  {s.items.map((action) => (
                    <ActionRow key={action.id} action={action} role={role} onClose={onClose} nested={Boolean(s.page)} />
                  ))}
                </Fragment>
              ))}
            </ul>
          )}
        </div>

      </div>
    </div>
  );
}
