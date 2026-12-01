import { Lockup } from '@/components/brand/Lockup';
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Home,
  LogOut,
  Search,
  type LucideIcon,
} from "lucide-react";
import { IconArt } from "@/components/ui/IconArt";
import { Mark } from "@/components/brand/Mark";
import { Avatar } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { ROLE_LABEL } from "@/types";
import { useRailCollapsed } from "@/hooks/useRailCollapsed";
import { useShell } from "./ShellContext";
import { ActionDot } from "./ActionDot";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { railFor, resolveTo, PORTAL_ROOT } from "@/lib/tiles";
import type { Role } from "@/types";

/**
 * The laptop's navigation: every section open, its main jobs listed.
 *
 * It was an accordion — Home, then four closed headings — which left a tall
 * white column with five words in it and made every destination two clicks
 * away. Now each section is a small label with its main jobs under it, always
 * showing, and the rail never scrolls: the shortlist in `RAIL` (tiles.ts) is
 * sized for a 768px laptop, and a few `extra` rows appear only when the screen
 * is tall enough for them. Everything else is one click away in All actions,
 * which stays pinned at the foot with Sign out.
 */
/**
 * The key the hint prints, worked out once.
 *
 * A Mac says ⌘K and everything else says Ctrl K, and printing the wrong one
 * is worse than printing none: the reader presses what it says, nothing
 * happens, and they stop trusting the next hint too. The check is on the
 * platform string rather than a feature test because there is nothing to
 * feature-test — it is a convention, not a capability.
 */
export const SHORTCUT =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
    ? "⌘K"
    : "Ctrl K";

/**
 * IT IS ALSO THE PHONE'S NAVIGATION IN LANDSCAPE.
 *
 * Turned on its side a phone has 390px of height and 844px of width, and the
 * bottom bar was spending 81px of the short dimension while the long one went
 * unused. `landscape` mounts this rail there instead, folded to icons at 68px
 * — the same component, the same destinations, the same active state, so there
 * is no second navigation to keep in step with this one.
 *
 * What it drops in that mode, and why: the collapse button (there is no width
 * to expand into), the labels (same), and the search FIELD, which becomes a
 * button onto the menu sheet — the sheet is already the phone's full index and
 * already has a search box in it, and typing into a 68px column is not a
 * thing. `useCompactLandscape` decides when, and the stylesheet agrees.
 */
export function NavRail({
  role,
  onSignOut,
  landscape = false,
}: {
  role: Role;
  onSignOut: () => void;
  /** Mount below the laptop breakpoint, folded, for a phone on its side. */
  landscape?: boolean;
}) {
  const t = useT();
  const shell = useShell();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const root = PORTAL_ROOT[role];
  const sections = railFor(role);
  /* Folded to icons by the button at the top; each icon keeps its name as a tooltip. */
  const [collapsed, toggle] = useRailCollapsed();
  /*
   * Landscape is always folded, whatever the stored laptop preference says —
   * 68px has no room for a label, and the preference belongs to the laptop.
   * Everything below reads `folded`; only the collapse button itself still
   * reads `collapsed`, because it is the thing that writes that preference.
   */
  const folded = landscape || collapsed;

  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const needle = query.trim().toLowerCase();

  /*
   * KEEP THE ROW YOU ARE ON IN SIGHT.
   *
   * The rail is the complete index — around twenty rows for a super
   * administrator — and it scrolls. On a laptop that is academic: twenty rows
   * fit on a 900px screen. Turned sideways, a phone shows seven, so arriving
   * on a screen whose row is the fifteenth meant a rail with no active item
   * anywhere in it, and nothing to say the list went on.
   *
   * `block: 'nearest'` is doing the work: it scrolls only if the row is
   * actually out of view, so the common case — the row is already on screen —
   * moves nothing at all.
   */
  useEffect(() => {
    const active = listRef.current?.querySelector('[aria-current="page"]');
    active?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  /*
   * Matched on the label and on the description, not the label alone: the
   * word somebody reaches for is often not the word printed on the row.
   * "mark" is the plain case — it finds Take a register, Enter scores and
   * Remarks & ratings, and none of those three has "mark" in its name.
   *
   * Both sides go through `t()` before matching, so the French edition is
   * searched in French. Matching the English keys underneath would mean a
   * French reader typing "notes" and being told nothing matches.
   */
  const matches = useMemo(() => {
    if (!needle) return [];
    return sections
      .flatMap((section) => section.items.map(({ action }) => action))
      .filter(
        (action) =>
          t(action.label).toLowerCase().includes(needle) ||
          t(action.description).toLowerCase().includes(needle),
      );
  }, [needle, sections, t]);

  /* Ctrl+K / ⌘K from anywhere on the page, the way every editor does it. */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      /* A keyboard attached to a phone in landscape still gets a search box —
         the sheet's, since this rail has no field to unfold. */
      if (landscape) {
        shell.openMenu({ search: true });
        return;
      }
      if (collapsed) toggle();
      /* After the width transition, or the field is not there to focus yet. */
      window.setTimeout(() => searchRef.current?.select(), collapsed ? 220 : 0);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [collapsed, landscape, shell, toggle]);

  /*
   * Boxes, not headings: each group is shown as one or more rounded boxes of
   * at most four screens, split evenly and in order, so no box runs long.
   */
  const boxes = useMemo(
    () =>
      sections.flatMap((section) => {
        const count = Math.ceil(section.items.length / 4);
        const size = Math.ceil(section.items.length / count);
        return Array.from({ length: count }, (_, i) => ({
          key: `${section.group}-${i}`,
          group: section.group,
          items: section.items.slice(i * size, (i + 1) * size),
        }));
      }),
    [sections],
  );

  /* Ctrl B (Cmd B) folds or opens the menu, as in most desktop apps. */
  useEffect(() => {
    if (landscape) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "b") {
        const el = e.target as HTMLElement | null;
        if (el && (el.isContentEditable || /^(INPUT|TEXTAREA)$/.test(el.tagName))) return;
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [landscape, toggle]);

  return (
    <nav
      aria-label={t("Main")}
      className={cn(
        landscape ? "flex flex-col" : "hidden lg:flex lg:flex-col",
        "sticky top-0 z-30 h-dvh shrink-0 transition-[width] duration-200 ease-out",
        /*
          The notch is on one of these two edges in landscape, so the rail is
          widened by the inset and padded by it — the icons sit beside the
          camera housing rather than under it, and the rail's own surface
          still runs to the glass instead of leaving a stripe of page there.
        */
        landscape
          ? "w-[calc(var(--rail-landscape-w)+var(--safe-left))] pl-[var(--safe-left)]"
          : collapsed
            ? "w-[72px]"
            : "w-[244px]",
        "border-r border-hairline surface-card",
      )}
    >
      {/* Only the logo up here: it is the home button too. The menu folds from its edge (the handle below). */}
      <div className={cn("flex h-14 shrink-0 items-center px-2.5", landscape ? "pt-2" : "pt-3", folded ? "justify-center" : "pl-4")}>
        <Link to={root} title={t("Home")} aria-label={t("Home")} className="rounded-lg transition-opacity hover:opacity-80">
          {folded ? <Mark size={34} className="text-[var(--text-primary)]" /> : <Lockup height={27} className="text-[var(--text-primary)]" />}
        </Link>
      </div>

      {/* ------------------------------------------------------- the search */}
      {/*
        A FILTER, NOT A LINK TO A SEARCH SCREEN.

        The rail is the complete index on a laptop, which is the right call
        and has a cost: for a super administrator it is about twenty rows,
        and twenty rows is past the length anybody reads — they scan it,
        miss the one they want, and scroll back up. Typing three letters is
        faster than that, and it is how every person using this app already
        finds a file on their own computer.

        It filters the rail in place rather than opening the menu sheet over
        it. The sheet is the phone's answer, and throwing a full-screen panel
        over a laptop to find a row that is already on screen is a worse
        version of what the rail is for.
      */}
      {folded ? (
        <div className="shrink-0 px-2.5 pt-2">
          <button
            type="button"
            onClick={() => {
              /*
                On a phone there is no rail to expand, so this opens the menu
                sheet with its search focused — the sheet is the full index
                and already has the field. On a laptop it unfolds the rail and
                focuses the field that is now there.
              */
              if (landscape) {
                shell.openMenu({ search: true });
                return;
              }
              toggle();
              window.setTimeout(() => searchRef.current?.focus(), 220);
            }}
            title={landscape ? t("Search") : `${t("Search")} (${SHORTCUT})`}
            aria-label={t("Search the menu")}
            className="flex h-9 w-full items-center justify-center rounded-xl text-muted transition-colors hover:bg-[var(--surface-sunken)] hover:text-primary"
          >
            <Search size={17} aria-hidden />
          </button>
        </div>
      ) : (
        <div className="relative shrink-0 px-2.5 pt-2">
          <Search
            size={15}
            aria-hidden
            className="pointer-events-none absolute left-5.5 top-1/2 mt-1 -translate-y-1/2 text-muted"
          />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setQuery("");
                event.currentTarget.blur();
              }
            }}
            placeholder={t("Search")}
            aria-label={t("Search the menu")}
            className="h-9 w-full rounded-xl border border-hairline surface-sunken pl-8 pr-12 text-[13px] font-medium text-primary outline-none transition-colors placeholder:text-muted focus:border-brand-400 focus:bg-[var(--surface-card)]"
          />
          {/* The hint disappears once there is something to read in the box. */}
          {!query && (
            <kbd
              aria-hidden
              className="pointer-events-none absolute right-5 top-1/2 mt-1 -translate-y-1/2 rounded-md border border-hairline surface-card px-1.5 py-0.5 font-sans text-[10px] font-bold tracking-wide text-muted"
            >
              {SHORTCUT}
            </kbd>
          )}
        </div>
      )}

      {/* Scrollbar hidden: a visible one narrows the column and pushes the icons off centre. */}
      <ul
        ref={listRef}
        className="scrollbar-none flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain px-2.5 pb-2 pt-2"
      >
        {needle ? (
          matches.length ? (
            matches.map((action) => {
              const Icon = action.icon;
              return (
                <li key={action.id}>
                  <RailLink
                    to={resolveTo(action, role)}
                    icon={Icon}
                    artId={action.id}
                    label={action.label}
                    soon={action.soon}
                    collapsed={folded}
                  />
                </li>
              );
            })
          ) : (
            <li className="px-3 py-6 text-center text-[12.5px] text-muted">
              {t("Nothing matches that")}
            </li>
          )
        ) : (
          /* Each group in its own box, no title: related screens sit together. */
          boxes.map((box, index) => (
            <li key={box.key} className={index === 0 ? undefined : "mt-1.5"}>
              <ul
                aria-label={t(box.group)}
                className={cn(
                  "flex flex-col gap-0.5 rounded-[20px] bg-[var(--surface-sunken)] ring-1 ring-inset ring-[var(--border-hairline)]",
                  folded ? "p-1" : "p-1.5",
                )}
              >
                {index === 0 && (
                  <li>
                    <RailLink to={root} end icon={Home} label="Home" collapsed={folded} />
                  </li>
                )}
                {box.items.map(({ action }) => (
                  <li key={action.id}>
                    <RailLink
                      to={resolveTo(action, role)}
                      icon={action.icon}
                      artId={action.id}
                      label={action.label}
                      soon={action.soon}
                      collapsed={folded}
                    />
                  </li>
                ))}
              </ul>
            </li>
          ))
        )}
      </ul>

      {/* Who is signed in, with sign out beside the name. */}
      <div className="shrink-0 border-t border-hairline px-2.5 py-3">
        <div
          className={cn(
            "flex items-center gap-2.5 rounded-2xl surface-sunken",
            folded ? "flex-col px-1 py-2" : "px-2.5 py-2",
          )}
        >
          <Avatar
            name={user ? `${user.firstName} ${user.lastName ?? ""}`.trim() : t(ROLE_LABEL[role])}
            src={user?.photoURL}
            size="sm"
          />
          {!folded && (
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13px] font-bold text-primary">
                {user ? `${user.firstName} ${user.lastName ?? ""}`.trim() : t(ROLE_LABEL[role])}
              </span>
              <span className="block truncate text-[11.5px] text-muted">{t(ROLE_LABEL[role])}</span>
            </span>
          )}
          <button
            type="button"
            onClick={onSignOut}
            title={t("Sign out")}
            aria-label={t("Sign out")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-[var(--surface-card)] hover:text-[#b3261e]"
          >
            <LogOut size={16} aria-hidden />
          </button>
        </div>
      </div>

      {/* The fold handle: a faint line down the edge on hover, the button in the middle. */}
      {!landscape && (
        <div className="group/edge absolute inset-y-0 -right-3 hidden w-6 lg:block">
          <span
            aria-hidden
            className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[var(--text-primary)] opacity-0 transition-opacity group-hover/edge:opacity-[0.12]"
          />
          <button
            type="button"
            onClick={toggle}
            title={`${collapsed ? t("Open menu") : t("Fold menu")} (${SHORTCUT.startsWith("⌘") ? "⌘B" : "Ctrl B"})`}
            aria-label={collapsed ? t("Open menu") : t("Fold menu")}
            className="absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-hairline surface-card text-muted opacity-0 shadow-sm transition-opacity hover:text-primary focus-visible:opacity-100 group-hover/edge:opacity-100"
          >
            {collapsed ? <ChevronRight size={14} aria-hidden /> : <ChevronLeft size={14} aria-hidden />}
          </button>
        </div>
      )}
    </nav>
  );
}

function RailLink({
  to,
  label,
  icon,
  artId,
  end,
  soon,
  collapsed,
}: {
  to: string;
  label: string;
  icon: LucideIcon;
  artId?: string;
  end?: boolean;
  soon?: boolean;
  collapsed?: boolean;
}) {
  const t = useT();
  return (
    <NavLink
      to={to}
      end={end}
      title={collapsed ? t(label) : undefined}
      aria-label={collapsed ? t(label) : undefined}
      className={({ isActive }) =>
        cn(
          "group relative flex items-center gap-3 rounded-2xl py-1.5 text-[13.5px] font-semibold transition-colors duration-200",
          collapsed ? "justify-center px-0" : "pl-1.5 pr-3",
          isActive
            ? "bg-[var(--surface-card)] text-primary shadow-[0_1px_2px_rgba(0,0,0,0.06),0_6px_16px_-10px_rgba(0,0,0,0.25)]"
            : "text-secondary hover:bg-[var(--surface-card)] hover:text-primary",
        )
      }
    >
      {({ isActive }) => (
        <>
          <span className="relative shrink-0">
            <IconArt icon={icon} id={artId ?? label} variant={isActive ? "color" : "soft"} size={36} />
            {artId && <ActionDot id={artId} className="-right-0.5 -top-0.5" />}
          </span>
          {!collapsed && <span className="min-w-0 flex-1 truncate">{t(label)}</span>}
          {soon && !collapsed && (
            <span className="shrink-0 rounded bg-gold-100 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-gold-800 dark:bg-gold-900/40 dark:text-gold-300">
              {t("Soon")}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}
